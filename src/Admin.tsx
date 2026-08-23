import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  Ban,
  BookOpen,
  Check,
  RefreshCw,
  Save,
  Search,
  Shield,
  Users,
} from "lucide-react";

type UserRow = {
  id: string;
  username: string;
  nickname: string;
  avatar: string;
  rating: number;
  wins: number;
  losses: number;
  streak: number;
  banned: number;
  created_at: number;
};
type Stats = {
  players: { total: number; banned: number; average_rating: number };
  matches: { total: number; today: number };
  bank?: {
    version_id: string;
    question_count: number;
    created_at: number;
    created_by: string;
    note: string;
  };
};

async function adminApi<T>(path: string, options?: RequestInit): Promise<T> {
  const stored = (() => {
    try {
      return JSON.parse(localStorage.getItem("miaoda-session") || "{}");
    } catch {
      return {};
    }
  })();
  const response = await fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      authorization: stored.sessionToken ? `Bearer ${stored.sessionToken}` : "",
      ...(options?.headers || {}),
    },
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => ({}))).error || "管理请求失败",
    );
  return response.json();
}

export default function AdminConsole() {
  const [username, setUsername] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [note, setNote] = useState("");
  const refresh = async () => {
    setBusy(true);
    try {
      const [me, s, u] = await Promise.all([
        adminApi<{ username: string }>("/api/admin/me"),
        adminApi<Stats>("/api/admin/stats"),
        adminApi<UserRow[]>(
          `/api/admin/users?search=${encodeURIComponent(search)}`,
        ),
      ]);
      setUsername(me.username);
      setStats(s);
      setUsers(u);
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "无法读取管理数据");
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, []);
  const saveUser = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await adminApi(`/api/admin/users/${encodeURIComponent(selected.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          nickname: selected.nickname,
          avatar: selected.avatar,
          rating: selected.rating,
          banned: Boolean(selected.banned),
        }),
      });
      setMessage("用户资料已保存");
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };
  const publish = async () => {
    setBusy(true);
    try {
      const parsed = JSON.parse(jsonText) as unknown[];
      const questions = Array.isArray(parsed)
        ? parsed
        : (parsed as { questions: unknown[] }).questions;
      const result = await adminApi<{ imported: number; version: string }>(
        "/api/admin/questions/import",
        { method: "POST", body: JSON.stringify({ questions, note }) },
      );
      setMessage(`已发布 ${result.imported} 道题，版本 ${result.version}`);
      setJsonText("");
      await refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "题库 JSON 无法导入");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="logo">
          <span className="logo-mark">
            <Shield size={19} />
          </span>
          <span>妙答</span>
          <b>后台</b>
        </div>
        <div className="admin-identity">
          {username || "管理员账号"}
          <button onClick={() => void refresh()} disabled={busy}>
            <RefreshCw size={15} />
          </button>
        </div>
      </header>
      <main className="admin-main">
        <div className="admin-title">
          <div>
            <small>受保护的运营控制台</small>
            <h1>管理中心</h1>
          </div>
          <span className="access-badge">
            <Check size={14} /> 管理员已验证
          </span>
        </div>
        {message && <div className="admin-message">{message}</div>}
        <section className="admin-stat-grid">
          <Stat
            icon={<Users />}
            label="玩家总数"
            value={stats?.players.total ?? "—"}
            sub={stats ? `${stats.players.banned || 0} 个已暂停` : ""}
          />
          <Stat
            icon={<BookOpen />}
            label="当前题库"
            value={stats?.bank?.question_count ?? "—"}
            sub={stats?.bank?.version_id || "尚未发布 R2 题库"}
          />
          <Stat
            icon={<Shield />}
            label="累计对局"
            value={stats?.matches.total ?? "—"}
            sub={stats ? `今日 ${stats.matches.today || 0} 局` : ""}
          />
        </section>
        <section className="admin-grid">
          <div className="admin-card">
            <div className="admin-card-head">
              <div>
                <small>用户管理</small>
                <h2>玩家列表</h2>
              </div>
              <div className="admin-search">
                <Search size={15} />
                <input
                  placeholder="昵称或玩家 ID"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && void refresh()}
                />
              </div>
            </div>
            <div className="admin-users">
              {users.map((user) => (
                <button
                  className={`admin-user-row ${selected?.id === user.id ? "selected" : ""}`}
                  key={user.id}
                  onClick={() => setSelected({ ...user })}
                >
                  <span className="admin-avatar">{user.avatar}</span>
                  <span>
                    <b>{user.nickname}</b>
                    <small>
                      @{user.username || "旧版账号"} · {user.rating} 分 ·{" "}
                      {user.wins} 胜 / {user.losses} 负
                    </small>
                  </span>
                  {user.banned ? (
                    <em>
                      <Ban size={13} />
                      暂停
                    </em>
                  ) : (
                    <i>正常</i>
                  )}
                </button>
              ))}
              {!users.length && <div className="admin-empty">暂无玩家</div>}
            </div>
          </div>
          <div className="admin-card admin-editor">
            <small>用户资料</small>
            <h2>{selected ? selected.nickname : "选择一位玩家"}</h2>
            {selected ? (
              <>
                <label>
                  昵称
                  <input
                    value={selected.nickname}
                    onChange={(e) =>
                      setSelected({ ...selected, nickname: e.target.value })
                    }
                  />
                </label>
                <label>
                  头像
                  <input
                    value={selected.avatar}
                    onChange={(e) =>
                      setSelected({ ...selected, avatar: e.target.value })
                    }
                  />
                </label>
                <label>
                  段位分
                  <input
                    type="number"
                    value={selected.rating}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        rating: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="toggle-label">
                  <input
                    type="checkbox"
                    checked={Boolean(selected.banned)}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        banned: e.target.checked ? 1 : 0,
                      })
                    }
                  />{" "}
                  暂停匹配与排位
                </label>
                <button
                  className="admin-primary"
                  onClick={() => void saveUser()}
                  disabled={busy}
                >
                  <Save size={15} /> 保存用户
                </button>
              </>
            ) : (
              <p className="admin-placeholder">
                从左侧选择玩家后，可调整昵称、段位分或暂停状态。
              </p>
            )}
          </div>
        </section>
        <section className="admin-card bank-editor">
          <div className="admin-card-head">
            <div>
              <small>R2 题库发布</small>
              <h2>上传新题库</h2>
              <p>
                粘贴 JSON 数组，或粘贴 {'{"questions":[...]}'}。答案只存储在
                R2，不进入前端资源。
              </p>
            </div>
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder={
              '[{"id":"demo-1","category":"脑洞","type":"riddle",...}]'
            }
          />
          <div className="bank-actions">
            <input
              placeholder="版本备注（可选）"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button
              className="admin-primary"
              onClick={() => void publish()}
              disabled={busy || !jsonText.trim()}
            >
              <BookOpen size={15} /> 校验并发布到 R2
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  sub: string;
}) {
  return (
    <div className="admin-stat">
      <span>{icon}</span>
      <small>{label}</small>
      <strong>{value}</strong>
      <em>{sub}</em>
    </div>
  );
}
