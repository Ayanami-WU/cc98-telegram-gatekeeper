export interface Env {
  DB: D1Database;
  APP_BASE_URL: string;
  BOT_TOKEN: string;
  BOT_USERNAME: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  CC98_CLIENT_ID: string;
  CC98_CLIENT_SECRET: string;
  CC98_REDIRECT_URI: string;
  STATE_SIGNING_SECRET: string;
}

export interface PendingVerification {
  state: string;
  chatId: number;
  telegramUserId: number;
  userChatId: number | null;
  status: string;
  requestedAt: string;
  expiresAt: string;
  telegramConfirmedAt: string | null;
  cc98UserId: string | null;
  cc98UserName: string | null;
  approvedAt: string | null;
}

export interface Cc98Profile {
  userId: string;
  userName: string;
}
