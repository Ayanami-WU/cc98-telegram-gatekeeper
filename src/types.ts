export interface Env {
  DB: D1Database;
  APP_BASE_URL: string;
  CC98_CLIENT_ID: string;
  CC98_CLIENT_SECRET: string;
  CC98_REDIRECT_URI: string;
  GROUPS_CONFIG_JSON: string;
  OPS_ACCESS_TOKEN: string;
  STATE_SIGNING_SECRET: string;
}

export interface Cc98Profile {
  userId: string;
  userName: string;
}

export type ClaimStatus =
  | "submitted"
  | "verified"
  | "awaiting_match"
  | "matched"
  | "enforcement_pending"
  | "enforcement_done"
  | "expired"
  | "rejected";

export type EnforcementStatus =
  | "pending_limit"
  | "pending_release"
  | "pending_remove"
  | "done";

export type GroupControlAction = EnforcementStatus;

export interface GroupConfig {
  key: string;
  name: string;
  description: string | null;
  claimTtlMinutes: number;
  opsNotes: string | null;
}

export interface Cc98Claim {
  id: string;
  groupKey: string;
  telegramUsernameHint: string | null;
  telegramUserId: number | null;
  nmbotReference: string | null;
  cc98UserId: string | null;
  cc98UserName: string | null;
  status: ClaimStatus;
  enforcementStatus: EnforcementStatus;
  submittedAt: string;
  verifiedAt: string | null;
  matchedAt: string | null;
  closedAt: string | null;
  expiresAt: string;
}

export interface BindingRecord {
  telegramUserId: number;
  cc98UserId: string;
  cc98UserName: string;
  verifiedAt: string;
  lastClaimId: string;
}

export interface AuditLogEntry {
  id: number;
  eventType: string;
  claimId: string | null;
  payload: string;
  createdAt: string;
}
