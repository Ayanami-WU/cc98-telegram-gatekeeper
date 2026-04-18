import { Bot, InlineKeyboard, webhookCallback } from "grammy";

import {
  getBindingByTelegramUserId,
  getPendingByState,
  insertAuditLog,
  markTelegramConfirmed,
  markVerificationExpired,
  upsertPendingVerification,
} from "../db/queries";
import { getGroupConfigByChatId, parseGroupsConfig } from "../lib/groups";
import { isExpired, nowIso, plusMinutesIso } from "../lib/time";
import { generateState, signState, verifyState } from "../lib/state";
import { approveChatJoinRequest } from "../services/telegram-api";
import type { Env } from "../types";

let cachedBot: Bot | null = null;
let cachedToken: string | null = null;

export async function getTelegramWebhookHandler(env: Env) {
  const bot = await getBot(env);
  return webhookCallback(bot, "cloudflare-mod");
}

async function getBot(env: Env): Promise<Bot> {
  if (cachedBot && cachedToken === env.BOT_TOKEN) {
    return cachedBot;
  }

  const bot = new Bot(env.BOT_TOKEN);

  bot.command("start", async (ctx) => {
    const text = ctx.message?.text ?? "";
    const payload = text.replace(/^\/start(@\w+)?\s*/, "");

    if (!payload.startsWith("verify_")) {
      await ctx.reply(
        "这是一个用于 CC98 入群验证的 bot。请从群申请通知中的按钮进入验证流程。",
      );
      return;
    }

    const state = payload.slice("verify_".length);
    const pending = await getPendingByState(env, state);
    if (!pending) {
      await insertAuditLog(env, "telegram_confirm_rejected", state, {
        reason: "state_not_found",
        actualTelegramUserId: ctx.from?.id ?? null,
      });
      await ctx.reply("这条验证请求不存在或已经失效，请重新申请入群。");
      return;
    }

    if (!ctx.from || pending.telegramUserId !== ctx.from.id) {
      await insertAuditLog(env, "telegram_confirm_rejected", state, {
        reason: "telegram_user_mismatch",
        expectedTelegramUserId: pending.telegramUserId,
        actualTelegramUserId: ctx.from?.id ?? null,
        groupKey: pending.groupKey,
      });
      await ctx.reply("这个验证链接不属于你的 Telegram 账号。");
      return;
    }

    if (isExpired(pending.expiresAt)) {
      await markVerificationExpired(env, state);
      await insertAuditLog(env, "verification_expired", state, {
        reason: "telegram_confirm_after_expiry",
        groupKey: pending.groupKey,
        telegramUserId: ctx.from.id,
      });
      await ctx.reply("验证请求已经过期，请重新申请入群。");
      return;
    }

    const signature = await signState(state, env.STATE_SIGNING_SECRET);
    const verifyUrl = new URL("/verify/start", env.APP_BASE_URL);
    verifyUrl.searchParams.set("state", state);
    verifyUrl.searchParams.set("sig", signature);

    await markTelegramConfirmed(env, state);
    await insertAuditLog(env, "telegram_confirmed", state, {
      telegramUserId: ctx.from.id,
      groupKey: pending.groupKey,
    });

    const groupName = resolveGroupName(env, pending.groupKey);
    await ctx.reply(`你在 ${groupName} 的 Telegram 身份已确认。点击下面的按钮继续完成 CC98 登录。`, {
      reply_markup: new InlineKeyboard().url("继续 CC98 验证", verifyUrl.toString()),
    });
  });

  bot.on("chat_join_request", async (ctx) => {
    const request = ctx.chatJoinRequest;
    const telegramUserId = request.from.id;
    let groups;
    try {
      groups = parseGroupsConfig(env.GROUPS_CONFIG_JSON);
    } catch (error) {
      await insertAuditLog(env, "group_config_invalid", null, {
        error: error instanceof Error ? error.message : "unknown error",
        chatId: request.chat.id,
        telegramUserId,
      });
      return;
    }

    const group = getGroupConfigByChatId(groups, request.chat.id);
    if (!group) {
      await insertAuditLog(env, "group_unconfigured", null, {
        chatId: request.chat.id,
        telegramUserId,
        userChatId: request.user_chat_id ?? request.from.id,
      });
      return;
    }

    const existingBinding = await getBindingByTelegramUserId(env, telegramUserId);
    if (existingBinding) {
      try {
        await approveChatJoinRequest(env, request.chat.id, telegramUserId);
        await insertAuditLog(env, "auto_approved_from_binding", null, {
          chatId: request.chat.id,
          groupKey: group.key,
          groupName: group.name,
          telegramUserId,
          cc98UserId: existingBinding.cc98UserId,
          cc98UserName: existingBinding.cc98UserName,
        });
      } catch (error) {
        await insertAuditLog(env, "auto_approval_failed_from_binding", null, {
          chatId: request.chat.id,
          groupKey: group.key,
          telegramUserId,
          error: error instanceof Error ? error.message : "unknown error",
        });
      }
      return;
    }

    const state = generateState();
    await upsertPendingVerification(env, {
      state,
      groupKey: group.key,
      chatId: request.chat.id,
      telegramUserId,
      userChatId: request.user_chat_id ?? request.from.id,
      requestedAt: nowIso(),
      expiresAt: plusMinutesIso(group.verificationTtlMinutes),
    });

    await insertAuditLog(env, "join_requested", state, {
      chatId: request.chat.id,
      groupKey: group.key,
      groupName: group.name,
      telegramUserId,
      userChatId: request.user_chat_id ?? request.from.id,
      expiresAt: plusMinutesIso(group.verificationTtlMinutes),
    });

    const deepLink = `https://t.me/${env.BOT_USERNAME}?start=verify_${state}`;
    try {
      await ctx.api.sendMessage(request.user_chat_id ?? request.from.id, [
        `你申请加入 ${group.name} 的请求已收到。`,
        "",
        "请先点击下方按钮确认 Telegram 身份，再继续完成 CC98 登录。",
        `这个验证入口会在 ${group.verificationTtlMinutes} 分钟后失效。`,
        "验证完成后，bot 会自动审核这次入群申请。",
      ].join("\n"), {
        reply_markup: new InlineKeyboard().url("开始验证", deepLink),
      });
    } catch (error) {
      await insertAuditLog(env, "join_request_dm_failed", state, {
        chatId: request.chat.id,
        groupKey: group.key,
        telegramUserId,
        error: error instanceof Error ? error.message : "unknown error",
      });
    }
  });

  cachedBot = bot;
  cachedToken = env.BOT_TOKEN;
  return bot;
}

export async function isValidStateSignature(
  env: Env,
  state: string,
  signature: string | null,
): Promise<boolean> {
  if (!signature) {
    return false;
  }

  return verifyState(state, signature, env.STATE_SIGNING_SECRET);
}

function resolveGroupName(env: Env, groupKey: string | null): string {
  if (!groupKey) {
    return "目标群";
  }

  try {
    const groups = parseGroupsConfig(env.GROUPS_CONFIG_JSON);
    return groups.find((group) => group.key === groupKey)?.name ?? groupKey;
  } catch {
    return groupKey;
  }
}
