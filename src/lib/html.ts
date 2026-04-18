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
      --bg-1: #f7f0e3;
      --bg-2: #dce9f5;
      --card: rgba(255, 251, 244, 0.94);
      --text: #162128;
      --muted: #55606a;
      --accent: #0f766e;
      --accent-2: #1d4ed8;
      --border: rgba(22, 33, 40, 0.12);
      --shadow: 0 24px 72px rgba(22, 33, 40, 0.12);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Serif SC", "Source Han Serif SC", Georgia, serif;
      color: var(--text);
      background:
        radial-gradient(circle at top left, rgba(15, 118, 110, 0.16), transparent 32%),
        radial-gradient(circle at right, rgba(29, 78, 216, 0.14), transparent 34%),
        linear-gradient(135deg, var(--bg-1), var(--bg-2));
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    main {
      width: min(760px, 100%);
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 30px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(10px);
    }
    h1 {
      margin: 0 0 12px;
      font-size: clamp(30px, 5vw, 44px);
      line-height: 1.1;
    }
    p, li, strong, span {
      color: var(--muted);
      line-height: 1.7;
      font-size: 15px;
    }
    ul {
      margin: 18px 0;
      padding-left: 20px;
    }
    .meta-grid {
      display: grid;
      gap: 14px;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      margin-top: 20px;
    }
    .meta-grid strong {
      display: block;
      margin-bottom: 4px;
      color: var(--text);
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 24px;
    }
    .button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 180px;
      padding: 12px 18px;
      border-radius: 999px;
      text-decoration: none;
      font-weight: 700;
      border: 1px solid transparent;
    }
    .button-primary { background: var(--accent); color: white; }
    .button-secondary { background: transparent; color: var(--accent-2); border-color: rgba(29, 78, 216, 0.25); }
    .hint {
      margin-top: 18px;
      padding: 16px 18px;
      border-radius: 18px;
      background: rgba(255, 255, 255, 0.58);
      border: 1px solid var(--border);
    }
    code {
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(22, 33, 40, 0.06);
      font-family: ui-monospace, SFMono-Regular, monospace;
    }
    @media (max-width: 720px) {
      body { padding: 14px; }
      main { padding: 22px; }
      .button { width: 100%; }
    }
  </style>
</head>
<body>
  <main>${body}</main>
</body>
</html>`;
}

export function renderVerifyPage(args: {
  directUrl: string;
  vpnUrl: string;
  state: string;
  groupName: string;
  groupDescription: string | null;
}): string {
  return layout(
    "CC98 验证",
    `
      <h1>继续完成 CC98 验证</h1>
      <p>你的 Telegram 身份已经确认。接下来请登录 CC98，验证完成后系统会自动审核你的入群申请。</p>
      <div class="meta-grid">
        <div><strong>目标群组</strong><span>${escapeHtml(args.groupName)}</span></div>
        <div><strong>验证状态码</strong><span><code>${escapeHtml(args.state)}</code></span></div>
      </div>
      <ul>
        <li>校内网络用户优先使用直连入口。</li>
        <li>校外用户请先登录 WebVPN，再使用 WebVPN 入口。</li>
        <li>如页面失效，请回到 Telegram 私聊重新点击验证按钮。</li>
      </ul>
      <div class="actions">
        <a class="button button-primary" href="${escapeHtml(args.directUrl)}">直连 CC98</a>
        <a class="button button-secondary" href="${escapeHtml(args.vpnUrl)}">通过 WebVPN</a>
      </div>
      <div class="hint">
        <strong>说明</strong>
        <p>${escapeHtml(args.groupDescription ?? "验证完成后，系统会自动批准这次 join request，无需额外找管理员手动放行。")}</p>
      </div>
    `,
  );
}

export function renderMessagePage(
  title: string,
  message: string,
  hint = "可以返回 Telegram 私聊继续操作，或联系管理员协助处理。",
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
