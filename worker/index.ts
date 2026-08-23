import { questionDeck } from "./questions";
import { judgeAnswer } from "./judge";
import type { Player, PublicQuestion, Question } from "./types";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MATCHMAKER: DurableObjectNamespace;
  GAME_ROOM: DurableObjectNamespace;
  DATA_BUCKET: R2Bucket;
  ADMIN_TOKEN?: string;
  REGISTRATION_CODE?: string;
  ADMIN_USERNAMES?: string;
}

interface QueueEntry {
  ticket: string;
  accessToken: string;
  player: Player;
  joinedAt: number;
}
interface MatchResult {
  status: "waiting" | "matched" | "cancelled";
  ticket: string;
  accessToken: string;
  createdAt: number;
  gameId?: string;
  opponent?: Player;
}
interface PlayerRound {
  answer: string;
  submittedAt: number;
  score: number;
  correct: boolean;
  timedOut?: boolean;
}
interface RoomState {
  id: string;
  players: Player[];
  accessTokens: Record<string, string>;
  questions: Question[];
  round: number;
  roundStartedAt: number;
  roundEndsAt: number;
  botAnswerAt?: number;
  phase: "playing" | "reveal" | "finished";
  revealEndsAt?: number;
  scores: Record<string, number>;
  health: Record<string, number>;
  streaks: Record<string, number>;
  roundBaseScores: Record<string, number>;
  roundBaseHealth: Record<string, number>;
  roundBaseStreaks: Record<string, number>;
  rounds: Record<string, PlayerRound>;
  history: Array<{
    round: number;
    questionId: string;
    results: Record<string, PlayerRound>;
  }>;
  winnerId?: string;
  finishReason?: "score" | "health" | "forfeit" | "draw";
  startedAt: number;
  finishedAt?: number;
  settled?: boolean;
  ratingDeltas?: Record<string, number>;
  cleanupAt?: number;
}
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
const publicQuestion = ({
  answers: _a,
  keywords: _k,
  target: _t,
  tolerance: _to,
  passScore: _p,
  explanation: _e,
  ...q
}: Question): PublicQuestion => q;
const randomId = (prefix: string) =>
  `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 22)}`;
const randomToken = () =>
  `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
const safeName = (value: unknown) =>
  String(value || "答题玩家")
    .replace(/[<>\u0000-\u001f]/g, "")
    .trim()
    .slice(0, 12) || "答题玩家";
const safeAvatar = (value: unknown) => String(value || "🦊").slice(0, 8);

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
const toHex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
const constantTimeEqual = (left: string, right: string) => {
  const size = Math.max(left.length, right.length);
  let different = left.length ^ right.length;
  for (let i = 0; i < size; i++)
    different |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  return different === 0;
};
async function passwordHash(
  password: string,
  saltHex: string,
): Promise<string> {
  const salt = new Uint8Array(
    (saltHex.match(/.{2}/g) || []).map((part) => Number.parseInt(part, 16)),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return toHex(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: 210_000 },
      key,
      256,
    ),
  );
}
const normalizeUsername = (value: unknown) =>
  String(value || "")
    .trim()
    .toLowerCase();
const validUsername = (value: string) =>
  /^[a-z0-9_\u4e00-\u9fff]{3,20}$/u.test(value);
async function verifyPlayerSession(
  db: D1Database,
  playerId: string,
  token: string,
): Promise<boolean> {
  if (!playerId || !token) return false;
  const row = await db
    .prepare("SELECT session_hash FROM players WHERE player_id=?1 AND username IS NOT NULL")
    .bind(playerId)
    .first<{ session_hash: string }>();
  return Boolean(row && row.session_hash === (await sha256(token)));
}
async function loadQuestionDeck(env: Env, count = 7): Promise<Question[]> {
  try {
    const object = await env.DATA_BUCKET.get("question-banks/active.json");
    if (object) {
      const bank = await object.json<{ questions: Question[] }>();
      if (Array.isArray(bank.questions) && bank.questions.length >= count) {
        const shuffled = [...bank.questions];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled.slice(0, count);
      }
    }
  } catch {
    /* The bundled Worker bank remains a safe fallback. */
  }
  return questionDeck(count);
}

export class Matchmaker implements DurableObject {
  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {}
  private async scheduleCleanup(at: number) {
    const current = await this.ctx.storage.getAlarm();
    if (current == null || at < current) await this.ctx.storage.setAlarm(at);
  }
  private botFor(player: Player): QueueEntry {
    const bot: Player = {
      id: randomId("bot"),
      nickname: ["答题小诸葛", "脑洞旺财", "诗词团子", "百科阿福"][
        Math.floor(Math.random() * 4)
      ],
      avatar: ["🤖", "🐼", "🦁", "🐯"][Math.floor(Math.random() * 4)],
      rating: Math.max(
        800,
        player.rating + Math.floor(Math.random() * 121) - 60,
      ),
      isBot: true,
    };
    return {
      ticket: randomId("bot_ticket"),
      accessToken: randomToken(),
      player: bot,
      joinedAt: Date.now(),
    };
  }
  private async queue(): Promise<QueueEntry[]> {
    const entries = (await this.ctx.storage.get<QueueEntry[]>("queue")) || [];
    const active = entries.filter(
      (entry) => Date.now() - entry.joinedAt < 60_000,
    );
    if (active.length !== entries.length)
      await this.ctx.storage.put("queue", active);
    return active;
  }
  private async createGame(a: QueueEntry, b: QueueEntry): Promise<string> {
    const gameId = randomId("game");
    const room = this.env.GAME_ROOM.get(this.env.GAME_ROOM.idFromName(gameId));
    await room.fetch("https://room/internal/init", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        gameId,
        players: [a.player, b.player],
        accessTokens: {
          [a.player.id]: a.accessToken,
          [b.player.id]: b.accessToken,
        },
      }),
    });
    const now = Date.now();
    await this.ctx.storage.put(`result:${a.ticket}`, {
      status: "matched",
      ticket: a.ticket,
      accessToken: a.accessToken,
      gameId,
      opponent: b.player,
      createdAt: now,
    } satisfies MatchResult);
    await this.ctx.storage.put(`result:${b.ticket}`, {
      status: "matched",
      ticket: b.ticket,
      accessToken: b.accessToken,
      gameId,
      opponent: a.player,
      createdAt: now,
    } satisfies MatchResult);
    await this.scheduleCleanup(now + 15 * 60_000);
    return gameId;
  }
  async alarm() {
    const now = Date.now(),
      results = await this.ctx.storage.list<MatchResult>({ prefix: "result:" });
    const expired = [...results.entries()]
      .filter(([, result]) => now - result.createdAt >= 15 * 60_000)
      .map(([key]) => key);
    if (expired.length) await this.ctx.storage.delete(expired);
    await this.queue();
    const remaining = [...results.values()].filter(
      (result) => now - result.createdAt < 15 * 60_000,
    );
    if (remaining.length)
      await this.ctx.storage.setAlarm(
        Math.min(...remaining.map((result) => result.createdAt + 15 * 60_000)),
      );
    else await this.ctx.storage.deleteAlarm();
  }
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname.endsWith("/join")) {
      const body = await request.json<{
        player: Player;
        sessionToken: string;
        mode?: "quick" | "bot";
      }>();
      if (
        !body.player?.id ||
        !(await verifyPlayerSession(
          this.env.DB,
          body.player.id,
          body.sessionToken,
        ))
      )
        return json({ error: "玩家身份已失效，请刷新页面" }, 401);
      const stored = await this.env.DB.prepare(
        "SELECT player_id AS id,nickname,avatar,rating,banned FROM players WHERE player_id=?1",
      )
        .bind(body.player.id)
        .first<Player & { banned: number }>();
      if (!stored) return json({ error: "玩家不存在，请刷新页面" }, 401);
      if (stored.banned) return json({ error: "该账号已被暂停参与匹配" }, 403);
      const player: Player = {
        id: stored.id,
        nickname: stored.nickname,
        avatar: stored.avatar,
        rating: stored.rating,
      };
      let queue = (await this.queue()).filter(
        (entry) => entry.player.id !== player.id,
      );
      const ticket = randomId("ticket");
      const current: QueueEntry = {
        ticket,
        accessToken: randomToken(),
        player,
        joinedAt: Date.now(),
      };
      if (body.mode === "bot") {
        const opponent = this.botFor(player),
          gameId = await this.createGame(current, opponent);
        return json({
          status: "matched",
          ticket,
          accessToken: current.accessToken,
          gameId,
          opponent: opponent.player,
        });
      }
      const compatible = queue
        .filter((entry) => Math.abs(entry.player.rating - player.rating) <= 350)
        .sort(
          (x, y) =>
            Math.abs(x.player.rating - player.rating) -
            Math.abs(y.player.rating - player.rating),
        )[0];
      if (compatible) {
        queue = queue.filter((entry) => entry.ticket !== compatible.ticket);
        await this.ctx.storage.put("queue", queue);
        const gameId = await this.createGame(compatible, current);
        return json({
          status: "matched",
          ticket,
          accessToken: current.accessToken,
          gameId,
          opponent: compatible.player,
        });
      }
      queue.push(current);
      await this.ctx.storage.put("queue", queue);
      const waiting: MatchResult = {
        status: "waiting",
        ticket,
        accessToken: current.accessToken,
        createdAt: Date.now(),
      };
      await this.ctx.storage.put(`result:${ticket}`, waiting);
      await this.scheduleCleanup(waiting.createdAt + 15 * 60_000);
      return json(waiting);
    }
    if (request.method === "GET" && url.pathname.endsWith("/poll")) {
      const ticket = url.searchParams.get("ticket") || "";
      const result = await this.ctx.storage.get<MatchResult>(
        `result:${ticket}`,
      );
      if (!result || Date.now() - result.createdAt > 15 * 60_000) {
        if (result) await this.ctx.storage.delete(`result:${ticket}`);
        return json({ error: "匹配已失效" }, 404);
      }
      const token =
        request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
      if (token !== result.accessToken)
        return json({ error: "无权查询此匹配" }, 403);
      if (result.status !== "waiting") return json(result);
      let queue = await this.queue();
      const own = queue.find((entry) => entry.ticket === ticket);
      if (!own) return json({ error: "匹配已取消" }, 404);
      if (Date.now() - own.joinedAt >= 6_000) {
        const botEntry = this.botFor(own.player);
        queue = queue.filter((entry) => entry.ticket !== ticket);
        await this.ctx.storage.put("queue", queue);
        await this.createGame(own, botEntry);
        return json(await this.ctx.storage.get(`result:${ticket}`));
      }
      return json(result);
    }
    if (request.method === "POST" && url.pathname.endsWith("/cancel")) {
      const { ticket, accessToken } = await request.json<{
        ticket: string;
        accessToken: string;
      }>();
      const result = await this.ctx.storage.get<MatchResult>(
        `result:${ticket}`,
      );
      if (!result || result.accessToken !== accessToken)
        return json({ error: "无权取消此匹配" }, 403);
      await this.ctx.storage.put(
        "queue",
        (await this.queue()).filter((entry) => entry.ticket !== ticket),
      );
      await this.ctx.storage.put(`result:${ticket}`, {
        ...result,
        status: "cancelled",
      } satisfies MatchResult);
      return json({ ok: true });
    }
    return json({ error: "Not found" }, 404);
  }
}

export class GameRoom implements DurableObject {
  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {}
  private read() {
    return this.ctx.storage.get<RoomState>("room");
  }
  private write(room: RoomState) {
    return this.ctx.storage.put("room", room);
  }
  private authorize(room: RoomState, request: Request): string | null {
    const url = new URL(request.url);
    const playerId =
      url.searchParams.get("playerId") ||
      request.headers.get("x-player-id") ||
      "";
    const token =
      url.searchParams.get("token") ||
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      "";
    return room.accessTokens[playerId] === token ? playerId : null;
  }
  private playerView(room: RoomState, playerId: string) {
    const q = room.questions[room.round];
    const reveal = room.phase !== "playing";
    const ownRound = room.rounds[playerId];
    return {
      id: room.id,
      players: room.players,
      round: room.round,
      totalRounds: room.questions.length,
      phase: room.phase,
      roundStartedAt: room.roundStartedAt,
      roundEndsAt: room.roundEndsAt,
      revealEndsAt: room.revealEndsAt,
      scores: reveal ? room.scores : room.roundBaseScores,
      health: reveal ? room.health : room.roundBaseHealth,
      streaks: reveal ? room.streaks : room.roundBaseStreaks,
      question: q ? publicQuestion(q) : null,
      myAnswer: ownRound
        ? reveal
          ? ownRound
          : { answer: ownRound.answer, submittedAt: ownRound.submittedAt }
        : {},
      opponentAnswered: room.players.some(
        (p) => p.id !== playerId && Boolean(room.rounds[p.id]?.submittedAt),
      ),
      reveal:
        reveal && q
          ? {
              acceptedAnswers: q.answers || [],
              explanation: q.explanation,
              results: room.rounds,
              target: q.type === "estimate" ? q.target : undefined,
            }
          : null,
      winnerId: room.winnerId,
      finishReason: room.finishReason,
      ratingDeltas: room.ratingDeltas,
      serverNow: Date.now(),
    };
  }
  private async broadcast(room: RoomState) {
    for (const player of room.players)
      for (const socket of this.ctx.getWebSockets(player.id)) {
        try {
          socket.send(
            JSON.stringify({
              type: "state",
              state: this.playerView(room, player.id),
            }),
          );
        } catch {
          try {
            socket.close(1011, "send failed");
          } catch {}
        }
      }
  }
  private botAnswer(question: Question, rating: number): string {
    if (Math.random() >= Math.min(0.9, Math.max(0.45, rating / 1650)))
      return "我再想想";
    if (question.answers?.length) return question.answers[0];
    if (question.type === "estimate" && question.target != null)
      return String(Math.round(question.target * (0.9 + Math.random() * 0.2)));
    if (question.keywords?.length)
      return question.keywords
        .slice(0, question.passScore && question.passScore > 50 ? 2 : 1)
        .map((g) => g.words[0])
        .join("、");
    return "不知道";
  }
  private applyAnswer(
    room: RoomState,
    playerId: string,
    answer: string,
    submittedAt: number,
  ): PlayerRound {
    if (room.rounds[playerId]) return room.rounds[playerId];
    const question = room.questions[room.round],
      judged = judgeAnswer(question, answer),
      elapsed = Math.max(0, submittedAt - room.roundStartedAt);
    const speedBonus = judged.correct
      ? Math.max(
          0,
          Math.round(60 * (1 - elapsed / (question.timeLimit * 1000))),
        )
      : 0;
    const base = judged.correct
      ? Math.round(judged.score * 1.4)
      : Math.round(judged.score * 0.45);
    const streak = judged.correct ? (room.streaks[playerId] || 0) + 1 : 0;
    room.streaks[playerId] = streak;
    const gained =
      base +
      speedBonus +
      (judged.correct ? Math.min(40, (streak - 1) * 10) : 0);
    room.scores[playerId] += gained;
    const opponent = room.players.find((p) => p.id !== playerId);
    if (opponent && judged.correct)
      room.health[opponent.id] = Math.max(
        0,
        room.health[opponent.id] - Math.max(8, Math.round(gained / 13)),
      );
    return (room.rounds[playerId] = {
      answer,
      submittedAt,
      score: gained,
      correct: judged.correct,
    });
  }
  private async schedule(room: RoomState) {
    if (room.phase === "finished") {
      if (room.cleanupAt) return this.ctx.storage.setAlarm(room.cleanupAt);
      return this.ctx.storage.deleteAlarm();
    }
    let at = room.phase === "reveal" ? room.revealEndsAt! : room.roundEndsAt;
    const bot = room.players.find((p) => p.isBot);
    if (
      room.phase === "playing" &&
      bot &&
      !room.rounds[bot.id] &&
      room.botAnswerAt
    )
      at = Math.min(at, room.botAnswerAt);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, at));
  }
  private async progress(room: RoomState, now = Date.now()) {
    if (room.phase === "playing") {
      const bot = room.players.find((p) => p.isBot);
      if (
        bot &&
        !room.rounds[bot.id] &&
        room.botAnswerAt &&
        now >= room.botAnswerAt
      )
        this.applyAnswer(
          room,
          bot.id,
          this.botAnswer(room.questions[room.round], bot.rating),
          now,
        );
      if (
        room.players.every((p) => Boolean(room.rounds[p.id])) ||
        now >= room.roundEndsAt
      ) {
        for (const player of room.players)
          if (!room.rounds[player.id]) {
            room.rounds[player.id] = {
              answer: "",
              submittedAt: room.roundEndsAt,
              score: 0,
              correct: false,
              timedOut: true,
            };
            room.streaks[player.id] = 0;
          }
        room.history.push({
          round: room.round,
          questionId: room.questions[room.round].id,
          results: structuredClone(room.rounds),
        });
        room.phase = "reveal";
        room.revealEndsAt = now + 4200;
      }
    }
    if (room.phase === "reveal" && now >= (room.revealEndsAt || Infinity)) {
      if (
        room.round + 1 >= room.questions.length ||
        Object.values(room.health).some((h) => h <= 0)
      ) {
        const reason = Object.values(room.health).some((h) => h <= 0)
          ? "health"
          : "score";
        await this.finish(room, reason);
      } else {
        room.round++;
        room.rounds = {};
        room.phase = "playing";
        room.roundStartedAt = now;
        room.roundEndsAt = now + room.questions[room.round].timeLimit * 1000;
        room.revealEndsAt = undefined;
        room.botAnswerAt = now + 3800 + (room.round % 3) * 1100;
        room.roundBaseScores = structuredClone(room.scores);
        room.roundBaseHealth = structuredClone(room.health);
        room.roundBaseStreaks = structuredClone(room.streaks);
      }
    }
    await this.schedule(room);
  }
  private async finish(
    room: RoomState,
    reason: RoomState["finishReason"],
    forcedWinner?: string,
  ) {
    if (room.phase === "finished") return;
    room.phase = "finished";
    room.finishReason = reason;
    room.finishedAt = Date.now();
    room.cleanupAt = room.finishedAt + 24 * 60 * 60_000;
    if (forcedWinner) room.winnerId = forcedWinner;
    else {
      const [a, b] = room.players;
      if (room.health[a.id] !== room.health[b.id])
        room.winnerId = room.health[a.id] > room.health[b.id] ? a.id : b.id;
      else if (room.scores[a.id] !== room.scores[b.id])
        room.winnerId = room.scores[a.id] > room.scores[b.id] ? a.id : b.id;
      else room.finishReason = "draw";
    }
    room.ratingDeltas = this.ratingDeltas(room);
    if (!room.settled) {
      room.settled = true;
      await this.settle(room);
    }
    await this.schedule(room);
  }
  private ratingDeltas(room: RoomState): Record<string, number> {
    const [a, b] = room.players,
      draw = !room.winnerId;
    const resultA = draw ? 0.5 : room.winnerId === a.id ? 1 : 0;
    const expectedA = 1 / (1 + 10 ** ((b.rating - a.rating) / 400));
    const deltaA = Math.round(32 * (resultA - expectedA));
    return { [a.id]: deltaA, [b.id]: -deltaA };
  }
  private async settle(room: RoomState) {
    const day = new Date(room.finishedAt || Date.now())
      .toISOString()
      .slice(0, 10)
      .replaceAll("-", "/");
    const archiveKey = `match-archives/${day}/${room.id}.json`;
    await this.env.DATA_BUCKET.put(
      archiveKey,
      JSON.stringify({
        schemaVersion: 1,
        gameId: room.id,
        players: room.players,
        questions: room.questions,
        history: room.history,
        scores: room.scores,
        health: room.health,
        streaks: room.streaks,
        winnerId: room.winnerId || null,
        finishReason: room.finishReason,
        ratingDeltas: room.ratingDeltas,
        startedAt: room.startedAt,
        finishedAt: room.finishedAt,
      }),
      {
        httpMetadata: { contentType: "application/json; charset=utf-8" },
        customMetadata: {
          gameId: room.id,
          finishReason: room.finishReason || "score",
        },
      },
    );
    const statements: D1PreparedStatement[] = [
      this.env.DB.prepare(
        `INSERT INTO matches
      (match_id,player_a,player_b,winner_id,status,finish_reason,rounds,started_at,finished_at,archive_key)
      VALUES (?1,?2,?3,?4,'finished',?5,?6,?7,?8,?9) ON CONFLICT(match_id) DO NOTHING`,
      ).bind(
        room.id,
        room.players[0].id,
        room.players[1].id,
        room.winnerId || null,
        room.finishReason,
        room.history.length,
        room.startedAt,
        room.finishedAt,
        archiveKey,
      ),
    ];
    for (const player of room.players.filter((p) => !p.isBot)) {
      const won = player.id === room.winnerId,
        lost = Boolean(room.winnerId) && !won,
        delta = room.ratingDeltas?.[player.id] || 0;
      statements.push(
        this.env.DB.prepare(
          `UPDATE players SET rating=MAX(0,rating+?2),wins=wins+?3,losses=losses+?4,streak=CASE WHEN ?3=1 THEN streak+1 ELSE 0 END,updated_at=?5 WHERE player_id=?1`,
        ).bind(player.id, delta, won ? 1 : 0, lost ? 1 : 0, Date.now()),
      );
    }
    await this.env.DB.batch(statements);
  }
  async alarm() {
    const room = await this.read();
    if (!room) return;
    if (room.phase === "finished") {
      if (room.cleanupAt && Date.now() >= room.cleanupAt) {
        for (const socket of this.ctx.getWebSockets())
          try {
            socket.close(1000, "对局已归档");
          } catch {}
        await this.ctx.storage.deleteAll();
        return;
      }
      await this.schedule(room);
      return;
    }
    await this.progress(room);
    await this.write(room);
    await this.broadcast(room);
  }
  async webSocketMessage(socket: WebSocket, message: ArrayBuffer | string) {
    const room = await this.read();
    if (!room) return socket.close(1011, "room missing");
    const playerId = this.ctx.getTags(socket)[0];
    try {
      const data = JSON.parse(
        typeof message === "string"
          ? message
          : new TextDecoder().decode(message),
      );
      if (data.type === "ping")
        return socket.send(
          JSON.stringify({ type: "pong", serverNow: Date.now() }),
        );
      if (data.type === "answer") {
        if (room.phase !== "playing" || Date.now() >= room.roundEndsAt)
          return socket.send(
            JSON.stringify({
              type: "error",
              code: "ROUND_CLOSED",
              message: "本题已经结束",
            }),
          );
        this.applyAnswer(
          room,
          playerId,
          String(data.answer || "").slice(0, 160),
          Date.now(),
        );
        await this.progress(room);
        await this.write(room);
        await this.broadcast(room);
      }
    } catch {
      socket.send(
        JSON.stringify({
          type: "error",
          code: "BAD_MESSAGE",
          message: "消息格式错误",
        }),
      );
    }
  }
  webSocketClose(socket: WebSocket, code: number, reason: string) {
    try {
      socket.close(code, reason);
    } catch {}
  }
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname.endsWith("/internal/init")) {
      if (await this.read()) return json({ ok: true });
      const { gameId, players, accessTokens } = await request.json<{
        gameId: string;
        players: Player[];
        accessTokens: Record<string, string>;
      }>();
      const questions = await loadQuestionDeck(this.env, 7),
        now = Date.now();
      const room: RoomState = {
        id: gameId,
        players,
        accessTokens,
        questions,
        round: 0,
        roundStartedAt: now,
        roundEndsAt: now + questions[0].timeLimit * 1000,
        botAnswerAt: now + 4200,
        phase: "playing",
        scores: Object.fromEntries(players.map((p) => [p.id, 0])),
        health: Object.fromEntries(players.map((p) => [p.id, 100])),
        streaks: Object.fromEntries(players.map((p) => [p.id, 0])),
        roundBaseScores: Object.fromEntries(players.map((p) => [p.id, 0])),
        roundBaseHealth: Object.fromEntries(players.map((p) => [p.id, 100])),
        roundBaseStreaks: Object.fromEntries(players.map((p) => [p.id, 0])),
        rounds: {},
        history: [],
        startedAt: now,
      };
      await this.write(room);
      await this.schedule(room);
      return json({ ok: true });
    }
    const room = await this.read();
    if (!room) return json({ error: "对局不存在或已过期" }, 404);
    const playerId = this.authorize(room, request);
    if (!playerId) return json({ error: "无权访问此对局" }, 401);
    if (request.method === "GET" && url.pathname.endsWith("/ws")) {
      if (request.headers.get("Upgrade") !== "websocket")
        return json({ error: "需要 WebSocket 升级" }, 426);
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], [playerId]);
      pair[1].send(
        JSON.stringify({
          type: "state",
          state: this.playerView(room, playerId),
        }),
      );
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    if (request.method === "GET" && url.pathname.endsWith("/state")) {
      await this.progress(room);
      await this.write(room);
      return json(this.playerView(room, playerId));
    }
    if (request.method === "POST" && url.pathname.endsWith("/answer")) {
      if (room.phase !== "playing" || Date.now() >= room.roundEndsAt)
        return json({ error: "本题已经结束" }, 409);
      const { answer } = await request.json<{ answer: string }>();
      this.applyAnswer(
        room,
        playerId,
        String(answer || "").slice(0, 160),
        Date.now(),
      );
      await this.progress(room);
      await this.write(room);
      await this.broadcast(room);
      return json({ ok: true });
    }
    if (request.method === "POST" && url.pathname.endsWith("/forfeit")) {
      await this.finish(
        room,
        "forfeit",
        room.players.find((p) => p.id !== playerId)!.id,
      );
      await this.write(room);
      await this.broadcast(room);
      return json({ ok: true });
    }
    return json({ error: "Not found" }, 404);
  }
}

async function handlePlayerSession(request: Request, env: Env) {
  const body = await request.json<{
    playerId?: string;
    sessionToken?: string;
    nickname?: string;
    avatar?: string;
  }>();
  const now = Date.now();
  if (
    body.playerId &&
    body.sessionToken &&
    (await verifyPlayerSession(env.DB, body.playerId, body.sessionToken))
  ) {
    const current = await env.DB.prepare(
      "SELECT player_id AS id,nickname,avatar,rating,wins,losses,streak,banned FROM players WHERE player_id=?1",
    )
      .bind(body.playerId)
      .first<Player & { banned: number }>();
    if (!current || current.banned) return json({ error: "账号已被暂停" }, 403);
    await env.DB.prepare(
      "UPDATE players SET nickname=?2,avatar=?3,last_login_at=?4,updated_at=?4 WHERE player_id=?1",
    )
      .bind(
        body.playerId,
        safeName(body.nickname),
        safeAvatar(body.avatar),
        now,
      )
      .run();
    return json({
      player: {
        ...current,
        nickname: safeName(body.nickname),
        avatar: safeAvatar(body.avatar),
        banned: undefined,
      },
      sessionToken: body.sessionToken,
    });
  }
  return json({ error: "登录状态已失效，请重新登录" }, 401);
}

async function handleRegister(request: Request, env: Env) {
  const body = await request.json<{
    username?: string;
    password?: string;
    registrationCode?: string;
    nickname?: string;
    avatar?: string;
  }>();
  const username = normalizeUsername(body.username),
    password = String(body.password || ""),
    suppliedCode = String(body.registrationCode || "");
  if (
    !env.REGISTRATION_CODE ||
    !constantTimeEqual(suppliedCode, env.REGISTRATION_CODE)
  )
    return json({ error: "注册通密不正确" }, 403);
  if (!validUsername(username))
    return json({ error: "用户名需为 3-20 位中文、字母、数字或下划线" }, 400);
  if (password.length < 8 || password.length > 72)
    return json({ error: "密码需为 8-72 位" }, 400);
  const exists = await env.DB.prepare(
    "SELECT 1 AS found FROM players WHERE username=?1",
  )
    .bind(username)
    .first();
  if (exists) return json({ error: "用户名已被注册" }, 409);
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    saltHex = toHex(salt.buffer),
    hash = await passwordHash(password, saltHex);
  const playerId = randomId("player"),
    sessionToken = randomToken(),
    now = Date.now();
  const admins = (env.ADMIN_USERNAMES || "admin")
    .split(",")
    .map(normalizeUsername)
    .filter(Boolean);
  const nickname = safeName(body.nickname || username),
    avatar = safeAvatar(body.avatar),
    isAdmin = admins.includes(username) ? 1 : 0;
  try {
    await env.DB.prepare(
      `INSERT INTO players (player_id,session_hash,username,password_hash,password_salt,is_admin,nickname,avatar,rating,wins,losses,streak,created_at,updated_at,last_login_at)
      VALUES (?1,?2,?3,?4,?5,?6,?7,?8,1000,0,0,0,?9,?9,?9)`,
    )
      .bind(
        playerId,
        await sha256(sessionToken),
        username,
        hash,
        saltHex,
        isAdmin,
        nickname,
        avatar,
        now,
      )
      .run();
  } catch {
    return json({ error: "用户名已被注册" }, 409);
  }
  return json({
    player: {
      id: playerId,
      nickname,
      avatar,
      rating: 1000,
      wins: 0,
      losses: 0,
      streak: 0,
    },
    sessionToken,
    isAdmin: Boolean(isAdmin),
  });
}

async function handleLogin(request: Request, env: Env) {
  const body = await request.json<{ username?: string; password?: string }>(),
    username = normalizeUsername(body.username),
    password = String(body.password || "");
  const account = await env.DB.prepare(
    `SELECT player_id AS id,username,password_hash,password_salt,is_admin,nickname,avatar,rating,wins,losses,streak,banned FROM players WHERE username=?1`,
  )
    .bind(username)
    .first<
      Player & {
        username: string;
        password_hash: string;
        password_salt: string;
        is_admin: number;
        banned: number;
        wins: number;
        losses: number;
        streak: number;
      }
    >();
  if (
    !account?.password_hash ||
    !account.password_salt ||
    !constantTimeEqual(
      await passwordHash(password, account.password_salt),
      account.password_hash,
    )
  )
    return json({ error: "用户名或密码不正确" }, 401);
  if (account.banned) return json({ error: "账号已被暂停" }, 403);
  const sessionToken = randomToken(),
    now = Date.now();
  await env.DB.prepare(
    "UPDATE players SET session_hash=?2,last_login_at=?3,updated_at=?3 WHERE player_id=?1",
  )
    .bind(account.id, await sha256(sessionToken), now)
    .run();
  return json({
    player: {
      id: account.id,
      nickname: account.nickname,
      avatar: account.avatar,
      rating: account.rating,
      wins: account.wins,
      losses: account.losses,
      streak: account.streak,
    },
    sessionToken,
    isAdmin: Boolean(account.is_admin),
  });
}

async function adminIdentity(
  request: Request,
  env: Env,
): Promise<string | null> {
  const bearer =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (env.ADMIN_TOKEN && bearer === env.ADMIN_TOKEN) return "admin-token";
  if (!bearer) return null;
  const row = await env.DB.prepare(
    "SELECT username FROM players WHERE session_hash=?1 AND is_admin=1 AND banned=0",
  )
    .bind(await sha256(bearer))
    .first<{ username: string }>();
  return row?.username || null;
}

function validateQuestions(value: unknown): Question[] {
  if (!Array.isArray(value) || value.length < 7 || value.length > 5000)
    throw new Error("题库需包含 7-5000 道题");
  const ids = new Set<string>();
  return value.map((raw) => {
    const q = raw as Question;
    if (
      !q.id ||
      !/^[a-zA-Z0-9_-]{1,80}$/.test(q.id) ||
      ids.has(q.id) ||
      !q.prompt?.trim() ||
      !q.category?.trim() ||
      !q.explanation?.trim() ||
      !["fill", "short", "estimate", "riddle"].includes(q.type)
    )
      throw new Error(`题目 ${q.id || "未知"} 格式不完整或 ID 重复`);
    ids.add(q.id);
    if (
      (q.type === "fill" || q.type === "riddle") &&
      (!q.answers?.length || q.answers.some((answer) => !String(answer).trim()))
    )
      throw new Error(`题目 ${q.id} 缺少可接受答案`);
    if (
      q.type === "short" &&
      (!q.keywords?.length ||
        q.keywords.some((group) => !group.words?.length || group.score <= 0))
    )
      throw new Error(`题目 ${q.id} 缺少有效关键词评分规则`);
    if (
      q.type === "estimate" &&
      (!Number.isFinite(q.target) ||
        !Number.isFinite(q.tolerance) ||
        Number(q.tolerance) <= 0)
    )
      throw new Error(`题目 ${q.id} 缺少有效目标值或容差`);
    if (!Number.isFinite(q.timeLimit) || !Number.isFinite(q.difficulty))
      throw new Error(`题目 ${q.id} 的时限或难度无效`);
    return {
      ...q,
      prompt: q.prompt.trim().slice(0, 500),
      category: q.category.trim().slice(0, 40),
      explanation: q.explanation.trim().slice(0, 1000),
      timeLimit: Math.max(5, Math.min(120, Math.round(q.timeLimit))),
      difficulty: Math.max(1, Math.min(3, Math.round(q.difficulty))) as
        | 1
        | 2
        | 3,
    };
  });
}

const audit = (
  env: Env,
  admin: string,
  action: string,
  target: string | null,
  detail: unknown,
) =>
  env.DB.prepare(
    `INSERT INTO admin_audit_log
  (audit_id,admin_email,action,target_id,detail_json,created_at) VALUES (?1,?2,?3,?4,?5,?6)`,
  ).bind(
    randomId("audit"),
    admin,
    action,
    target,
    JSON.stringify(detail),
    Date.now(),
  );

async function handleAdmin(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response> {
  const admin = await adminIdentity(request, env);
  if (!admin) return json({ error: "需要管理员账号登录" }, 401);
  if (request.method === "GET" && url.pathname === "/api/admin/me")
    return json({ username: admin });
  if (request.method === "GET" && url.pathname === "/api/admin/stats") {
    const [players, matches, bank] = await Promise.all([
      env.DB.prepare(
        "SELECT COUNT(*) AS total,SUM(CASE WHEN banned=1 THEN 1 ELSE 0 END) AS banned,ROUND(AVG(rating)) AS average_rating FROM players",
      ).first(),
      env.DB.prepare(
        "SELECT COUNT(*) AS total,SUM(CASE WHEN finished_at>=?1 THEN 1 ELSE 0 END) AS today FROM matches",
      )
        .bind(new Date().setHours(0, 0, 0, 0))
        .first(),
      env.DB.prepare(
        "SELECT version_id,question_count,created_at,created_by,note FROM question_bank_versions WHERE active=1 ORDER BY created_at DESC LIMIT 1",
      ).first(),
    ]);
    return json({ players, matches, bank });
  }
  if (request.method === "GET" && url.pathname === "/api/admin/users") {
    const search = (url.searchParams.get("search") || "").trim().slice(0, 40),
      offset = Math.max(
        0,
        Math.min(10000, Number(url.searchParams.get("offset")) || 0),
      );
    const pattern = `%${search}%`;
    const result = await env.DB.prepare(
      `SELECT player_id AS id,username,nickname,avatar,rating,wins,losses,streak,banned,created_at,updated_at
      FROM players WHERE username LIKE ?1 OR nickname LIKE ?1 OR player_id LIKE ?1 ORDER BY updated_at DESC LIMIT 50 OFFSET ?2`,
    )
      .bind(pattern, offset)
      .all();
    return json(result.results);
  }
  const userMatch = url.pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (request.method === "PATCH" && userMatch) {
    const id = decodeURIComponent(userMatch[1]),
      body = await request.json<{
        nickname?: string;
        avatar?: string;
        rating?: number;
        banned?: boolean;
      }>();
    const nickname = body.nickname == null ? null : safeName(body.nickname),
      avatar = body.avatar == null ? null : safeAvatar(body.avatar);
    const rating =
      body.rating == null
        ? null
        : Math.max(0, Math.min(5000, Math.round(Number(body.rating))));
    const banned = body.banned == null ? null : body.banned ? 1 : 0;
    const result = await env.DB.batch([
      env.DB.prepare(
        `UPDATE players SET nickname=COALESCE(?2,nickname),avatar=COALESCE(?3,avatar),rating=COALESCE(?4,rating),banned=COALESCE(?5,banned),updated_at=?6 WHERE player_id=?1`,
      ).bind(id, nickname, avatar, rating, banned, Date.now()),
      audit(env, admin, "user.update", id, {
        nickname,
        avatar,
        rating,
        banned,
      }),
    ]);
    if (!result[0].meta.changes) return json({ error: "用户不存在" }, 404);
    return json({ ok: true });
  }
  if (
    request.method === "POST" &&
    url.pathname === "/api/admin/questions/import"
  ) {
    const body = await request.json<{ questions: unknown; note?: string }>(),
      questions = validateQuestions(body.questions);
    const now = Date.now(),
      version = `${new Date(now)
        .toISOString()
        .replace(/[-:.TZ]/g, "")
        .slice(0, 14)}_${crypto.randomUUID().slice(0, 8)}`;
    const objectKey = `question-banks/versions/${version}.json`,
      payload = JSON.stringify({
        schemaVersion: 1,
        version,
        updatedAt: now,
        questions,
      });
    await Promise.all([
      env.DATA_BUCKET.put(objectKey, payload, {
        httpMetadata: { contentType: "application/json; charset=utf-8" },
      }),
      env.DATA_BUCKET.put("question-banks/active.json", payload, {
        httpMetadata: { contentType: "application/json; charset=utf-8" },
      }),
    ]);
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE question_bank_versions SET active=0 WHERE active=1",
      ),
      env.DB.prepare(
        `INSERT INTO question_bank_versions (version_id,object_key,question_count,active,created_by,created_at,note) VALUES (?1,?2,?3,1,?4,?5,?6)`,
      ).bind(
        version,
        objectKey,
        questions.length,
        admin,
        now,
        String(body.note || "").slice(0, 200) || null,
      ),
      audit(env, admin, "question_bank.publish", version, {
        count: questions.length,
        objectKey,
      }),
    ]);
    return json({ ok: true, imported: questions.length, version });
  }
  if (
    request.method === "GET" &&
    url.pathname === "/api/admin/question-banks"
  ) {
    return json(
      (
        await env.DB.prepare(
          "SELECT version_id,object_key,question_count,active,created_by,created_at,note FROM question_bank_versions ORDER BY created_at DESC LIMIT 30",
        ).all()
      ).results,
    );
  }
  const bankMatch = url.pathname.match(
    /^\/api\/admin\/question-banks\/([^/]+)\/activate$/,
  );
  if (request.method === "POST" && bankMatch) {
    const version = decodeURIComponent(bankMatch[1]);
    const row = await env.DB.prepare(
      "SELECT object_key,question_count FROM question_bank_versions WHERE version_id=?1",
    )
      .bind(version)
      .first<{ object_key: string; question_count: number }>();
    if (!row) return json({ error: "题库版本不存在" }, 404);
    const object = await env.DATA_BUCKET.get(row.object_key);
    if (!object) return json({ error: "该版本的 R2 文件不存在" }, 404);
    await env.DATA_BUCKET.put("question-banks/active.json", object.body, {
      httpMetadata: object.httpMetadata,
    });
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE question_bank_versions SET active=CASE WHEN version_id=?1 THEN 1 ELSE 0 END",
      ).bind(version),
      audit(env, admin, "question_bank.activate", version, {
        count: row.question_count,
        objectKey: row.object_key,
      }),
    ]);
    return json({ ok: true, version });
  }
  const archiveMatch = url.pathname.match(
    /^\/api\/admin\/matches\/([^/]+)\/archive$/,
  );
  if (request.method === "GET" && archiveMatch) {
    const row = await env.DB.prepare(
      "SELECT archive_key FROM matches WHERE match_id=?1",
    )
      .bind(decodeURIComponent(archiveMatch[1]))
      .first<{ archive_key: string }>();
    if (!row?.archive_key) return json({ error: "对局归档不存在" }, 404);
    const object = await env.DATA_BUCKET.get(row.archive_key);
    if (!object) return json({ error: "R2 归档已被清理" }, 404);
    return new Response(object.body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  }
  return json({ error: "Not found" }, 404);
}

async function serveAsset(request: Request, env: Env): Promise<Response> {
  const response = await env.ASSETS.fetch(request),
    headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  if (headers.get("content-type")?.includes("text/html"))
    headers.set(
      "content-security-policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/api/auth/register")
      return handleRegister(request, env);
    if (request.method === "POST" && url.pathname === "/api/auth/login")
      return handleLogin(request, env);
    if (request.method === "POST" && url.pathname === "/api/player/session")
      return handlePlayerSession(request, env);
    if (url.pathname.startsWith("/api/match/"))
      return env.MATCHMAKER.get(
        env.MATCHMAKER.idFromName("global-matchmaker-v2"),
      ).fetch(request);
    const gameMatch = url.pathname.match(
      /^\/api\/game\/([^/]+)\/(state|answer|forfeit|ws)$/,
    );
    if (gameMatch)
      return env.GAME_ROOM.get(env.GAME_ROOM.idFromName(gameMatch[1])).fetch(
        request,
      );
    if (url.pathname.startsWith("/api/admin/"))
      try {
        return await handleAdmin(request, env, url);
      } catch (error) {
        return json(
          { error: error instanceof Error ? error.message : "管理员操作失败" },
          400,
        );
      }
    if (request.method === "GET" && url.pathname === "/api/leaderboard")
      return json(
        (
          await env.DB.prepare(
            "SELECT player_id AS id,nickname,avatar,rating,wins,losses,streak FROM players WHERE username IS NOT NULL AND banned=0 ORDER BY rating DESC,wins DESC LIMIT 50",
          ).all()
        ).results,
      );
    if (request.method === "GET" && url.pathname === "/api/history") {
      const playerId = url.searchParams.get("playerId") || "",
        token =
          request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
          "";
      if (!(await verifyPlayerSession(env.DB, playerId, token)))
        return json({ error: "身份失效" }, 401);
      return json(
        (
          await env.DB.prepare(
            `SELECT match_id,winner_id,finish_reason,rounds,started_at,finished_at,CASE WHEN player_a=?1 THEN player_b ELSE player_a END AS opponent_id
      FROM matches WHERE player_a=?1 OR player_b=?1 ORDER BY finished_at DESC LIMIT 30`,
          )
            .bind(playerId)
            .all()
        ).results,
      );
    }
    if (url.pathname === "/api/health")
      return json({
        ok: true,
        service: "妙答 PK",
        version: "0.4.0",
        storage: { realtime: "durable-objects", index: "d1", objects: "r2" },
      });
    return serveAsset(request, env);
  },
};
