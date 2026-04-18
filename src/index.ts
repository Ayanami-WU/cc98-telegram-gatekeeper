import { Hono } from "hono";

import {
  completeVerification,
  getPendingByState,
  insertAuditLog,
  markJoinApproved,
  markVerificationExpired,
} from "./db/queries";
import { getGroupConfigByKey, parseGroupsConfig } from "./lib/groups";
import { renderMessagePage, renderVerifyPage } from "./lib/html";
import { isExpired } from "./lib/time";
import { buildAuthorizeUrls, exchangeCodeForProfile } from "./services/cc98-oauth";
import { approveChatJoinRequest } from "./services/telegram-api";
import { getTelegramWebhookHandler, isValidStateSignature } from "./telegram/bot";
import type { Env } from "./types";

const app = new Hono<{ Bindings: Env }>();

app.get("/", (c) => {
  const groups = safeReadGroupsConfig(c.env);
  return c.json({
    ok: true,
    mode: "native_telegram_gatekeeper",
    service: "cc98-telegram-gatekeeper",
    configuredGroups: groups?.length ?? 0,
  });
});

app.post("/telegram/webhook", async (c) => {
  const secret = c.req.header("x-telegram-bot-api-secret-token");
  if (secret !== c.env.TELEGRAM_WEBHOOK_SECRET) {
    await insertAuditLog(c.env, "webhook_forbidden", null, {
      hasSecret: Boolean(secret),
    });
    return c.text("forbidden", 403);
  }

  const handleWebhook = await getTelegramWebhookHandler(c.env);
  return handleWebhook(c.req.raw);
});

app.get("/verify/start", async (c) => {
  const state = c.req.query("state");
  const signature = c.req.query("sig");
  if (!state || !(await isValidStateSignature(c.env, state, signature ?? null))) {
    await insertAuditLog(c.env, "verify_start_rejected", state ?? null, {
      reason: !state ? "missing_state" : "invalid_signature",
      hasSignature: Boolean(signature),
    });
    return c.html(renderMessagePage("请求无效", "验证参数不正确，请返回 Telegram 重新发起。"), 400);
  }

  const pending = await getPendingByState(c.env, state);
  if (!pending) {
    await insertAuditLog(c.env, "verify_start_rejected", state, {
      reason: "state_not_found",
    });
    return c.html(renderMessagePage("请求无效", "找不到对应的入群验证记录。"), 404);
  }

  if (isExpired(pending.expiresAt)) {
    await markVerificationExpired(c.env, state);
    await insertAuditLog(c.env, "verification_expired", state, {
      reason: "verify_start_after_expiry",
      groupKey: pending.groupKey,
      telegramUserId: pending.telegramUserId,
    });
    return c.html(renderMessagePage("验证已过期", "这条入群验证已经过期，请重新申请入群。"), 410);
  }

  if (!pending.telegramConfirmedAt) {
    await insertAuditLog(c.env, "verify_start_rejected", state, {
      reason: "telegram_not_confirmed",
      groupKey: pending.groupKey,
      telegramUserId: pending.telegramUserId,
    });
    return c.html(renderMessagePage("等待 Telegram 确认", "请先回到 bot 私聊中点击验证按钮，再继续下一步。"), 409);
  }

  const groups = safeReadGroupsConfig(c.env);
  if (!groups) {
    return c.html(renderMessagePage("服务配置错误", "GROUPS_CONFIG_JSON 配置无效，请联系管理员处理。"), 500);
  }

  const group = getGroupConfigByKey(groups, pending.groupKey);
  if (!group) {
    await insertAuditLog(c.env, "verify_start_rejected", state, {
      reason: "group_config_missing",
      groupKey: pending.groupKey,
      telegramUserId: pending.telegramUserId,
    });
    return c.html(renderMessagePage("群组配置缺失", "这条验证记录对应的群组配置当前不可用，请联系管理员。"), 500);
  }

  const authorizeUrls = buildAuthorizeUrls(c.env, state);
  return c.html(
    renderVerifyPage({
      directUrl: authorizeUrls.directUrl,
      vpnUrl: authorizeUrls.vpnUrl,
      state,
      groupName: group.name,
      groupDescription: group.description,
    }),
  );
});

app.get("/oauth/cc98/callback", async (c) => {
  const state = c.req.query("state");
  const code = c.req.query("code");

  if (!state || !code) {
    await insertAuditLog(c.env, "callback_rejected", state ?? null, {
      reason: "missing_params",
      hasCode: Boolean(code),
    });
    return c.html(renderMessagePage("回调缺失参数", "CC98 回调未携带完整参数。"), 400);
  }

  const pending = await getPendingByState(c.env, state);
  if (!pending) {
    await insertAuditLog(c.env, "callback_rejected", state, {
      reason: "state_not_found",
    });
    return c.html(renderMessagePage("验证不存在", "找不到对应的待审核记录。"), 404);
  }

  if (isExpired(pending.expiresAt)) {
    await markVerificationExpired(c.env, state);
    await insertAuditLog(c.env, "verification_expired", state, {
      reason: "callback_after_expiry",
      groupKey: pending.groupKey,
      telegramUserId: pending.telegramUserId,
    });
    return c.html(renderMessagePage("验证已过期", "入群验证已过期，请重新申请入群。"), 410);
  }

  if (!pending.telegramConfirmedAt) {
    await insertAuditLog(c.env, "callback_rejected", state, {
      reason: "telegram_not_confirmed",
      groupKey: pending.groupKey,
      telegramUserId: pending.telegramUserId,
    });
    return c.html(renderMessagePage("Telegram 未确认", "请先通过 bot 确认你的 Telegram 身份。"), 409);
  }

  try {
    const profile = await exchangeCodeForProfile(c.env, code);
    await completeVerification(c.env, {
      state,
      telegramUserId: pending.telegramUserId,
      cc98UserId: profile.userId,
      cc98UserName: profile.userName,
    });

    await approveChatJoinRequest(c.env, pending.chatId, pending.telegramUserId);
    await markJoinApproved(c.env, state);
    await insertAuditLog(c.env, "join_approved", state, {
      groupKey: pending.groupKey,
      chatId: pending.chatId,
      telegramUserId: pending.telegramUserId,
      cc98UserId: profile.userId,
      cc98UserName: profile.userName,
    });

    return c.html(
      renderMessagePage(
        "验证成功",
        `CC98 账号 ${profile.userName} 已完成绑定，入群申请已自动批准。`,
        "可以返回 Telegram 查看是否已经进入目标群；后续再次申请同一配置群时通常会被自动通过。",
      ),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    await insertAuditLog(c.env, "join_approval_failed", state, {
      error: message,
      groupKey: pending.groupKey,
      chatId: pending.chatId,
      telegramUserId: pending.telegramUserId,
    });
    return c.html(renderMessagePage("验证失败", `处理回调时失败：${message}`), 500);
  }
});

app.get("/verify/status/:state", async (c) => {
  const pending = await getPendingByState(c.env, c.req.param("state"));
  if (!pending) {
    return c.json({ ok: false, error: "not_found" }, 404);
  }

  const groups = safeReadGroupsConfig(c.env);
  return c.json({
    ok: true,
    pending,
    group: groups ? getGroupConfigByKey(groups, pending.groupKey) : null,
  });
});

function safeReadGroupsConfig(env: Env) {
  try {
    return parseGroupsConfig(env.GROUPS_CONFIG_JSON);
  } catch {
    return null;
  }
}

export default app;
