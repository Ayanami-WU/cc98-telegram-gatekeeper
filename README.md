# CC98 Telegram Gatekeeper

一个运行在 Cloudflare Workers 上的 Telegram 入群验证服务。用户申请加入群组后，bot 会先在私聊里确认 Telegram 身份，再引导用户完成 CC98 登录，最后自动批准 join request。

这条分支是“原生 Telegram 验证闭环”模式：

- 继续使用 Telegram `chat_join_request`
- 继续使用 `pending_verifications + bindings + audit_logs`
- 支持多群配置
- 不引入 nmBot 认领流，也不引入人工放行后台

## 流程概览

1. 用户申请加入一个开启了 join request 的 Telegram 群。
2. bot 收到 `chat_join_request`，按 `chat_id` 匹配 `GROUPS_CONFIG_JSON`。
3. 若用户已有长期绑定，则自动放行。
4. 若用户尚未绑定，则 bot 私聊下发深链按钮。
5. 用户在私聊里点击按钮，bot 确认 Telegram 身份，并生成带签名的 `/verify/start` 链接。
6. 用户完成 CC98 登录。
7. Worker 回调成功后写入 `bindings`，更新 `pending_verifications`，并自动调用 Telegram `approveChatJoinRequest`。

## 技术栈

- Cloudflare Workers
- Hono
- grammY
- Cloudflare D1

## 数据模型

沿用三张主表：

- `pending_verifications`: 单次入群验证请求
- `bindings`: Telegram 用户与 CC98 账号的长期绑定
- `audit_logs`: 关键事件审计轨迹

新增 migration 会给 `pending_verifications` 增加 `group_key`，用于把验证请求和群配置关联起来。

## 本地准备

1. 安装依赖

```bash
npm install
```

2. 创建 D1 数据库，并把 `database_id` 填进 [wrangler.jsonc](./wrangler.jsonc)

```bash
npx wrangler d1 create cc98-telegram-gatekeeper
```

3. 应用 migration

```bash
npm run db:migrate:local
```

4. 复制示例配置

```bash
cp .dev.vars.example .dev.vars
```

5. 编辑 `wrangler.jsonc` 中的非敏感变量：

- `APP_BASE_URL`
- `BOT_USERNAME`
- `CC98_CLIENT_ID`
- `CC98_REDIRECT_URI`
- `GROUPS_CONFIG_JSON`

6. 编辑 `.dev.vars` 中的敏感信息：

- `BOT_TOKEN`
- `BOT_USERNAME`
- `TELEGRAM_WEBHOOK_SECRET`
- `CC98_CLIENT_SECRET`
- `STATE_SIGNING_SECRET`

## `GROUPS_CONFIG_JSON` 格式

配置必须是数组，示例：

```json
[
  {
    "key": "cc98-main",
    "chatId": -1001234567890,
    "name": "CC98 主群",
    "description": "完成 CC98 绑定后，系统会自动批准你的入群申请。",
    "verificationTtlMinutes": 30
  },
  {
    "key": "cc98-dev",
    "chatId": -1009876543210,
    "name": "CC98 开发群",
    "description": "开发群同样要求先完成 CC98 登录。",
    "verificationTtlMinutes": 10
  }
]
```

字段说明：

- `key`: 群组配置唯一标识
- `chatId`: Telegram 群的真实 `chat_id`
- `name`: 页面和 bot 文案里展示的群名
- `description`: 验证页展示文案，可选
- `verificationTtlMinutes`: 本群验证入口有效期，默认 30 分钟

## CC98 应用配置

前往 `https://openid.cc98.org/App/Create` 创建应用：

- 回调地址填写 `https://你的域名/oauth/cc98/callback`
- 授权类型选择授权码验证
- 授权领域选择用户标识

## Telegram 配置

1. 用 `@BotFather` 创建 bot，拿到 token。
2. 把 bot 拉进目标群，并授予“批准入群请求”权限。
3. 在目标群开启 join request / approve new members。
4. 设置 webhook：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<你的域名>/telegram/webhook&secret_token=<你的secret>"
```

## 开发与部署

本地开发：

```bash
npm run dev
```

类型检查：

```bash
npm run check
```

部署：

```bash
npm run deploy
```

生产环境建议写入 secrets：

```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put CC98_CLIENT_SECRET
npx wrangler secret put STATE_SIGNING_SECRET
```

## Cloudflare Workers 部署

### 方式一：使用 Wrangler 直接部署

适合先在本地完成配置，再直接发布到 Cloudflare。

1. 登录 Cloudflare

```bash
npx wrangler login
```

2. 确认 [wrangler.jsonc](./wrangler.jsonc) 中的 D1 `database_id`、`APP_BASE_URL`、`CC98_CLIENT_ID`、`CC98_REDIRECT_URI`、`BOT_USERNAME`、`GROUPS_CONFIG_JSON` 都已经替换为真实值

3. 写入生产环境 secrets

```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put CC98_CLIENT_SECRET
npx wrangler secret put STATE_SIGNING_SECRET
```

4. 执行生产 migration

```bash
npm run db:migrate
```

5. 部署 Worker

```bash
npm run deploy
```

部署完成后，Wrangler 会返回 Worker 地址。此时再继续配置自定义域名或 Telegram webhook。

### 方式二：通过 Cloudflare Dashboard / GitHub 集成部署

适合把仓库接到 Cloudflare，让 Worker 从 GitHub 自动构建和发布。

1. 把当前仓库推送到 GitHub
2. 在 Cloudflare Dashboard 进入 `Workers & Pages`
3. 选择导入 GitHub 仓库并连接本项目
4. 构建命令填写：

```bash
npm install
```

5. 部署命令填写：

```bash
npm run deploy
```

6. 在项目设置中配置：

- 普通变量：`APP_BASE_URL`、`BOT_USERNAME`、`CC98_CLIENT_ID`、`CC98_REDIRECT_URI`、`GROUPS_CONFIG_JSON`
- Secrets：`BOT_TOKEN`、`TELEGRAM_WEBHOOK_SECRET`、`CC98_CLIENT_SECRET`、`STATE_SIGNING_SECRET`
- D1 绑定：binding name 必须为 `DB`

如果你使用 Dashboard 管理 D1，也要确保绑定到和 `wrangler.jsonc` 一致的数据库。

### 部署后的必要步骤

1. 给 Worker 绑定生产域名，例如 `https://auth.example.com`
2. 确认以下地址可访问：

- `GET /`
- `POST /telegram/webhook`
- `GET /verify/start`
- `GET /oauth/cc98/callback`

3. 设置 Telegram webhook：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<你的域名>/telegram/webhook&secret_token=<你的secret>"
```

4. 校验 webhook 状态：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

建议在 webhook 配置完成后，再用测试账号跑一遍完整的入群验证流程。

## 首次上线检查清单

- 确认 `APP_BASE_URL` 与实际生产域名一致
- 确认 `CC98_REDIRECT_URI` 与 CC98 应用后台配置完全一致
- 确认 `BOT_USERNAME` 为不带 `@` 的 bot 用户名
- 确认 `GROUPS_CONFIG_JSON` 中每个 `chatId` 都对应真实 Telegram 群
- 确认 `BOT_TOKEN`、`TELEGRAM_WEBHOOK_SECRET`、`CC98_CLIENT_SECRET`、`STATE_SIGNING_SECRET` 已写入
- 确认 migration 已执行，`pending_verifications.group_key` 已生效
- 确认 bot 能私聊申请者；若用户从未启动 bot，Telegram 可能无法发送私聊消息

首次部署后建议验证：

- 访问 `GET /`，确认 Worker 正常返回服务状态
- 调用 Telegram `setWebhook` 后，再调用 `getWebhookInfo` 检查错误数
- 用测试账号在已配置群里发起一次 join request
- 确认 bot 私聊能发出验证按钮
- 确认 `/verify/start` 页面能显示正确的群名
- 确认 CC98 回调后 join request 自动批准
- 再次用同一账号申请入群，确认已绑定用户可直接自动通过
- 在 D1 里检查 `join_requested`、`telegram_confirmed`、`join_approved`、异常场景日志是否写入

## 当前限制

- 只支持 CC98 作为唯一验证源
- 不提供人工放行后台
- 群未配置时不会自动放行
- 若用户无法接收 bot 私聊，需要先主动与 bot 交互一次

如果日志中大量出现 `join_request_dm_failed`，通常说明用户没有先启动 bot，或者 Telegram 不允许 bot 主动私聊该用户。

## 当前 MVP 限制

- 只实现单次 join request -> CC98 验证 -> 自动批准的闭环。
- 默认按 `telegram_user_id` 维持长期绑定，后续重复申请可自动放行。
- 还没有管理员后台、群级策略和复杂风控。

## 排障

### bot 收不到 join request

优先检查以下几项：

- 目标群是否开启了 join request / approve new members
- bot 是否已经被加入目标群
- bot 是否具备批准入群请求的管理员权限
- Telegram webhook 是否已经正确设置到 `/telegram/webhook`
- `TELEGRAM_WEBHOOK_SECRET` 是否与 `setWebhook` 时传入的 `secret_token` 一致

排查命令：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

重点看：

- `url` 是否正确
- 是否存在 `last_error_message`
- 最近错误数是否持续增长

如果 Worker 日志里大量出现 403，通常是 webhook secret 不匹配。

### bot 没有私聊发出验证消息

当前流程依赖 bot 主动私聊申请者。如果私聊发送失败，常见原因是：

- 用户从未点开过 bot 对话
- 用户没有先执行过 `/start`
- Telegram 不允许 bot 向该用户主动发私聊

此时 D1 的 `audit_logs` 里通常会出现 `join_request_dm_failed`。

建议：

- 在群公告中提前要求成员先私聊 bot 并发送一次 `/start`
- 首次试运行时，用测试账号先手动打开 bot 对话再申请入群

### CC98 callback 失败

优先检查：

- `CC98_REDIRECT_URI` 是否与 CC98 应用后台完全一致
- `CC98_CLIENT_ID` 和 `CC98_CLIENT_SECRET` 是否正确
- 回调地址是否使用了最终生产域名
- Worker 是否真的暴露了 `/oauth/cc98/callback`

如果回调页面提示参数缺失或验证不存在：

- 检查 `state` 是否被改写或过期
- 检查用户是否先完成了 Telegram 身份确认
- 检查 D1 中对应的 `pending_verifications` 记录是否仍然存在

### 用户点了验证链接，但没有被批准入群

先看 D1：

- `pending_verifications.status` 是否已经变成 `verified` 或 `approved`
- `bindings` 是否写入了该 `telegram_user_id`
- `audit_logs` 中是否有 `join_approved` 或 `join_approval_failed`

常见原因：

- CC98 登录成功了，但 `approveChatJoinRequest` 调用失败
- bot 没有足够的群管理权限
- join request 已经过期、被管理员手动处理，或者状态已失效

如果 `bindings` 已成功写入，但当次没批准，可以让用户重新申请一次，已绑定账号会走自动批准分支。

### `/verify/start` 打不开或提示无效

优先检查：

- 链接中的 `state` 和 `sig` 是否完整
- `STATE_SIGNING_SECRET` 是否在部署后被改动
- `APP_BASE_URL` 是否和实际访问域名一致
- 该 `state` 对应记录是否已经过期

如果页面提示“等待 Telegram 确认”，说明用户还没有在 bot 私聊中完成 Telegram 身份确认，而是直接打开了网页链接。

### 日志里出现大量 500

按来源区分：

- `/telegram/webhook` 的 500：优先查 Telegram API 调用异常、D1 查询失败、bot handler 抛错
- `/oauth/cc98/callback` 的 500：优先查 CC98 token exchange、`id_token` 解析、批准入群接口

建议至少保留以下观测手段：

- Worker 实时日志
- `audit_logs` 表
- Telegram `getWebhookInfo`

如果你准备上线到真实群，建议先只用一个测试群和两个测试账号完整跑通一次，再放到正式群。

## 参考与引用

- Cloudflare Workers 文档：https://developers.cloudflare.com/workers/
- Cloudflare D1 文档：https://developers.cloudflare.com/d1/
- Hono on Cloudflare Workers：https://developers.cloudflare.com/workers/framework-guides/web-apps/more-web-frameworks/hono/
- grammY Cloudflare Workers 部署：https://grammy.dev/hosting/cloudflare-workers
- Telegram Bot API：https://core.telegram.org/bots/api
- Telegram `setWebhook` 说明：https://core.telegram.org/bots/api#setwebhook
- CC98 OpenID 应用创建：https://openid.cc98.org/App/Create
