import { Bot, InlineKeyboard, webhookCallback } from "grammy";

import {
  getBindingByTelegramUserId,
  getPendingByState,
  insertAuditLog,
  markTelegramConfirmed,
  markVerificationExpired,
  upsertPendingVerification,
} from "../db/queries";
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
      await ctx.reply("这条验证请求不存在或已经失效，请重新申请入群。");
      return;
    }

    if (!ctx.from || pending.telegramUserId !== ctx.from.id) {
      await ctx.reply("这个验证链接不属于你的 Telegram 账号。");
      return;
    }

    if (isExpired(pending.expiresAt)) {
      await markVerificationExpired(env, state);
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
    });

    await ctx.reply("Telegram 身份已确认。点击下面的按钮继续完成 CC98 登录。", {
      reply_markup: new InlineKeyboard().url("继续 CC98 验证", verifyUrl.toString()),
    });
  });

  bot.on("chat_join_request", async (ctx) => {
    const request = ctx.chatJoinRequest;
    const telegramUserId = request.from.id;
    const existingBinding = await getBindingByTelegramUserId(env, telegramUserId);

    if (existingBinding) {
      await approveChatJoinRequest(env, request.chat.id, telegramUserId);
      await insertAuditLog(env, "auto_approved_from_binding", null, {
        chatId: request.chat.id,
        telegramUserId,
        cc98UserId: existingBinding.cc98_user_id,
      });
      return;
    }

    const state = generateState();
    await upsertPendingVerification(env, {
      state,
      chatId: request.chat.id,
      telegramUserId,
      userChatId: request.user_chat_id ?? request.from.id,
      requestedAt: nowIso(),
      expiresAt: plusMinutesIso(30),
    });

    await insertAuditLog(env, "join_requested", state, {
      chatId: request.chat.id,
      telegramUserId,
      userChatId: request.user_chat_id ?? request.from.id,
    });

    const deepLink = `https://t.me/${env.BOT_USERNAME}?start=verify_${state}`;
    try {
      await ctx.api.sendMessage(request.user_chat_id ?? request.from.id, [
        "你的入群申请已收到。",
        "",
        "请先点击下方按钮确认 Telegram 身份，然后继续 CC98 登录。",
        "验证完成后，bot 会自动审核这次入群申请。",
      ].join("\n"), {
        reply_markup: new InlineKeyboard().url("开始验证", deepLink),
        disable_web_page_preview: true,
      });
    } catch (error) {
      await insertAuditLog(env, "join_request_dm_failed", state, {
        chatId: request.chat.id,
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
