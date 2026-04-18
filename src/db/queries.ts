import type { BindingRecord, Env, PendingVerification } from "../types";

interface RawPendingVerification {
  state: string;
  group_key: string | null;
  chat_id: number;
  telegram_user_id: number;
  user_chat_id: number | null;
  status: PendingVerification["status"];
  requested_at: string;
  expires_at: string;
  telegram_confirmed_at: string | null;
  cc98_user_id: string | null;
  cc98_user_name: string | null;
  approved_at: string | null;
}

export async function getBindingByTelegramUserId(
  env: Env,
  telegramUserId: number,
): Promise<BindingRecord | null> {
  const result = await env.DB.prepare(
    `SELECT telegram_user_id, cc98_user_id, cc98_user_name, verified_at, last_state
     FROM bindings
     WHERE telegram_user_id = ?1`,
  )
    .bind(telegramUserId)
    .first<{
      telegram_user_id: number;
      cc98_user_id: string;
      cc98_user_name: string;
      verified_at: string;
      last_state: string;
    }>();

  if (!result) {
    return null;
  }

  return {
    telegramUserId: result.telegram_user_id,
    cc98UserId: result.cc98_user_id,
    cc98UserName: result.cc98_user_name,
    verifiedAt: result.verified_at,
    lastState: result.last_state,
  };
}

export async function upsertPendingVerification(
  env: Env,
  pending: {
    state: string;
    groupKey: string;
    chatId: number;
    telegramUserId: number;
    userChatId: number | null;
    requestedAt: string;
    expiresAt: string;
  },
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO pending_verifications (
        state, group_key, chat_id, telegram_user_id, user_chat_id, status, requested_at, expires_at
      ) VALUES (?1, ?2, ?3, ?4, ?5, 'pending', ?6, ?7)
      ON CONFLICT(state) DO UPDATE SET
        group_key = excluded.group_key,
        chat_id = excluded.chat_id,
        telegram_user_id = excluded.telegram_user_id,
        user_chat_id = excluded.user_chat_id,
        status = 'pending',
        requested_at = excluded.requested_at,
        expires_at = excluded.expires_at,
        telegram_confirmed_at = NULL,
        cc98_user_id = NULL,
        cc98_user_name = NULL,
        approved_at = NULL`,
  )
    .bind(
      pending.state,
      pending.groupKey,
      pending.chatId,
      pending.telegramUserId,
      pending.userChatId,
      pending.requestedAt,
      pending.expiresAt,
    )
    .run();
}

export async function getPendingByState(
  env: Env,
  state: string,
): Promise<PendingVerification | null> {
  const row = await env.DB.prepare(
    `SELECT state, group_key, chat_id, telegram_user_id, user_chat_id, status, requested_at, expires_at,
            telegram_confirmed_at, cc98_user_id, cc98_user_name, approved_at
     FROM pending_verifications
     WHERE state = ?1`,
  )
    .bind(state)
    .first<RawPendingVerification>();

  return row ? mapPending(row) : null;
}

export async function markTelegramConfirmed(env: Env, state: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE pending_verifications
     SET telegram_confirmed_at = CURRENT_TIMESTAMP,
         status = 'telegram_confirmed'
     WHERE state = ?1`,
  )
    .bind(state)
    .run();
}

export async function markVerificationExpired(env: Env, state: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE pending_verifications
     SET status = 'expired'
     WHERE state = ?1
       AND status != 'approved'`,
  )
    .bind(state)
    .run();
}

export async function completeVerification(
  env: Env,
  args: {
    state: string;
    telegramUserId: number;
    cc98UserId: string;
    cc98UserName: string;
  },
): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO bindings (telegram_user_id, cc98_user_id, cc98_user_name, verified_at, last_state)
       VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP, ?4)
       ON CONFLICT(telegram_user_id) DO UPDATE SET
         cc98_user_id = excluded.cc98_user_id,
         cc98_user_name = excluded.cc98_user_name,
         verified_at = CURRENT_TIMESTAMP,
         last_state = excluded.last_state`,
    ).bind(args.telegramUserId, args.cc98UserId, args.cc98UserName, args.state),
    env.DB.prepare(
      `UPDATE pending_verifications
       SET status = 'verified',
           cc98_user_id = ?2,
           cc98_user_name = ?3
       WHERE state = ?1`,
    ).bind(args.state, args.cc98UserId, args.cc98UserName),
  ]);
}

export async function markJoinApproved(env: Env, state: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE pending_verifications
     SET status = 'approved',
         approved_at = CURRENT_TIMESTAMP
     WHERE state = ?1`,
  )
    .bind(state)
    .run();
}

export async function insertAuditLog(
  env: Env,
  eventType: string,
  state: string | null,
  payload: Record<string, unknown>,
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO audit_logs (event_type, state, payload, created_at)
     VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)`,
  )
    .bind(eventType, state, JSON.stringify(payload))
    .run();
}

function mapPending(row: RawPendingVerification): PendingVerification {
  return {
    state: row.state,
    groupKey: row.group_key,
    chatId: row.chat_id,
    telegramUserId: row.telegram_user_id,
    userChatId: row.user_chat_id,
    status: row.status,
    requestedAt: row.requested_at,
    expiresAt: row.expires_at,
    telegramConfirmedAt: row.telegram_confirmed_at,
    cc98UserId: row.cc98_user_id,
    cc98UserName: row.cc98_user_name,
    approvedAt: row.approved_at,
  };
}
