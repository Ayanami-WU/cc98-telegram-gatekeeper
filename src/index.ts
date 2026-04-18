import { Hono } from "hono";
import type { Context } from "hono";

import {
  createClaim,
  getClaimById,
  insertAuditLog,
  listAuditLogs,
  listClaims,
  markClaimExpired,
  markClaimVerified,
  matchClaim,
  updateEnforcementStatus,
} from "./db/queries";
import { getGroupConfig, parseGroupsConfig } from "./lib/groups";
import { renderMessagePage, renderOpsClaimsPage, renderVerifyPage } from "./lib/html";
import { isValidOpsToken, readBearerToken, trimOrNull } from "./lib/ops";
import { createSignedStateToken, generateState, readSignedStateToken } from "./lib/state";
import { isExpired, nowIso, plusMinutesIso } from "./lib/time";
import { buildAuthorizeUrls, exchangeCodeForProfile } from "./services/cc98-oauth";
import { getGroupControlAdapter } from "./services/group-control";
import type { Cc98Claim, ClaimStatus, EnforcementStatus, Env, GroupConfig } from "./types";

const app = new Hono<{ Bindings: Env }>();
type AppContext = Context<{ Bindings: Env }>;

app.get("/", (c) => {
  return c.json({
    ok: true,
    mode: "nmbot_trusted_entry",
    service: "cc98-nmbot-claims",
  });
});

app.post("/telegram/webhook", (c) => {
  return c.text("legacy flow disabled", 410);
});

app.get("/verify/start", async (c) => {
  const groupKey = trimOrNull(c.req.query("group"), 64);
  if (!groupKey) {
    return c.html(renderMessagePage("缺少群组参数", "请从 nmBot 私聊按钮重新进入绑定入口。"), 400);
  }

  let groups: GroupConfig[];
  try {
    groups = parseGroupsConfig(c.env.GROUPS_CONFIG_JSON);
  } catch (error) {
    return renderServerConfigError(c, error, "GROUPS_CONFIG_JSON 配置无效");
  }

  const group = getGroupConfig(groups, groupKey);
  if (!group) {
    return c.html(renderMessagePage("群组未配置", "这个 nmBot 入口还没有在后台登记，请联系管理员。"), 404);
  }

  const claimId = generateState();
  const telegramUsernameHint = trimOrNull(c.req.query("username"), 64);

  await createClaim(c.env, {
    id: claimId,
    groupKey: group.key,
    telegramUsernameHint,
    submittedAt: nowIso(),
    expiresAt: plusMinutesIso(group.claimTtlMinutes),
  });
  await insertAuditLog(c.env, "claim_started", claimId, {
    groupKey: group.key,
    telegramUsernameHint,
  });

  const signedState = await createSignedStateToken(claimId, c.env.STATE_SIGNING_SECRET);
  const authorizeUrls = buildAuthorizeUrls(c.env, signedState);

  return c.html(
    renderVerifyPage({
      claimId,
      directUrl: authorizeUrls.directUrl,
      vpnUrl: authorizeUrls.vpnUrl,
      group,
      usernameHint: telegramUsernameHint,
    }),
  );
});

app.get("/oauth/cc98/callback", async (c) => {
  const signedState = c.req.query("state");
  const code = c.req.query("code");

  if (!signedState || !code) {
    return c.html(renderMessagePage("回调缺少参数", "CC98 回调未携带完整参数。"), 400);
  }

  const claimId = await readSignedStateToken(signedState, c.env.STATE_SIGNING_SECRET);
  if (!claimId) {
    return c.html(renderMessagePage("回调状态无效", "这个绑定请求无法被验证，请重新从 nmBot 发起。"), 400);
  }

  const claim = await getClaimById(c.env, claimId);
  if (!claim) {
    return c.html(renderMessagePage("认领记录不存在", "找不到对应的绑定请求，请重新从 nmBot 发起。"), 404);
  }

  if (isExpired(claim.expiresAt)) {
    await markClaimExpired(c.env, claimId);
    await insertAuditLog(c.env, "claim_expired", claimId, {
      groupKey: claim.groupKey,
      reason: "callback_after_expiry",
    });
    return c.html(renderMessagePage("绑定入口已过期", "这次 CC98 绑定已经过期，请回到 nmBot 私聊重新点击入口。"), 410);
  }

  try {
    const profile = await exchangeCodeForProfile(c.env, code);
    await markClaimVerified(c.env, {
      claimId,
      cc98UserId: profile.userId,
      cc98UserName: profile.userName,
    });
    await insertAuditLog(c.env, "claim_verified", claimId, {
      groupKey: claim.groupKey,
      cc98UserId: profile.userId,
      cc98UserName: profile.userName,
      telegramUsernameHint: claim.telegramUsernameHint,
    });

    return c.html(
      renderMessagePage(
        "CC98 绑定已提交",
        `CC98 账号 ${profile.userName} 已登记成功，管理员会结合 nmBot 验证历史认领这条记录并处理群内状态。`,
        `如需人工协助，请告知管理员你的认领号：${claimId}`,
      ),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    await insertAuditLog(c.env, "claim_verification_failed", claimId, {
      error: message,
      groupKey: claim.groupKey,
    });
    return c.html(renderMessagePage("CC98 绑定失败", `处理回调时失败：${message}`), 500);
  }
});

app.get("/ops/claims", async (c) => {
  const requestToken = readOpsTokenFromRequest(c, null);
  if (!isValidOpsToken(c.env.OPS_ACCESS_TOKEN, requestToken)) {
    if (wantsJson(c)) {
      return c.json({ ok: false, error: "unauthorized" }, 401);
    }

    return c.html(
      renderMessagePage(
        "运维入口受保护",
        "请使用 Authorization: Bearer <OPS_ACCESS_TOKEN>，或访问 /ops/claims?token=<OPS_ACCESS_TOKEN>。",
      ),
      401,
    );
  }

  let groups: GroupConfig[];
  try {
    groups = parseGroupsConfig(c.env.GROUPS_CONFIG_JSON);
  } catch (error) {
    return renderServerConfigError(c, error, "GROUPS_CONFIG_JSON 配置无效");
  }

  const claims = await listClaims(c.env);
  const auditLogs = await listAuditLogs(c.env);
  const groupControl = getGroupControlAdapter();
  const plans = new Map(
    claims.map((claim) => [claim.id, groupControl.buildPlan(claim, getGroupConfig(groups, claim.groupKey))]),
  );

  if (wantsJson(c)) {
    return c.json({ ok: true, groups, claims, auditLogs });
  }

  return c.html(
    renderOpsClaimsPage({
      claims,
      auditLogs,
      groups,
      plans,
      token: requestToken,
    }),
  );
});

app.post("/ops/claims/:id/match", async (c) => {
  const body = await readRequestPayload(c);
  const requestToken = readOpsTokenFromRequest(c, body.token);
  if (!isValidOpsToken(c.env.OPS_ACCESS_TOKEN, requestToken)) {
    return unauthorizedMutationResponse(c);
  }

  const claim = await getClaimById(c.env, c.req.param("id"));
  if (!claim) {
    return mutationResponse(c, requestToken, { ok: false, error: "not_found" }, 404);
  }

  if (!claim.cc98UserId || !claim.cc98UserName || !claim.verifiedAt) {
    return mutationResponse(c, requestToken, { ok: false, error: "claim_not_verified" }, 409);
  }

  const telegramUserId = parseTelegramUserId(body.telegramUserId);
  if (telegramUserId == null) {
    return mutationResponse(c, requestToken, { ok: false, error: "invalid_telegram_user_id" }, 400);
  }

  const nmbotReference = trimOrNull(body.nmbotReference, 128);
  await matchClaim(c.env, {
    claimId: claim.id,
    telegramUserId,
    nmbotReference,
    cc98UserId: claim.cc98UserId,
    cc98UserName: claim.cc98UserName,
  });
  await insertAuditLog(c.env, "claim_matched", claim.id, {
    telegramUserId,
    nmbotReference,
    cc98UserId: claim.cc98UserId,
    cc98UserName: claim.cc98UserName,
  });

  return mutationResponse(c, requestToken, {
    ok: true,
    claimId: claim.id,
    status: "matched",
    enforcementStatus: "pending_release",
  });
});

app.post("/ops/claims/:id/enforcement", async (c) => {
  const body = await readRequestPayload(c);
  const requestToken = readOpsTokenFromRequest(c, body.token);
  if (!isValidOpsToken(c.env.OPS_ACCESS_TOKEN, requestToken)) {
    return unauthorizedMutationResponse(c);
  }

  const claim = await getClaimById(c.env, c.req.param("id"));
  if (!claim) {
    return mutationResponse(c, requestToken, { ok: false, error: "not_found" }, 404);
  }

  const action = parseGroupControlAction(body.action);
  if (!action) {
    return mutationResponse(c, requestToken, { ok: false, error: "invalid_action" }, 400);
  }

  const nextStatus = resolveNextClaimStatus(claim, action);
  await updateEnforcementStatus(c.env, {
    claimId: claim.id,
    action,
    nextStatus,
  });
  await insertAuditLog(c.env, "enforcement_updated", claim.id, {
    action,
    previousStatus: claim.status,
    previousEnforcementStatus: claim.enforcementStatus,
    nextStatus,
  });

  return mutationResponse(c, requestToken, {
    ok: true,
    claimId: claim.id,
    status: nextStatus,
    enforcementStatus: action,
  });
});

function parseTelegramUserId(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

function parseGroupControlAction(value: string | null): EnforcementStatus | null {
  if (
    value === "pending_limit" ||
    value === "pending_release" ||
    value === "pending_remove" ||
    value === "done"
  ) {
    return value;
  }

  return null;
}

function resolveNextClaimStatus(
  claim: Cc98Claim,
  action: EnforcementStatus,
): ClaimStatus {
  if (action === "done") {
    return "enforcement_done";
  }

  if (claim.status === "expired" || claim.status === "rejected") {
    return claim.status;
  }

  return "enforcement_pending";
}

async function readRequestPayload(
  c: AppContext,
): Promise<Record<string, string | null>> {
  const contentType = c.req.header("content-type") ?? "";

  if (contentType.includes("application/json")) {
    const body = (await c.req.json()) as Record<string, unknown>;
    return mapUnknownRecord(body);
  }

  const form = await c.req.formData();
  const payload: Record<string, string | null> = {};
  form.forEach((value, key) => {
    payload[key] = typeof value === "string" ? value : null;
  });
  return payload;
}

function readOpsTokenFromRequest(
  c: AppContext,
  bodyToken: string | null,
): string | null {
  return (
    trimOrNull(readBearerToken(c.req.header("authorization")), 256) ??
    trimOrNull(bodyToken, 256) ??
    trimOrNull(c.req.query("token"), 256)
  );
}

function wantsJson(c: AppContext): boolean {
  const accept = c.req.header("accept") ?? "";
  return accept.includes("application/json");
}

function unauthorizedMutationResponse(
  c: AppContext,
) {
  if (wantsJson(c)) {
    return c.json({ ok: false, error: "unauthorized" }, 401);
  }

  return c.text("unauthorized", 401);
}

function mutationResponse(
  c: AppContext,
  token: string | null,
  body: Record<string, unknown>,
  status = 200,
) {
  if (wantsJson(c) || (c.req.header("content-type") ?? "").includes("application/json")) {
    return new Response(JSON.stringify(body), {
      status,
      headers: {
        "content-type": "application/json; charset=utf-8",
      },
    });
  }

  const redirectUrl = token
    ? `/ops/claims?token=${encodeURIComponent(token)}`
    : "/ops/claims";
  return c.redirect(redirectUrl, 303);
}

function renderServerConfigError(
  c: AppContext,
  error: unknown,
  message: string,
) {
  const detail = error instanceof Error ? error.message : "unknown error";
  return c.html(renderMessagePage("服务配置错误", `${message}：${detail}`), 500);
}

function mapUnknownRecord(body: Record<string, unknown>): Record<string, string | null> {
  return Object.entries(body).reduce<Record<string, string | null>>((accumulator, [key, value]) => {
    if (typeof value === "string") {
      accumulator[key] = value;
      return accumulator;
    }

    if (typeof value === "number" || typeof value === "boolean") {
      accumulator[key] = String(value);
      return accumulator;
    }

    accumulator[key] = null;
    return accumulator;
  }, {});
}

export default app;
