# 妙答 PK · Cloudflare

面向中文用户的趣味知识实时对战网页。核心题型不是四选一，而是填空、简答、谜语和估数题。

## 当前已实现

- 游客昵称和头像，无登录墙
- Cloudflare Durable Objects 真人随机匹配
- 6 秒无人匹配时机器人补位
- 双方同题、同步计时、服务端判分
- 中文填空：忽略空格、标点、全半角，并允许合理的小范围错字
- 关键词简答：按知识点分别计分
- 趣味谜语、成语、诗词、汉字和估数题
- 答题速度加分、连对奖励、攻击和血量
- 7 题一局、答案揭晓、知识解析和最终结算
- D1 排行榜、玩家状态、对局摘要和 Elo 段位分
- R2 题库版本、完整答题明细和对局归档
- Durable Object Alarm 强制执行答题超时、揭晓倒计时和下一题
- WebSocket 实时推送，断线自动重连，并有轮询兜底
- 对局访问令牌、游客会话签名、服务端权威玩家段位
- 平局、主动认输、异常刷新后恢复未完成对局
- Cloudflare Access 保护的管理员控制台（用户维护、暂停、段位调整、R2 题库发布）
- 桌面端和手机端响应式 UI

项目不包含浏览器假对局。匹配、计时、判题和结算统一经过 Cloudflare，避免本地逻辑与正式环境不一致。

## 技术架构

```text
React + Vite
    ↓
Cloudflare Worker
    ├─ Matchmaker Durable Object：全局匹配队列
    ├─ GameRoom Durable Object：每场对局状态和权威判分
    ├─ D1：玩家、排行榜、对局摘要、题库版本元数据和审计日志
    ├─ R2：正式题库 JSON、完整对局归档
    └─ Workers Assets：前端静态文件
```

## 部署到 Cloudflare

推荐仓库名：`miaoda-pk-cloudflare`。

环境要求：Node.js 20+、Cloudflare 账号，以及已启用 Workers、D1、R2 和 Durable Objects 的账户。GitHub 仓库可以公开，题目答案和对局明细不会放入前端构建产物；正式题库通过管理员控制台写入 R2。

1. 安装依赖并登录 Cloudflare：

   ```bash
   npm install
   npx wrangler login
   ```

2. 创建 D1 和 R2：

   ```bash
   npx wrangler d1 create miaoda-db
   npx wrangler r2 bucket create miaoda-data
   ```

3. 把创建命令输出的 `database_id` 填入 `wrangler.jsonc`，替换：

   ```text
   REPLACE_WITH_YOUR_D1_DATABASE_ID
   ```

4. 初始化正式 D1。Wrangler 会依次执行 `migrations/0001_init.sql`、`0002_production_beta.sql` 和 `0003_r2_admin.sql`：

   ```bash
   npm run db:prod
   ```

5. 在 Cloudflare Zero Trust → Access → Applications 创建一个 Self-hosted 应用，保护 `你的域名/admin/*`，登录策略只允许你的管理员邮箱。将 Access 的 Team Domain、Application Audience 和管理员邮箱作为 Worker Secret 保存，不要提交到仓库：

   ```bash
   npx wrangler secret put ACCESS_TEAM_DOMAIN
   npx wrangler secret put ACCESS_AUD
   npx wrangler secret put ADMIN_EMAILS
   ```

6. （可选）设置一个紧急部署令牌。请使用密码管理器生成至少 32 字节的随机值，不要写进源码：

   ```bash
   npx wrangler secret put ADMIN_TOKEN
   ```

7. 构建并部署：

   ```bash
   npm run deploy
   ```

8. 访问 Wrangler 输出的 `workers.dev` 地址，或在 Cloudflare 控制台的 Worker 路由中绑定自己的域名。

9. 上线前建议在 Cloudflare 控制台配置：

   - 对 `/api/player/session`、`/api/match/*` 和 `/api/admin/*` 的速率限制
   - `/admin/*` 仅允许你的 Cloudflare Access 身份访问
   - 生产域名的 DNS、HTTPS 和基础告警

部署后可访问 `/api/health` 检查服务状态。不要在未替换 D1 ID、未执行远程迁移时直接发布。

## 添加题目

少量内置题位于 `worker/questions.ts`，只作为新部署、R2 暂时为空时的兜底题库。正式题库通过 `/admin` 管理后台导入 R2，这样答案不会出现在前端产物中，也不需要为改题重新部署。

导入请求格式如下：

```http
POST /api/admin/questions/import
（浏览器先通过 Cloudflare Access 登录；服务端校验 Access JWT）
Content-Type: application/json

{"questions":[ ... ]}
```

单次支持 7–5000 题，ID 只能使用字母、数字、下划线和短横线。接口会检查各题型必需的答案或评分规则，并将题库正文和答案保存到 R2；D1 只记录版本元数据。填空题示例：

```ts
{
  id: "poem-demo",
  category: "诗词大会",
  type: "fill",
  prompt: "海内存知己，________。",
  answers: ["天涯若比邻"],
  explanation: "出自王勃《送杜少府之任蜀州》。",
  timeLimit: 15,
  difficulty: 1
}
```

关键词简答题：

```ts
{
  id: "culture-demo",
  category: "中华文化",
  type: "short",
  prompt: "写出四大发明中的任意两项。",
  keywords: [
    { words: ["造纸术", "造纸"], score: 50 },
    { words: ["印刷术", "活字印刷"], score: 50 },
    { words: ["火药"], score: 50 },
    { words: ["指南针", "司南"], score: 50 }
  ],
  passScore: 100,
  explanation: "四大发明是造纸术、印刷术、火药和指南针。",
  timeLimit: 20,
  difficulty: 1
}
```

正确答案和评分关键词不会在作答阶段发送给浏览器，只在题目结束后揭晓。

## 管理后台

部署完成后访问 `/admin`。Cloudflare Access 登录成功后可以：

- 查看玩家数量、暂停用户和今日对局数
- 搜索玩家，修改昵称、头像、段位分或暂停匹配
- 粘贴 JSON 题库并发布到 R2
- 查看题库版本和发布人
- 按对局 ID 从 R2 下载完整对局归档

管理员操作会写入 D1 审计日志。不要把 `ADMIN_TOKEN`、Access Audience 或 Cloudflare API Token 提交到 GitHub。

## GitHub + Cloudflare 自动部署

可以把仓库连接到 Cloudflare Workers & Pages 的 Git 部署，也可以使用 GitHub Actions。推荐先用 Wrangler 手动完成一次 D1/R2/Access 配置，再开启自动构建：

- 构建命令：`npm ci && npm run build`
- 部署命令：`npx wrangler deploy`
- 生产分支：`main`
- 需要配置的 GitHub Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`

API Token 至少需要当前 Worker 的编辑权限、D1 编辑权限、R2 编辑权限和 Durable Objects 部署权限。D1 迁移建议单独作为发布步骤执行：`npx wrangler d1 migrations apply miaoda-db --remote`，不要让每个预览分支都修改生产 D1。

## 为什么 D1 很轻

一局 7 题，D1 只写 1 条 `matches` 摘要和真人玩家的 1–2 条段位更新；14 条答题明细、题目快照和判题结果压缩为一个 JSON 放入 R2。题库发布也只在 D1 保存版本号、对象键和数量，题目正文和答案在 R2。

## 当前边界

- 当前是无需注册的游客会话，不等同于可跨设备找回的正式账号。
- 好友邀请码、赛季任务、错题本、图片/音频题和可视化题库后台尚未开放。
- Cloudflare 账户级速率限制、WAF、Turnstile 和自定义域名需要部署者在自己的账户中配置。

正式排位题库应保存在 R2，通过 `/admin` 发布，不要把含答案的 JSON 提交到 GitHub。
