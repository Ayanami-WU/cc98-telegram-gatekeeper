# CC98 nmBot Claim Bridge

一个运行在 Cloudflare Workers 上的 nmBot 配套服务，用于承接 nmBot 私聊按钮跳转，并把用户的 CC98 登录结果整理成管理员可认领、可追踪的记录。

当前分支是 `feat/nmbot-intergration`，和 `main` 的设计目标不同：

- `main` 仍然是自建 Telegram bot 的 join request gatekeeper。
- 本分支完全信任 nmBot 处理 Telegram 身份证明和入群前验证。
- 本分支不再消费 Telegram webhook，也不会调用 Telegram `approveChatJoinRequest`。

## 流程概览

1. 用户在 nmBot 私聊中点击“绑定 CC98”按钮。
2. nmBot 跳转到 `/verify/start?group=<groupKey>&username={userUserName}`。
3. Worker 创建一条 `cc98_claims` 记录，并引导用户完成 CC98 登录。
4. CC98 回调成功后，记录进入 `awaiting_match`，等待管理员认领。
5. 管理员打开 `/ops/claims`，根据 nmBot 验证历史录入可信的 `telegram_user_id` 和可选 `nmbot_reference`。
6. 认领成功后，系统写入长期 `bindings`，并继续追踪群控动作状态。

## 技术栈

- Cloudflare Workers
- Hono
- Cloudflare D1

## 数据模型

新增主表 `cc98_claims`：

- `id`: 当前认领请求 ID
- `group_key`: 来自 nmBot 按钮配置的群组标识
- `telegram_username_hint`: nmBot 传入的用户名提示，不是可信身份
- `telegram_user_id`: 管理员认领后录入的可信 Telegram 用户 ID
- `nmbot_reference`: 可选的 nmBot 验证记录号
- `cc98_user_id`, `cc98_user_name`: CC98 回调成功后写入
- `status`: `submitted | verified | awaiting_match | matched | enforcement_pending | enforcement_done | expired | rejected`
- `enforcement_status`: `pending_limit | pending_release | pending_remove | done`

沿用旧表：

- `bindings`: 长期绑定真相源，`last_claim_id` 指向最近一次认领记录
- `audit_logs`: 审计轨迹，`claim_id` 关联具体认领记录

旧的 `pending_verifications` 仍然保留在数据库里，作为 `main` 分支遗留结构，不再被本分支运行时使用。

## 本地准备

1. 安装依赖

```bash
npm install
```

2. 创建 D1 数据库，并把 `database_id` 写入 [wrangler.jsonc](/Users/master/PycharmProjects/cc98-auth-request-handler-telegram/wrangler.jsonc)

```bash
npx wrangler d1 create cc98-telegram-gatekeeper
```

3. 应用 migration

```bash
npm run db:migrate:local
```

4. 复制 secret 示例

```bash
cp .dev.vars.example .dev.vars
```

5. 编辑 [wrangler.jsonc](/Users/master/PycharmProjects/cc98-auth-request-handler-telegram/wrangler.jsonc) 中的非敏感变量：

- `APP_BASE_URL`
- `CC98_CLIENT_ID`
- `CC98_REDIRECT_URI`
- `GROUPS_CONFIG_JSON`

6. 编辑 `.dev.vars` 中的敏感信息：

- `CC98_CLIENT_SECRET`
- `OPS_ACCESS_TOKEN`
- `STATE_SIGNING_SECRET`

## `GROUPS_CONFIG_JSON` 格式

推荐用数组，示例：

```json
[
  {
    "key": "cc98-main",
    "name": "CC98 主群",
    "description": "完成 CC98 绑定后，管理员会在 nmBot 验证历史中认领这条记录。",
    "claimTtlMinutes": 30,
    "opsNotes": "nmBot 私聊按钮请跳转到 /verify/start?group=cc98-main&username={userUserName}"
  }
]
```

字段说明：

- `key`: nmBot 按钮里使用的群组标识
- `name`: 页面和运维后台展示名
- `description`: 用户侧入口说明
- `claimTtlMinutes`: 入口有效期，默认建议 30 分钟
- `opsNotes`: 运维后台给管理员看的提示

## CC98 应用配置

前往 `https://openid.cc98.org/App/Create` 创建应用：

- 回调地址填写 `https://你的域名/oauth/cc98/callback`
- 授权类型选择授权码验证
- 授权领域选择用户标识

## nmBot 配置

本分支默认 nmBot 已经负责群侧验证和入群策略，本项目只需要配置私聊按钮跳转。

建议 nmBot 私聊按钮使用：

```text
https://<你的域名>/verify/start?group=cc98-main&username={userUserName}
```

说明：

- `group` 必须命中 `GROUPS_CONFIG_JSON` 里的 `key`
- `username` 只作为管理员认领时的弱提示
- 本项目不会把 `username` 当作可信 Telegram 身份

## 运维入口

受 `OPS_ACCESS_TOKEN` 保护：

- 浏览器打开：`/ops/claims?token=<OPS_ACCESS_TOKEN>`
- API 调用：`Authorization: Bearer <OPS_ACCESS_TOKEN>`

可执行的操作：

- 查看最近的认领记录和审计日志
- 录入可信 `telegram_user_id`
- 补充 `nmbot_reference`
- 更新群控动作状态：`pending_limit`、`pending_release`、`pending_remove`、`done`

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
npx wrangler secret put CC98_CLIENT_SECRET
npx wrangler secret put OPS_ACCESS_TOKEN
npx wrangler secret put STATE_SIGNING_SECRET
```

## 首次上线检查清单

- 确认 `APP_BASE_URL` 与实际域名一致
- 确认 `CC98_REDIRECT_URI` 与 CC98 应用后台一致
- 确认 `GROUPS_CONFIG_JSON` 中的 `group` 与 nmBot 按钮 URL 一一对应
- 确认 `OPS_ACCESS_TOKEN` 已写入 secret
- 确认 migration 已执行，`cc98_claims` 已创建，`bindings.last_claim_id` 与 `audit_logs.claim_id` 已生效
- 在 nmBot 私聊中点击一次按钮，确认 `/verify/start` 页面能展示正确群名和用户名提示
- 用测试 CC98 账号完成登录，确认 `/ops/claims` 中生成 `awaiting_match` 记录
- 在运维后台录入真实 `telegram_user_id`，确认 `bindings` 被写入
- 再更新一次群控状态，确认审计日志写入成功

## 与旧分支的差异

- `/telegram/webhook` 在本分支固定返回 `410 legacy flow disabled`
- 删除了运行时对 `BOT_TOKEN`、`BOT_USERNAME`、`TELEGRAM_WEBHOOK_SECRET` 的依赖
- 不再公开 `/verify/status/:state`
- 不再自动批准 Telegram 入群请求

## 当前限制

- 还没有对接 nmBot 的公开回调或 API，管理员认领仍然依赖查看 nmBot 验证历史
- 群控动作目前是“状态记录 + 操作建议”，未直接调用外部群管系统
- `telegram_username_hint` 只能作为提示，不能代替可信身份
