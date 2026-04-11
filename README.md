# CC98 Telegram Gatekeeper

一个运行在 Cloudflare Workers 上的 MVP，用于把 Telegram 入群申请和 CC98 OpenID 验证绑定起来。

流程如下：

1. 用户申请加入开启 join request 的 Telegram 群。
2. bot 收到 `chat_join_request`，私聊用户一个验证按钮。
3. 用户在私聊里点按钮，bot 确认 Telegram 身份。
4. 用户跳转到 CC98 完成登录。
5. Worker 回调成功后写入绑定关系，并自动批准这次入群申请。

## 技术栈

- Cloudflare Workers
- Hono
- grammY
- Cloudflare D1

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

4. 复制示例 secret 文件

```bash
cp .dev.vars.example .dev.vars
```

5. 编辑 `wrangler.jsonc` 中的非敏感变量：

- `APP_BASE_URL`
- `BOT_USERNAME`
- `CC98_CLIENT_ID`
- `CC98_REDIRECT_URI`

6. 编辑 `.dev.vars` 中的敏感信息：

- `BOT_TOKEN`
- `BOT_USERNAME`
- `TELEGRAM_WEBHOOK_SECRET`
- `CC98_CLIENT_SECRET`
- `STATE_SIGNING_SECRET`

## CC98 应用配置

前往 `https://openid.cc98.org/App/Create` 创建应用：

- 回调地址填 `https://你的域名/oauth/cc98/callback`
- 授权类型选择授权码验证
- 授权领域选择用户标识

## Telegram 配置

1. 用 `@BotFather` 创建 bot，拿到 token。
2. 把 bot 拉进目标群，授予“批准入群请求”权限。
3. 群设置里开启 join request / approve new members。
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

生产环境 secret 建议用 Wrangler 写入：

```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put CC98_CLIENT_SECRET
npx wrangler secret put STATE_SIGNING_SECRET
```

如果你不想把 `BOT_USERNAME` 放在 `wrangler.jsonc` 里，也可以改为环境变量或 secret，但源码里它是必填项。

## GitHub 后接入 Cloudflare

1. 推送仓库到 GitHub。
2. 在 Cloudflare Dashboard 里导入该仓库。
3. 设置 build/deploy 命令为 `npm install && npm run deploy`。
4. 绑定 D1 数据库和自定义域名。
5. 部署完成后再执行 Telegram `setWebhook`。

## 首次上线检查清单

上线前：

- 确认 `APP_BASE_URL` 与实际生产域名一致，例如 `https://auth.example.com`
- 确认 `CC98_REDIRECT_URI` 与 CC98 应用后台填写的回调地址完全一致
- 确认 `BOT_USERNAME` 填的是不带 `@` 的 bot 用户名
- 确认 `BOT_TOKEN`、`CC98_CLIENT_SECRET`、`STATE_SIGNING_SECRET` 已写入 Wrangler secret
- 确认 D1 已创建，并且 `wrangler.jsonc` 中的 `database_id` 已替换为真实值
- 确认 migration 已执行，`pending_verifications`、`bindings`、`audit_logs` 三张表都已创建
- 确认 Telegram 群已开启 join request，且 bot 具有批准入群请求权限
- 确认 bot 能私聊申请者；如果用户从未启动 bot，Telegram 可能无法下发私聊消息

首次部署后：

- 访问 `GET /`，确认 Worker 正常返回服务状态
- 调用 Telegram `setWebhook`，确认 webhook 地址和 `secret_token` 生效
- 在 Telegram 群里用测试账号发起一次 join request
- 确认 bot 私聊发出了验证按钮
- 确认 `/verify/start` 页面可打开，并能跳转到 CC98
- 确认 CC98 回调后用户被自动批准入群
- 检查 D1 中 `bindings` 和 `audit_logs` 是否写入了预期记录
- 再次用同一测试账号发起入群请求，确认已绑定用户能自动通过

回滚前要点：

- 如果 webhook 配置错误，先重新执行 `setWebhook`
- 如果 D1 schema 有问题，先停止继续放量测试，修正 migration 后再重新部署
- 如果批准逻辑异常，优先检查 bot 权限、群设置和 `BOT_TOKEN`

## Cloudflare Dashboard 逐项配置说明

### 1. 创建 Worker 项目

在 Cloudflare Dashboard 中进入 `Workers & Pages`：

- 如果你走 GitHub 集成，选择导入 GitHub 仓库
- 如果你先本地部署，确保仓库里的 [wrangler.jsonc](./wrangler.jsonc) 已配置完成

构建命令可用：

```bash
npm install
```

部署命令可用：

```bash
npm run deploy
```

### 2. 配置 Variables 和 Secrets

在 Worker 项目的 `Settings` 或构建配置里填写：

普通变量：

- `APP_BASE_URL`
- `BOT_USERNAME`
- `CC98_CLIENT_ID`
- `CC98_REDIRECT_URI`

Secrets：

- `BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `CC98_CLIENT_SECRET`
- `STATE_SIGNING_SECRET`

建议：

- `APP_BASE_URL` 使用最终生产域名，不要混用 `workers.dev` 和自定义域名
- `STATE_SIGNING_SECRET` 使用足够长的随机字符串

### 3. 绑定 D1 数据库

在 Dashboard 的 Worker 项目设置中绑定 D1：

- binding name 必须是 `DB`
- 绑定到你创建的 `cc98-telegram-gatekeeper` 数据库

如果你是用 `wrangler.jsonc` 管理配置，也要确保其中的 `database_id` 与 Dashboard 中的数据库一致。

### 4. 绑定生产域名

在 `Triggers` 或域名配置页面中：

- 给 Worker 绑定自定义域名，例如 `auth.example.com`
- 确认最终可访问地址包含：
  - `https://auth.example.com/`
  - `https://auth.example.com/telegram/webhook`
  - `https://auth.example.com/verify/start`
  - `https://auth.example.com/oauth/cc98/callback`

推荐使用自定义域名，而不是长期依赖 `*.workers.dev`。

### 5. 配置 Telegram Webhook

部署完成并确认域名生效后，再设置 webhook：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://<你的域名>/telegram/webhook&secret_token=<你的secret>"
```

设置完成后建议再调用一次 `getWebhookInfo` 检查：

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

需要重点确认：

- `url` 是否是生产域名下的 `/telegram/webhook`
- 最近错误数是否为 0
- 没有持续的 403 或 500

### 6. 观察运行状态

上线后优先看两类信号：

- Worker 日志里是否有 webhook 403、CC98 callback 500、Telegram API 调用失败
- D1 中是否持续写入 `join_requested`、`telegram_confirmed`、`join_approved` 等审计记录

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
