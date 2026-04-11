import type { Env } from "../types";

export async function approveChatJoinRequest(
  env: Env,
  chatId: number,
  userId: number,
): Promise<void> {
  await callTelegramApi(env, "approveChatJoinRequest", {
    chat_id: chatId,
    user_id: userId,
  });
}

async function callTelegramApi(
  env: Env,
  method: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  const response = await fetch(
    `https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    throw new Error(`Telegram API ${method} failed with ${response.status}`);
  }

  const data = (await response.json()) as { ok: boolean; description?: string };
  if (!data.ok) {
    throw new Error(data.description ?? `Telegram API ${method} returned ok=false`);
  }

  return data;
}
