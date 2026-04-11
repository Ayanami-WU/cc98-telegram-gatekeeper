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
      --bg: #f4f1e8;
      --card: rgba(255, 251, 243, 0.95);
      --text: #1e1f1f;
      --muted: #575a5c;
      --accent: #006a52;
      --accent-2: #0b4f94;
      --border: rgba(30, 31, 31, 0.12);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Noto Serif SC", "Source Han Serif SC", Georgia, serif;
      color: var(--text);
      background:
        radial-gradient(circle at top, rgba(11, 79, 148, 0.12), transparent 32%),
        linear-gradient(160deg, #f7f2e7, #efe8d8 48%, #e6ecf1);
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
    }
    main {
      width: min(720px, 100%);
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 28px;
      box-shadow: 0 20px 60px rgba(30, 31, 31, 0.08);
      backdrop-filter: blur(10px);
    }
    h1 {
      margin: 0 0 12px;
      font-size: clamp(28px, 5vw, 40px);
      line-height: 1.1;
    }
    p, li {
      color: var(--muted);
      line-height: 1.7;
      font-size: 16px;
    }
    ul {
      margin: 18px 0;
      padding-left: 20px;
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
    .button-secondary { background: transparent; color: var(--accent-2); border-color: rgba(11, 79, 148, 0.25); }
    .hint {
      margin-top: 18px;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(11, 79, 148, 0.06);
      border: 1px solid rgba(11, 79, 148, 0.12);
    }
    code {
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(30, 31, 31, 0.06);
      font-family: ui-monospace, SFMono-Regular, monospace;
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
}): string {
  return layout(
    "CC98 验证",
    `
      <h1>继续 CC98 验证</h1>
      <p>你的 Telegram 身份已经确认。接下来请登录 CC98，验证完成后系统会自动审核你的入群申请。</p>
      <ul>
        <li>校内网络用户优先使用直连入口。</li>
        <li>校外用户请先登录 WebVPN，再使用 WebVPN 入口。</li>
        <li>如页面失效，请回到 Telegram 私聊重新点击验证按钮。</li>
      </ul>
      <div class="actions">
        <a class="button button-primary" href="${escapeHtml(args.directUrl)}">直连 CC98</a>
        <a class="button button-secondary" href="${escapeHtml(args.vpnUrl)}">通过 WebVPN</a>
      </div>
      <div class="hint">当前验证状态码：<code>${escapeHtml(args.state)}</code></div>
    `,
  );
}

export function renderMessagePage(title: string, message: string): string {
  return layout(
    title,
    `
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <div class="hint">可以返回 Telegram 查看 bot 的后续提示。</div>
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
