export interface Env {
  DB: D1Database;
  APP_BASE_URL: string;
  BOT_TOKEN: string;
  BOT_USERNAME: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  CC98_CLIENT_ID: string;
  CC98_CLIENT_SECRET: string;
  CC98_REDIRECT_URI: string;
  GROUPS_CONFIG_JSON: string;
  STATE_SIGNING_SECRET: string;
}

export type PendingStatus =
  | "pending"
  | "telegram_confirmed"
  | "verified"
  | "approved"
  | "expired";

export interface GroupConfig {
  key: string;
  chatId: number;
  name: string;
  description: string | null;
  verificationTtlMinutes: number;
}

export interface PendingVerification {
  state: string;
  groupKey: string | null;
  chatId: number;
  telegramUserId: number;
  userChatId: number | null;
  status: PendingStatus;
  requestedAt: string;
  expiresAt: string;
  telegramConfirmedAt: string | null;
  cc98UserId: string | null;
  cc98UserName: string | null;
  approvedAt: string | null;
}

export interface BindingRecord {
  telegramUserId: number;
  cc98UserId: string;
  cc98UserName: string;
  verifiedAt: string;
  lastState: string;
}

export interface Cc98Profile {
  userId: string;
  userName: string;
}
