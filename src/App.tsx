import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Brain,
  ChevronRight,
  Crown,
  Flame,
  Gauge,
  Home as HomeIcon,
  Keyboard,
  Medal,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Volume2,
  X,
} from "lucide-react";
import type { GameState, LeaderboardEntry, Player, Screen } from "./types";

const AVATARS = ["🦊", "🐼", "🐯", "🦁", "🐲", "🦄", "🐰", "🐵"];
const CATEGORIES = [
  { icon: "🧩", name: "脑洞急转弯", count: "趣味谜题", color: "yellow" },
  { icon: "📜", name: "诗词大会", count: "诗词填空", color: "purple" },
  { icon: "🔍", name: "汉字侦探", count: "拆字猜谜", color: "blue" },
  { icon: "🏯", name: "中华文化", count: "关键词简答", color: "red" },
];

function loadPlayer(): Player {
  const saved = localStorage.getItem("miaoda-player");
  if (saved)
    try {
      return JSON.parse(saved);
    } catch {}
  return {
    id: crypto.randomUUID(),
    nickname: `答题玩家${Math.floor(100 + Math.random() * 900)}`,
    avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
    rating: 1000,
  };
}

interface StoredSession {
  playerId?: string;
  sessionToken?: string;
  nickname?: string;
  avatar?: string;
  username?: string;
}
interface ActiveMatch {
  gameId: string;
  accessToken: string;
}
type ConnectionState = "connecting" | "live" | "fallback";

function readStored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "") as T;
  } catch {
    return fallback;
  }
}

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options?.headers || {}),
    },
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => ({}))).error || "请求失败",
    );
  return response.json();
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [player, setPlayer] = useState<Player>(() => loadPlayer());
  const [editing, setEditing] = useState(false);
  const [game, setGame] = useState<GameState | null>(null);
  const [ticket, setTicket] = useState("");
  const [matchAccessToken, setMatchAccessToken] = useState("");
  const [sessionToken, setSessionToken] = useState("");
  const [sessionReady, setSessionReady] = useState(false);
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(null);
  const [matchSeconds, setMatchSeconds] = useState(0);
  const [error, setError] = useState("");
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("connecting");
  const [authenticated, setAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    localStorage.setItem("miaoda-player", JSON.stringify(player));
  }, [player]);
  useEffect(() => {
    if (!sessionReady || !sessionToken) return;
    const timer = setTimeout(
      () =>
        api("/api/player/session", {
          method: "POST",
          body: JSON.stringify({
            playerId: player.id,
            sessionToken,
            nickname: player.nickname,
            avatar: player.avatar,
          }),
        }).catch(() => {}),
      350,
    );
    return () => clearTimeout(timer);
  }, [player.nickname, player.avatar, sessionReady, sessionToken]);
  useEffect(() => {
    const stored = readStored<StoredSession>("miaoda-session", {});
    if (!stored.playerId || !stored.sessionToken) {
      setAuthChecked(true);
      return;
    }
    api<{ player: Player; sessionToken: string }>("/api/player/session", {
      method: "POST",
      body: JSON.stringify({
        ...stored,
        nickname: player.nickname,
        avatar: player.avatar,
      }),
    })
      .then(({ player: serverPlayer, sessionToken: token }) => {
        setPlayer(serverPlayer);
        setSessionToken(token);
        setSessionReady(true);
        setAuthenticated(true);
        setAuthChecked(true);
        localStorage.setItem(
          "miaoda-session",
          JSON.stringify({
            playerId: serverPlayer.id,
            sessionToken: token,
            nickname: serverPlayer.nickname,
            avatar: serverPlayer.avatar,
          }),
        );
        const saved = readStored<ActiveMatch | null>(
          "miaoda-active-match",
          null,
        );
        if (saved) {
          setActiveMatch(saved);
          enterGame(saved.gameId, saved.accessToken, serverPlayer.id).catch(
            () => localStorage.removeItem("miaoda-active-match"),
          );
        }
      })
      .catch(() => {
        localStorage.removeItem("miaoda-session");
        setAuthChecked(true);
        setError("");
      });
  }, []);
  useEffect(() => {
    if (screen !== "leaderboard") return;
    api<LeaderboardEntry[]>("/api/leaderboard")
      .then((d) => d.length && setLeaderboard(d))
      .catch(() => {});
  }, [screen]);

  const startMatch = async (mode: "quick" | "bot" = "quick") => {
    setError("");
    setMatchSeconds(0);
    setScreen("matching");
    if (!sessionReady) {
      setError("玩家身份正在初始化，请稍候");
      setScreen("home");
      return;
    }
    try {
      const result = await api<{
        status: string;
        ticket: string;
        accessToken: string;
        gameId?: string;
      }>("/api/match/join", {
        method: "POST",
        body: JSON.stringify({ player, sessionToken, mode }),
      });
      setTicket(result.ticket);
      setMatchAccessToken(result.accessToken);
      if (result.gameId) {
        await enterGame(result.gameId, result.accessToken);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "匹配失败");
      setScreen("home");
    }
  };

  const enterGame = async (
    gameId: string,
    accessToken: string,
    playerId = player.id,
  ) => {
    const state = await api<GameState>(
      `/api/game/${gameId}/state?playerId=${playerId}`,
      { headers: { authorization: `Bearer ${accessToken}` } },
    );
    const active = { gameId, accessToken };
    setActiveMatch(active);
    localStorage.setItem("miaoda-active-match", JSON.stringify(active));
    setGame(state);
    setScreen("game");
  };

  useEffect(() => {
    if (screen !== "matching") return;
    const clock = setInterval(() => setMatchSeconds((s) => s + 1), 1000);
    const poll = setInterval(async () => {
      if (!ticket) return;
      try {
        const r = await api<{
          status: string;
          gameId?: string;
          accessToken: string;
        }>(`/api/match/poll?ticket=${encodeURIComponent(ticket)}`, {
          headers: { authorization: `Bearer ${matchAccessToken}` },
        });
        if (r.gameId) {
          clearInterval(poll);
          await enterGame(r.gameId, r.accessToken);
        }
      } catch {}
    }, 900);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [screen, ticket, matchAccessToken]);

  useEffect(() => {
    if (screen !== "game" || !game || !activeMatch) return;
    let stopped = false,
      retry = 0,
      socket: WebSocket | undefined;
    setConnectionState("connecting");
    const connect = () => {
      const protocol = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(
        `${protocol}//${location.host}/api/game/${game.id}/ws?playerId=${encodeURIComponent(player.id)}&token=${encodeURIComponent(activeMatch.accessToken)}`,
      );
      socket.onopen = () => {
        retry = 0;
        setConnectionState("live");
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === "state") setGame(message.state);
        } catch {}
      };
      socket.onclose = () => {
        if (!stopped) {
          setConnectionState("fallback");
          setTimeout(connect, Math.min(10000, 750 * 2 ** retry++));
        }
      };
    };
    connect();
    const heartbeat = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ type: "ping" }));
    }, 20000);
    const fallback = setInterval(
      () =>
        api<GameState>(`/api/game/${game.id}/state?playerId=${player.id}`, {
          headers: { authorization: `Bearer ${activeMatch.accessToken}` },
        })
          .then(setGame)
          .catch(() => {}),
      5000,
    );
    return () => {
      stopped = true;
      clearInterval(heartbeat);
      clearInterval(fallback);
      socket?.close();
    };
  }, [screen, game?.id, activeMatch?.accessToken, player.id]);

  const cancelMatch = () => {
    if (ticket)
      api("/api/match/cancel", {
        method: "POST",
        body: JSON.stringify({ ticket, accessToken: matchAccessToken }),
      }).catch(() => {});
    setTicket("");
    setScreen("home");
  };
  const leaveGame = () => {
    setGame(null);
    setActiveMatch(null);
    localStorage.removeItem("miaoda-active-match");
    setScreen("home");
    if (sessionToken)
      api<{ player: Player }>("/api/player/session", {
        method: "POST",
        body: JSON.stringify({
          playerId: player.id,
          sessionToken,
          nickname: player.nickname,
          avatar: player.avatar,
        }),
      })
        .then((r) => setPlayer(r.player))
        .catch(() => {});
  };
  const rematch = () => {
    setGame(null);
    setActiveMatch(null);
    localStorage.removeItem("miaoda-active-match");
    void startMatch();
  };
  const logout = () => {
    localStorage.removeItem("miaoda-session");
    localStorage.removeItem("miaoda-active-match");
    localStorage.removeItem("miaoda-player");
    setSessionToken("");
    setSessionReady(false);
    setAuthenticated(false);
    setScreen("home");
  };

  if (!authChecked)
    return (
      <main className="auth-page">
        <div className="auth-card auth-loading">正在检查登录状态…</div>
      </main>
    );
  if (!authenticated)
    return (
      <AuthGate
        onSuccess={({
          player: serverPlayer,
          sessionToken: token,
          username,
        }) => {
          setPlayer(serverPlayer);
          setSessionToken(token);
          setSessionReady(true);
          setAuthenticated(true);
          localStorage.setItem(
            "miaoda-session",
            JSON.stringify({
              playerId: serverPlayer.id,
              sessionToken: token,
              nickname: serverPlayer.nickname,
              avatar: serverPlayer.avatar,
              username,
            }),
          );
        }}
      />
    );
  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      {screen === "home" && (
        <Home
          player={player}
          setPlayer={setPlayer}
          editing={editing}
          setEditing={setEditing}
          startMatch={startMatch}
          showLeaderboard={() => setScreen("leaderboard")}
          sessionReady={sessionReady}
          logout={logout}
        />
      )}
      {screen === "matching" && (
        <Matching player={player} seconds={matchSeconds} cancel={cancelMatch} />
      )}
      {screen === "game" && game && activeMatch && (
        <Battle
          game={game}
          me={player}
          accessToken={activeMatch.accessToken}
          connectionState={connectionState}
          exit={leaveGame}
          rematch={rematch}
        />
      )}
      {screen === "leaderboard" && (
        <Leaderboard
          data={leaderboard}
          me={player}
          back={() => setScreen("home")}
        />
      )}
      {error && <div className="toast-error">{error}</div>}
    </div>
  );
}

function AuthGate({
  onSuccess,
}: {
  onSuccess: (value: {
    player: Player;
    sessionToken: string;
    username: string;
  }) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const result = await api<{
        player: Player;
        sessionToken: string;
        isAdmin?: boolean;
      }>(path, {
        method: "POST",
        body: JSON.stringify({
          username,
          password,
          registrationCode: code,
          nickname: nickname || username,
        }),
      });
      onSuccess({
        player: result.player,
        sessionToken: result.sessionToken,
        username: username.trim().toLowerCase(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="auth-page">
      <div
        className="auth-card"
        onKeyDown={(event) => event.key === "Enter" && void submit()}
      >
        <Logo />
        <div className="auth-kicker">中文趣味知识对战</div>
        <h1>{mode === "login" ? "登录妙答 PK" : "注册新账号"}</h1>
        <p>
          {mode === "login"
            ? "登录后才能匹配、答题和保存排行榜战绩。"
            : "注册需要正确的内部通密，账号可长期保存战绩。"}
        </p>
        <label>
          用户名
          <input
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="3-20 位中文或字母"
          />
        </label>
        <label>
          密码
          <input
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 8 位"
          />
        </label>
        {mode === "register" && (
          <>
            <label>
              注册通密
              <input
                type="password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="请输入通密"
              />
            </label>
            <label>
              显示昵称（可选）
              <input
                maxLength={12}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="默认使用用户名"
              />
            </label>
          </>
        )}{" "}
        {error && <div className="auth-error">{error}</div>}
        <button
          className="auth-submit"
          onClick={() => void submit()}
          disabled={busy || !username.trim() || !password}
        >
          {busy ? "请稍候…" : mode === "login" ? "登录" : "验证通密并注册"}
        </button>
        <button
          className="auth-switch"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login" ? "还没有账号？立即注册" : "已有账号？返回登录"}
        </button>
      </div>
    </main>
  );
}

function Logo() {
  return (
    <div className="logo">
      <span className="logo-mark">
        <Sparkles size={21} />
      </span>
      <span>妙答</span>
      <b>PK</b>
    </div>
  );
}

function Home({
  player,
  setPlayer,
  editing,
  setEditing,
  startMatch,
  showLeaderboard,
  sessionReady,
  logout,
}: {
  player: Player;
  setPlayer: (p: Player) => void;
  editing: boolean;
  setEditing: (v: boolean) => void;
  startMatch: (mode?: "quick" | "bot") => void;
  showLeaderboard: () => void;
  sessionReady: boolean;
  logout: () => void;
}) {
  return (
    <main className="page home-page">
      <header className="topbar">
        <Logo />
        <div className="top-actions">
          <button className="sound-btn" aria-label="声音">
            <Volume2 size={18} />
          </button>
          <button className="profile-chip" onClick={() => setEditing(true)}>
            <span>{player.avatar}</span>
            <div>
              <b>{player.nickname}</b>
              <small>
                <Medal size={12} /> 青铜 · {player.rating}
              </small>
            </div>
          </button>
        </div>
      </header>
      <section className="hero-grid">
        <div className="hero-copy">
          <div className="eyebrow">
            <Flame size={16} /> 中文趣味知识对战
          </div>
          <h1>
            不靠蒙，
            <br />
            <em>真会答</em>才算赢。
          </h1>
          <p>
            填空、简答、脑洞谜题和估数挑战。匹配一个旗鼓相当的对手，用答案一决高下。
          </p>
          <div className="hero-stats">
            <span>
              <b>7</b> 题一局
            </span>
            <i />
            <span>
              <b>15s</b> 极速作答
            </span>
            <i />
            <span>
              <b>24</b> 胜利段位分
            </span>
          </div>
        </div>
        <div className="mode-stack">
          <button
            className="quick-match"
            onClick={() => startMatch()}
            disabled={!sessionReady}
          >
            <span className="match-icon">
              <Swords size={32} />
            </span>
            <span className="match-copy">
              <small>{sessionReady ? "推荐玩法" : "正在连接 Cloudflare"}</small>
              <strong>快速匹配</strong>
              <em>真人优先 · 6 秒机器人补位</em>
            </span>
            <span className="match-arrow">
              <ChevronRight />
            </span>
          </button>
          <div className="secondary-modes">
            <button
              className="mode-card"
              onClick={() => startMatch("bot")}
              disabled={!sessionReady}
            >
              <span className="purple">
                <Bot />
              </span>
              <div>
                <b>人机练习</b>
                <small>立即开始</small>
              </div>
              <ChevronRight size={18} />
            </button>
            <button className="mode-card disabled">
              <span className="orange">
                <Users />
              </span>
              <div>
                <b>好友约战</b>
                <small>即将开放</small>
              </div>
              <span className="soon">开发中</span>
            </button>
          </div>
        </div>
      </section>
      <section className="section-block">
        <div className="section-title">
          <div>
            <small>趣味题场</small>
            <h2>一局混合这些题型</h2>
          </div>
        </div>
        <div className="category-grid">
          {CATEGORIES.map((c) => (
            <div className={`category-card ${c.color}`} key={c.name}>
              <span>{c.icon}</span>
              <div>
                <b>{c.name}</b>
                <small>{c.count}</small>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="bottom-grid">
        <button className="rank-banner" onClick={showLeaderboard}>
          <div className="rank-crown">
            <Crown />
          </div>
          <div>
            <small>本周巅峰榜</small>
            <b>看看谁是最强大脑</b>
            <span>
              查看排行榜 <ChevronRight size={14} />
            </span>
          </div>
          <div className="podium">
            <span>🥈</span>
            <span>👑</span>
            <span>🥉</span>
          </div>
        </button>
        <div className="fair-card">
          <span>
            <ShieldCheck />
          </span>
          <div>
            <b>公平竞技</b>
            <small>答案仅在服务端判定，双方同题、同步计时</small>
          </div>
        </div>
      </section>
      <nav className="mobile-nav">
        <button className="active">
          <HomeIcon />
          <span>首页</span>
        </button>
        <button onClick={showLeaderboard}>
          <Trophy />
          <span>排行</span>
        </button>
        <button>
          <BookOpen />
          <span>题库</span>
        </button>
        <button onClick={() => setEditing(true)}>
          <span className="nav-avatar">{player.avatar}</span>
          <span>我的</span>
        </button>
      </nav>
      {editing && (
        <ProfileModal
          player={player}
          save={(p) => {
            setPlayer(p);
            setEditing(false);
          }}
          close={() => setEditing(false)}
          logout={logout}
        />
      )}
    </main>
  );
}

function ProfileModal({
  player,
  save,
  close,
  logout,
}: {
  player: Player;
  save: (p: Player) => void;
  close: () => void;
  logout: () => void;
}) {
  const [name, setName] = useState(player.nickname);
  const [avatar, setAvatar] = useState(player.avatar);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => e.currentTarget === e.target && close()}
    >
      <div className="profile-modal">
        <button className="modal-close" onClick={close}>
          <X />
        </button>
        <small className="modal-kicker">玩家档案</small>
        <h2>选一个你的答题分身</h2>
        <div className="avatar-picker">
          {AVATARS.map((a) => (
            <button
              className={a === avatar ? "selected" : ""}
              onClick={() => setAvatar(a)}
              key={a}
            >
              {a}
            </button>
          ))}
        </div>
        <label>
          昵称
          <input
            maxLength={10}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          className="save-btn"
          onClick={() =>
            name.trim() && save({ ...player, nickname: name.trim(), avatar })
          }
        >
          保存并出发
        </button>
        <button className="logout-btn" onClick={logout}>
          退出当前账号
        </button>
      </div>
    </div>
  );
}

function Matching({
  player,
  seconds,
  cancel,
}: {
  player: Player;
  seconds: number;
  cancel: () => void;
}) {
  return (
    <main className="page matching-page">
      <header className="topbar">
        <Logo />
        <button className="text-button" onClick={cancel}>
          取消匹配
        </button>
      </header>
      <section className="matching-stage">
        <div className="radar">
          <i />
          <i />
          <i />
          <span className="radar-line" />
          <div className="my-avatar">{player.avatar}</div>
          <span className="float-avatar a">🐯</span>
          <span className="float-avatar b">🐼</span>
          <span className="float-avatar c">🐲</span>
        </div>
        <div className="searching">
          <span>
            <Search size={17} /> 正在寻找对手
          </span>
          <h1>{seconds < 6 ? "匹配旗鼓相当的玩家…" : "正在召唤答题机器人…"}</h1>
          <p>已等待 {seconds} 秒 · 预计很快开始</p>
        </div>
        <div className="match-tip">
          <Brain />
          <div>
            <b>小妙招</b>
            <span>简答题写中关键词也能得分，不必和标准答案一字不差。</span>
          </div>
        </div>
      </section>
    </main>
  );
}

function Battle({
  game,
  me,
  accessToken,
  connectionState,
  exit,
  rematch,
}: {
  game: GameState;
  me: Player;
  accessToken: string;
  connectionState: ConnectionState;
  exit: () => void;
  rematch: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [now, setNow] = useState(Date.now());
  const composing = useRef(false);
  const opponent = game.players.find((p) => p.id !== me.id)!;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    setAnswer("");
    setSubmitting(false);
    setSubmitError("");
  }, [game.round]);
  const serverSyncedAt = useMemo(() => Date.now(), [game.serverNow]);
  const serverNow = (game.serverNow || serverSyncedAt) + (now - serverSyncedAt);
  const seconds = Math.max(0, Math.ceil((game.roundEndsAt - serverNow) / 1000));
  const timePct = Math.max(
    0,
    Math.min(
      100,
      (game.roundEndsAt - serverNow) / (game.question?.timeLimit || 15) / 10,
    ),
  );
  const submitted = Boolean(game.myAnswer?.submittedAt);
  const submit = async () => {
    if (!answer.trim() || submitted || composing.current || seconds <= 0)
      return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await api(`/api/game/${game.id}/answer?playerId=${me.id}`, {
        method: "POST",
        headers: { authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ answer: answer.trim() }),
      });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "提交失败，请重试");
    } finally {
      setSubmitting(false);
    }
  };
  const forfeit = async () => {
    if (!confirm("现在退出会判负，确定退出本局吗？")) return;
    await api(`/api/game/${game.id}/forfeit?playerId=${me.id}`, {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}` },
    }).catch(() => {});
  };
  if (game.phase === "finished")
    return <Result game={game} me={me} exit={exit} rematch={rematch} />;
  return (
    <main className="battle-page">
      <header className="battle-top">
        <Logo />
        <div className="round-pill">
          第 <b>{game.round + 1}</b> / {game.totalRounds} 题
        </div>
        <div className="battle-actions">
          <span className={`online-dot ${connectionState}`}>
            {connectionState === "live"
              ? "实时"
              : connectionState === "fallback"
                ? "同步中"
                : "连接中"}
          </span>
          <button className="quit-battle" onClick={forfeit}>
            退出
          </button>
        </div>
      </header>
      <section className="versus-board">
        <PlayerHud
          player={me}
          health={game.health[me.id]}
          score={game.scores[me.id]}
          streak={game.streaks[me.id]}
          mine
        />
        <div className="versus">
          <span>VS</span>
          <small>{seconds}s</small>
        </div>
        <PlayerHud
          player={opponent}
          health={game.health[opponent.id]}
          score={game.scores[opponent.id]}
          streak={game.streaks[opponent.id]}
        />
      </section>
      <div className="timer-track">
        <span style={{ width: `${timePct}%` }} />
      </div>
      <section className={`question-stage ${game.phase}`}>
        <div className="question-meta">
          <span>{game.question?.category}</span>
          <em>
            {game.question?.type === "short"
              ? "关键词简答"
              : game.question?.type === "estimate"
                ? "估数挑战"
                : game.question?.type === "riddle"
                  ? "趣味问答"
                  : "填空题"}
          </em>
        </div>
        <h1>{game.question?.prompt}</h1>
        {game.question?.hint && (
          <p className="hint">
            <Sparkles size={15} />
            {game.question.hint}
          </p>
        )}
        {game.phase === "playing" && !submitted && seconds > 0 && (
          <div className="answer-box">
            <Keyboard />
            <input
              autoFocus
              value={answer}
              inputMode={
                game.question?.type === "estimate" ? "numeric" : "text"
              }
              placeholder={
                game.question?.type === "short"
                  ? "写下你想到的答案…"
                  : "请输入答案…"
              }
              onChange={(e) => setAnswer(e.target.value)}
              onCompositionStart={() => (composing.current = true)}
              onCompositionEnd={() => (composing.current = false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !composing.current) submit();
              }}
            />
            <button disabled={!answer.trim() || submitting} onClick={submit}>
              确定
            </button>
          </div>
        )}
        {game.phase === "playing" && !submitted && seconds <= 0 && (
          <div className="timeout-lock">
            <span>⌛</span>
            <b>本题时间到</b>
            <small>服务端正在锁定答案并结算本题…</small>
          </div>
        )}
        {game.phase === "playing" && submitted && (
          <div className="waiting-answer">
            <span className="pulse-check">✓</span>
            <b>答案已提交</b>
            <small>
              {game.opponentAnswered
                ? "对手也已作答，即将揭晓"
                : "等待对手作答…"}
            </small>
          </div>
        )}
        {submitError && <div className="inline-error">{submitError}</div>}
        {game.phase === "reveal" && game.reveal && (
          <Reveal game={game} me={me} opponent={opponent} />
        )}
        <div className="answer-note">
          {game.question?.type === "short"
            ? "命中关键知识点即可得分"
            : "系统会自动忽略标点、空格，并识别常见表达"}
        </div>
      </section>
    </main>
  );
}

function PlayerHud({
  player,
  health,
  score,
  streak,
  mine,
}: {
  player: Player;
  health: number;
  score: number;
  streak: number;
  mine?: boolean;
}) {
  return (
    <div className={`player-hud ${mine ? "mine" : ""}`}>
      <div className="hud-avatar">
        {player.avatar}
        <i>{player.isBot ? <Bot size={11} /> : ""}</i>
      </div>
      <div className="hud-body">
        <div className="hud-name">
          <b>
            {mine ? "我 · " : ""}
            {player.nickname}
          </b>
          <span>{score} 分</span>
        </div>
        <div className="health">
          <span style={{ width: `${health}%` }} />
        </div>
        <div className="hud-foot">
          <small>
            <Medal size={11} />
            {player.rating}
          </small>
          {streak >= 2 && (
            <em>
              <Flame size={11} />
              {streak} 连对
            </em>
          )}
        </div>
      </div>
    </div>
  );
}

function Reveal({
  game,
  me,
  opponent,
}: {
  game: GameState;
  me: Player;
  opponent: Player;
}) {
  const mine = game.reveal!.results[me.id],
    theirs = game.reveal!.results[opponent.id];
  const title = mine?.timedOut
    ? "超时未作答"
    : mine?.correct
      ? "答对了！"
      : "差一点！";
  return (
    <div className="reveal-card">
      <div
        className={`verdict ${mine?.correct ? "correct" : mine?.timedOut ? "timeout" : "wrong"}`}
      >
        <span>{title}</span>
        <b>{mine?.score ? `+${mine.score} 分` : "本题未得分"}</b>
      </div>
      <div className="accepted">
        <small>
          {game.question?.type === "estimate" ? "参考值" : "参考答案"}
        </small>
        <strong>
          {game.reveal!.target ??
            (game.reveal!.acceptedAnswers.join(" / ") || "按关键词计分")}
        </strong>
      </div>
      <p>{game.reveal!.explanation}</p>
      <div className="answer-compare">
        <span>
          <i>{me.avatar}</i>
          <small>你的答案</small>
          <b>{mine?.timedOut ? "⌛ 超时" : mine?.answer || "未作答"}</b>
        </span>
        <span>
          <i>{opponent.avatar}</i>
          <small>对手答案</small>
          <b>{theirs?.timedOut ? "⌛ 超时" : theirs?.answer || "未作答"}</b>
        </span>
      </div>
    </div>
  );
}

function Result({
  game,
  me,
  exit,
  rematch,
}: {
  game: GameState;
  me: Player;
  exit: () => void;
  rematch: () => void;
}) {
  const draw = !game.winnerId,
    won = game.winnerId === me.id,
    opponent = game.players.find((p) => p.id !== me.id)!;
  const delta = game.ratingDeltas?.[me.id] || 0;
  return (
    <main className="result-page">
      <div className="confetti">✦　·　✦　·　✦</div>
      <div className={`result-emblem ${draw ? "draw" : won ? "win" : "lose"}`}>
        {won ? <Crown /> : <Gauge />}
      </div>
      <small className="result-kicker">本局战报</small>
      <h1>
        {draw ? "势均力敌，平局！" : won ? "漂亮，拿下！" : "惜败，再来一局！"}
      </h1>
      <p>
        {draw
          ? "双方难分高下，再来一局见真章。"
          : won
            ? "知识和手速都在线，段位分正在上涨。"
            : "你已经很接近了，看看错题再战。"}
      </p>
      <div className="final-score">
        <span>
          <i>{me.avatar}</i>
          <b>{game.scores[me.id]}</b>
          <small>你的得分</small>
        </span>
        <em>:</em>
        <span>
          <i>{opponent.avatar}</i>
          <b>{game.scores[opponent.id]}</b>
          <small>{opponent.nickname}</small>
        </span>
      </div>
      <div className="rewards">
        <span>
          <Trophy />
          <b>{delta > 0 ? `+${delta}` : delta}</b>
          <small>段位分</small>
        </span>
        <span>
          <Flame />
          <b>{Math.max(...Object.values(game.streaks))}</b>
          <small>最高连对</small>
        </span>
        <span>
          <Brain />
          <b>{game.totalRounds}</b>
          <small>完成题目</small>
        </span>
      </div>
      <button className="primary-result" onClick={rematch}>
        <Swords /> 再来一局
      </button>
      <button className="ghost-result" onClick={exit}>
        返回首页
      </button>
    </main>
  );
}

function Leaderboard({
  data,
  me,
  back,
}: {
  data: LeaderboardEntry[];
  me: Player;
  back: () => void;
}) {
  return (
    <main className="page leaderboard-page">
      <header className="topbar">
        <button className="back-btn" onClick={back}>
          <ArrowLeft />
        </button>
        <Logo />
        <span className="header-spacer" />
      </header>
      <section className="leader-head">
        <div className="eyebrow">
          <Trophy size={16} /> 荣耀殿堂
        </div>
        <h1>巅峰排行榜</h1>
        <p>每一次认真作答，都在向榜首靠近。</p>
      </section>
      <div className="leader-list">
        {data.map((p, i) => (
          <div className={`leader-row rank-${i + 1}`} key={p.id}>
            <span className="rank-no">
              {i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}
            </span>
            <i>{p.avatar}</i>
            <div>
              <b>
                {p.nickname}
                {p.id === me.id && <em>我</em>}
              </b>
              <small>
                {p.wins} 胜 · {p.streak} 连胜
              </small>
            </div>
            <strong>
              {p.rating}
              <small>段位分</small>
            </strong>
          </div>
        ))}
      </div>
      <div className="my-rank">
        <span>{me.avatar}</span>
        <div>
          <small>我的当前段位</small>
          <b>青铜探索者</b>
        </div>
        <strong>{me.rating}</strong>
      </div>
    </main>
  );
}
