import type {
  AuditLogEntry,
  BindingRecord,
  Cc98Claim,
  ClaimStatus,
  EnforcementStatus,
  Env,
} from "../types";

interface RawClaim {
  id: string;
  group_key: string;
  telegram_username_hint: string | null;
  telegram_user_id: number | null;
  nmbot_reference: string | null;
  cc98_user_id: string | null;
  cc98_user_name: string | null;
  status: ClaimStatus;
  enforcement_status: EnforcementStatus;
  submitted_at: string;
  verified_at: string | null;
  matched_at: string | null;
  closed_at: string | null;
  expires_at: string;
}

interface RawAuditLogEntry {
  id: number;
  event_type: string;
  claim_id: string | null;
  payload: string;
  created_at: string;
}

export async function createClaim(
  env: Env,
  claim: {
    id: string;
    groupKey: string;
    telegramUsernameHint: string | null;
    submittedAt: string;
    expiresAt: string;
  },
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO cc98_claims (
        id,
        group_key,
        telegram_username_hint,
        status,
        enforcement_status,
        submitted_at,
        expires_at
      ) VALUES (?1, ?2, ?3, 'submitted', 'pending_limit', ?4, ?5)`,
  )
    .bind(
      claim.id,
      claim.groupKey,
      claim.telegramUsernameHint,
      claim.submittedAt,
      claim.expiresAt,
    )
    .run();
}

export async function getClaimById(env: Env, claimId: string): Promise<Cc98Claim | null> {
  const row = await env.DB.prepare(
    `SELECT id, group_key, telegram_username_hint, telegram_user_id, nmbot_reference,
            cc98_user_id, cc98_user_name, status, enforcement_status,
            submitted_at, verified_at, matched_at, closed_at, expires_at
     FROM cc98_claims
     WHERE id = ?1`,
  )
    .bind(claimId)
    .first<RawClaim>();

  return row ? mapClaim(row) : null;
}

export async function listClaims(env: Env, limit = 80): Promise<Cc98Claim[]> {
  const result = await env.DB.prepare(
    `SELECT id, group_key, telegram_username_hint, telegram_user_id, nmbot_reference,
            cc98_user_id, cc98_user_name, status, enforcement_status,
            submitted_at, verified_at, matched_at, closed_at, expires_at
     FROM cc98_claims
     ORDER BY submitted_at DESC
     LIMIT ?1`,
  )
    .bind(limit)
    .all<RawClaim>();

  return (result.results ?? []).map(mapClaim);
}

export async function listAuditLogs(env: Env, limit = 120): Promise<AuditLogEntry[]> {
  const result = await env.DB.prepare(
    `SELECT id, event_type, claim_id, payload, created_at
     FROM audit_logs
     ORDER BY created_at DESC, id DESC
     LIMIT ?1`,
  )
    .bind(limit)
    .all<RawAuditLogEntry>();

  return (result.results ?? []).map(mapAuditLogEntry);
}

export async function getBindingByTelegramUserId(
  env: Env,
  telegramUserId: number,
): Promise<BindingRecord | null> {
  const result = await env.DB.prepare(
    `SELECT telegram_user_id, cc98_user_id, cc98_user_name, verified_at, last_claim_id
     FROM bindings
     WHERE telegram_user_id = ?1`,
  )
    .bind(telegramUserId)
    .first<{
      telegram_user_id: number;
      cc98_user_id: string;
      cc98_user_name: string;
      verified_at: string;
      last_claim_id: string;
    }>();

  if (!result) {
    return null;
  }

  return {
    telegramUserId: result.telegram_user_id,
    cc98UserId: result.cc98_user_id,
    cc98UserName: result.cc98_user_name,
    verifiedAt: result.verified_at,
    lastClaimId: result.last_claim_id,
  };
}

export async function markClaimExpired(env: Env, claimId: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE cc98_claims
     SET status = 'expired',
         enforcement_status = 'pending_remove',
         closed_at = COALESCE(closed_at, CURRENT_TIMESTAMP)
     WHERE id = ?1`,
  )
    .bind(claimId)
    .run();
}

export async function markClaimVerified(
  env: Env,
  args: {
    claimId: string;
    cc98UserId: string;
    cc98UserName: string;
  },
): Promise<void> {
  await env.DB.prepare(
    `UPDATE cc98_claims
     SET status = 'awaiting_match',
         cc98_user_id = ?2,
         cc98_user_name = ?3,
         verified_at = CURRENT_TIMESTAMP,
         closed_at = NULL
     WHERE id = ?1`,
  )
    .bind(args.claimId, args.cc98UserId, args.cc98UserName)
    .run();
}

export async function matchClaim(
  env: Env,
  args: {
    claimId: string;
    telegramUserId: number;
    nmbotReference: string | null;
    cc98UserId: string;
    cc98UserName: string;
  },
): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO bindings (telegram_user_id, cc98_user_id, cc98_user_name, verified_at, last_claim_id)
       VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP, ?4)
       ON CONFLICT(telegram_user_id) DO UPDATE SET
         cc98_user_id = excluded.cc98_user_id,
         cc98_user_name = excluded.cc98_user_name,
         verified_at = CURRENT_TIMESTAMP,
         last_claim_id = excluded.last_claim_id`,
    ).bind(args.telegramUserId, args.cc98UserId, args.cc98UserName, args.claimId),
    env.DB.prepare(
      `UPDATE cc98_claims
       SET telegram_user_id = ?2,
           nmbot_reference = ?3,
           status = 'matched',
           matched_at = CURRENT_TIMESTAMP,
           enforcement_status = 'pending_release',
           closed_at = NULL
       WHERE id = ?1`,
    ).bind(args.claimId, args.telegramUserId, args.nmbotReference),
  ]);
}

export async function updateEnforcementStatus(
  env: Env,
  args: {
    claimId: string;
    action: EnforcementStatus;
    nextStatus: ClaimStatus;
  },
): Promise<void> {
  await env.DB.prepare(
    `UPDATE cc98_claims
     SET status = ?2,
         enforcement_status = ?3,
         closed_at = CASE WHEN ?3 = 'done' THEN CURRENT_TIMESTAMP ELSE NULL END
     WHERE id = ?1`,
  )
    .bind(args.claimId, args.nextStatus, args.action)
    .run();
}

export async function insertAuditLog(
  env: Env,
  eventType: string,
  claimId: string | null,
  payload: Record<string, unknown>,
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO audit_logs (event_type, claim_id, payload, created_at)
     VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)`,
  )
    .bind(eventType, claimId, JSON.stringify(payload))
    .run();
}

function mapClaim(row: RawClaim): Cc98Claim {
  return {
    id: row.id,
    groupKey: row.group_key,
    telegramUsernameHint: row.telegram_username_hint,
    telegramUserId: row.telegram_user_id,
    nmbotReference: row.nmbot_reference,
    cc98UserId: row.cc98_user_id,
    cc98UserName: row.cc98_user_name,
    status: row.status,
    enforcementStatus: row.enforcement_status,
    submittedAt: row.submitted_at,
    verifiedAt: row.verified_at,
    matchedAt: row.matched_at,
    closedAt: row.closed_at,
    expiresAt: row.expires_at,
  };
}

function mapAuditLogEntry(row: RawAuditLogEntry): AuditLogEntry {
  return {
    id: row.id,
    eventType: row.event_type,
    claimId: row.claim_id,
    payload: row.payload,
    createdAt: row.created_at,
  };
}
