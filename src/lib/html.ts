import type { AuditLogEntry, Cc98Claim, GroupConfig } from "../types";
import type { GroupControlPlan } from "../services/group-control";

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      color-scheme: light;
      --bg-1: #f6efe4;
      --bg-2: #dce9f3;
      --card: rgba(255, 250, 243, 0.96);
      --text: #182126;
      --muted: #5c6470;
      --accent: #0f766e;
      --accent-2: #1d4ed8;
      --danger: #b42318;
      --border: rgba(24, 33, 38, 0.12);
      --shadow: 0 24px 72px rgba(24, 33, 38, 0.12);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Noto Serif SC", "Source Han Serif SC", Georgia, serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(15, 118, 110, 0.16), transparent 32%),
        radial-gradient(circle at right, rgba(29, 78, 216, 0.14), transparent 34%),
        linear-gradient(135deg, var(--bg-1), var(--bg-2));
      padding: 24px;
    }
    main {
      width: min(1080px, 100%);
      margin: 0 auto;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 28px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(10px);
    }
    h1, h2, h3 {
      margin: 0 0 12px;
      line-height: 1.15;
    }
    h1 { font-size: clamp(30px, 5vw, 46px); }
    h2 { font-size: clamp(22px, 4vw, 28px); margin-top: 28px; }
    h3 { font-size: 18px; }
    p, li, label, summary, td, th, input, select, button {
      font-size: 15px;
      line-height: 1.6;
    }
    p, li, label, td, th, summary {
      color: var(--muted);
    }
    ul {
      margin: 18px 0;
      padding-left: 20px;
    }
    code, pre {
      font-family: ui-monospace, SFMono-Regular, monospace;
    }
    code {
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(24, 33, 38, 0.06);
    }
    a {
      color: var(--accent-2);
      text-decoration: none;
    }
    .actions, .card-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 22px;
    }
    .button, button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 160px;
      padding: 12px 18px;
      border-radius: 999px;
      border: 1px solid transparent;
      background: var(--accent);
      color: white;
      font-weight: 700;
      cursor: pointer;
    }
    .button-secondary {
      background: transparent;
      color: var(--accent-2);
      border-color: rgba(29, 78, 216, 0.25);
    }
    .button-danger {
      background: rgba(180, 35, 24, 0.12);
      color: var(--danger);
      border-color: rgba(180, 35, 24, 0.22);
    }
    .hint, .panel, .claim-card, .audit-card {
      border-radius: 18px;
      border: 1px solid var(--border);
      background: rgba(255, 255, 255, 0.56);
    }
    .hint, .panel {
      padding: 16px 18px;
      margin-top: 20px;
    }
    .panel-grid, .meta-grid {
      display: grid;
      gap: 14px;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      margin-top: 20px;
    }
    .meta-grid strong, .panel-grid strong {
      display: block;
      color: var(--text);
      margin-bottom: 4px;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .claims {
      display: grid;
      gap: 18px;
      margin-top: 20px;
    }
    .claim-card, .audit-card {
      padding: 18px;
    }
    .claim-header {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 16px;
      align-items: baseline;
      justify-content: space-between;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(15, 118, 110, 0.12);
      color: var(--accent);
      font-size: 13px;
      font-weight: 700;
    }
    .badge-muted {
      background: rgba(29, 78, 216, 0.1);
      color: var(--accent-2);
    }
    form {
      display: grid;
      gap: 12px;
      margin-top: 16px;
    }
    .form-grid {
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    }
    input, select {
      width: 100%;
      border-radius: 12px;
      border: 1px solid rgba(24, 33, 38, 0.14);
      background: rgba(255, 255, 255, 0.85);
      color: var(--text);
      padding: 11px 12px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      text-align: left;
      vertical-align: top;
      border-top: 1px solid rgba(24, 33, 38, 0.08);
      padding: 10px 8px;
    }
    th {
      color: var(--text);
      font-weight: 700;
    }
    pre {
      margin: 10px 0 0;
      padding: 12px;
      border-radius: 12px;
      background: rgba(24, 33, 38, 0.06);
      overflow: auto;
      color: var(--text);
      font-size: 13px;
    }
    .empty {
      padding: 20px;
      border-radius: 18px;
      border: 1px dashed rgba(24, 33, 38, 0.18);
      color: var(--muted);
      text-align: center;
    }
    @media (max-width: 720px) {
      body { padding: 14px; }
      main { padding: 20px; }
      .button, button { width: 100%; }
    }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`;
}

export function renderVerifyPage(args: {
  claimId: string;
  directUrl: string;
  vpnUrl: string;
  group: GroupConfig;
  usernameHint: string | null;
}): string {
  const normalizedUsername = formatUsernameHint(args.usernameHint);
  const usernameHint = args.usernameHint
    ? `<div><strong>nmBot 传入用户名提示</strong><span>@${escapeHtml(normalizedUsername)}</span></div>`
    : `<div><strong>nmBot 传入用户名提示</strong><span>未提供，管理员会依据 nmBot 验证历史手动认领。</span></div>`;

  return layout(
    "CC98 绑定",
    `
      <h1>继续完成 CC98 绑定</h1>
      <p>你已经从 nmBot 的私聊入口进入本页面。接下来请完成 CC98 登录，管理员会结合 nmBot 的验证历史认领这条记录，并决定后续群控动作。</p>
      <div class="meta-grid">
        <div><strong>目标群组</strong><span>${escapeHtml(args.group.name)}</span></div>
        ${usernameHint}
        <div><strong>当前认领号</strong><span><code>${escapeHtml(args.claimId)}</code></span></div>
      </div>
      <ul>
        <li>nmBot 传来的用户名只作为弱提示，不会被系统当作可信 Telegram 身份。</li>
        <li>完成 CC98 登录后，请等待管理员在后台认领并处理群内限制。</li>
        <li>如果入口过期，请回到 nmBot 私聊重新点击按钮生成新的一次绑定请求。</li>
      </ul>
      <div class="actions">
        <a class="button" href="${escapeHtml(args.directUrl)}">直连 CC98</a>
        <a class="button button-secondary" href="${escapeHtml(args.vpnUrl)}">通过 WebVPN</a>
      </div>
      <div class="hint">
        <strong>提示</strong>
        <p>${escapeHtml(args.group.description ?? "本页面只负责 CC98 绑定，不会自动读取 Telegram 用户身份。")}</p>
      </div>
    `,
  );
}

export function renderMessagePage(
  title: string,
  message: string,
  hint = "可以返回 nmBot 私聊或联系管理员继续处理。",
): string {
  return layout(
    title,
    `
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <div class="hint">${escapeHtml(hint)}</div>
    `,
  );
}

export function renderOpsClaimsPage(args: {
  claims: Cc98Claim[];
  auditLogs: AuditLogEntry[];
  groups: GroupConfig[];
  plans: Map<string, GroupControlPlan>;
  token: string | null;
}): string {
  const groupMap = new Map(args.groups.map((group) => [group.key, group]));
  const tokenField = args.token
    ? `<input type="hidden" name="token" value="${escapeHtml(args.token)}" />`
    : "";

  const claimsMarkup = args.claims.length
    ? args.claims.map((claim) => renderClaimCard(claim, groupMap.get(claim.groupKey) ?? null, args.plans.get(claim.id) ?? null, tokenField)).join("")
    : `<div class="empty">当前没有可展示的认领记录。</div>`;

  const auditMarkup = args.auditLogs.length
    ? args.auditLogs.map((entry) => renderAuditCard(entry)).join("")
    : `<div class="empty">当前没有审计日志。</div>`;

  return layout(
    "运维面板",
    `
      <h1>CC98 认领运维面板</h1>
      <p>这里展示 nmBot 入口发起的 CC98 绑定记录。管理员需要依据 nmBot 验证历史，为每条记录录入可信的 Telegram 用户标识，并推进群控状态。</p>
      <div class="panel-grid">
        <div class="panel">
          <strong>当前群数量</strong>
          <p>${args.groups.length} 个群组配置已加载。</p>
        </div>
        <div class="panel">
          <strong>认领记录</strong>
          <p>最近 ${args.claims.length} 条记录已按提交时间倒序展示。</p>
        </div>
        <div class="panel">
          <strong>审计日志</strong>
          <p>最近 ${args.auditLogs.length} 条事件可用于追踪人工匹配与群控动作。</p>
        </div>
      </div>
      <h2>认领队列</h2>
      <div class="claims">${claimsMarkup}</div>
      <h2>审计日志</h2>
      <div class="claims">${auditMarkup}</div>
    `,
  );
}

function renderClaimCard(
  claim: Cc98Claim,
  group: GroupConfig | null,
  plan: GroupControlPlan | null,
  tokenField: string,
): string {
  const groupName = group?.name ?? claim.groupKey;
  const groupNotes = group?.opsNotes
    ? `<div class="hint"><strong>群备注</strong><p>${escapeHtml(group.opsNotes)}</p></div>`
    : "";
  const currentRef = claim.nmbotReference ?? "未录入";
  const currentTelegramId = claim.telegramUserId == null ? "未认领" : String(claim.telegramUserId);
  const cc98Label = claim.cc98UserName && claim.cc98UserId
    ? `${claim.cc98UserName} (${claim.cc98UserId})`
    : "尚未完成 CC98 验证";
  const recommendedAction = plan?.recommendedAction ?? "pending_limit";

  return `
    <section class="claim-card">
      <div class="claim-header">
        <div>
          <h3>${escapeHtml(groupName)}</h3>
          <p><code>${escapeHtml(claim.id)}</code></p>
        </div>
        <div class="card-actions">
          <span class="badge">${escapeHtml(claim.status)}</span>
          <span class="badge badge-muted">${escapeHtml(claim.enforcementStatus)}</span>
        </div>
      </div>
      <div class="meta-grid">
        <div><strong>用户名提示</strong><span>${escapeHtml(claim.telegramUsernameHint ?? "未提供")}</span></div>
        <div><strong>Telegram 用户 ID</strong><span>${escapeHtml(currentTelegramId)}</span></div>
        <div><strong>nmBot 记录号</strong><span>${escapeHtml(currentRef)}</span></div>
        <div><strong>CC98</strong><span>${escapeHtml(cc98Label)}</span></div>
        <div><strong>提交时间</strong><span>${escapeHtml(claim.submittedAt)}</span></div>
        <div><strong>验证完成</strong><span>${escapeHtml(claim.verifiedAt ?? "未完成")}</span></div>
        <div><strong>认领完成</strong><span>${escapeHtml(claim.matchedAt ?? "未完成")}</span></div>
        <div><strong>过期时间</strong><span>${escapeHtml(claim.expiresAt)}</span></div>
      </div>
      <div class="hint">
        <strong>建议动作</strong>
        <p>${escapeHtml(plan?.summary ?? "请先根据 nmBot 验证历史判断下一步处理方式。")}</p>
      </div>
      ${groupNotes}
      <form method="post" action="/ops/claims/${encodeURIComponent(claim.id)}/match">
        ${tokenField}
        <div class="form-grid">
          <label>
            Telegram 用户 ID
            <input name="telegramUserId" inputmode="numeric" placeholder="例如 123456789" value="${escapeHtml(claim.telegramUserId == null ? "" : String(claim.telegramUserId))}" />
          </label>
          <label>
            nmBot 记录号
            <input name="nmbotReference" placeholder="可填写 nmBot 验证记录号" value="${escapeHtml(claim.nmbotReference ?? "")}" />
          </label>
        </div>
        <button type="submit">认领这条绑定</button>
      </form>
      <form method="post" action="/ops/claims/${encodeURIComponent(claim.id)}/enforcement">
        ${tokenField}
        <div class="form-grid">
          <label>
            群控状态
            <select name="action">
              ${renderActionOption("pending_limit", recommendedAction, "继续限制")}
              ${renderActionOption("pending_release", recommendedAction, "待解除限制")}
              ${renderActionOption("pending_remove", recommendedAction, "待清退")}
              ${renderActionOption("done", recommendedAction, "已处理完成")}
            </select>
          </label>
        </div>
        <button class="${recommendedAction === "pending_remove" ? "button-danger" : ""}" type="submit">更新群控状态</button>
      </form>
    </section>
  `;
}

function renderAuditCard(entry: AuditLogEntry): string {
  return `
    <section class="audit-card">
      <div class="claim-header">
        <div>
          <h3>${escapeHtml(entry.eventType)}</h3>
          <p>${escapeHtml(entry.createdAt)}</p>
        </div>
        <span class="badge badge-muted">${escapeHtml(entry.claimId ?? "global")}</span>
      </div>
      <pre>${escapeHtml(prettyJson(entry.payload))}</pre>
    </section>
  `;
}

function renderActionOption(
  value: string,
  selectedValue: string,
  label: string,
): string {
  const selected = value === selectedValue ? " selected" : "";
  return `<option value="${escapeHtml(value)}"${selected}>${escapeHtml(label)}</option>`;
}

function prettyJson(payload: string): string {
  try {
    return JSON.stringify(JSON.parse(payload) as unknown, null, 2);
  } catch {
    return payload;
  }
}

function formatUsernameHint(value: string | null): string {
  if (!value) {
    return "";
  }

  return value.replace(/^@+/, "");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
