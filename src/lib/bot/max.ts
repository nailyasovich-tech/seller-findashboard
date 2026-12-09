// Адаптер MAX. Использует официальный клиент @maxhub/max-bot-api-client-ts:
// он сам знает базовый адрес API (https://platform-api2.max.ru) и как
// передавать токен, поэтому мы не держим эти детали у себя.
//
// Класс Bot здесь создаётся только ради bot.api — ни polling, ни встроенный
// HTTP-сервер мы не запускаем: приём обновлений делает route handler Next.js.

import { Bot } from "@maxhub/max-bot-api-client-ts";
import { chunk, secretsMatch } from "./chunk";
import type { IncomingMessage } from "./types";

const token = process.env.MAX_BOT_TOKEN;
const webhookSecret = process.env.MAX_WEBHOOK_SECRET;

export const maxEnabled = Boolean(token);

/** Консервативный лимит на длину сообщения в MAX. */
const MAX_LENGTH = 4000;

let bot: Bot | null = null;
function client(): Bot {
  if (!token) throw new Error("MAX_BOT_TOKEN не задан");
  if (!bot) bot = new Bot(token);
  return bot;
}

/**
 * MAX присылает секрет, который мы указали при подписке, в заголовке
 * x-max-bot-api-secret.
 */
export function verifyRequest(request: Request): boolean {
  if (!webhookSecret) return true;
  return secretsMatch(webhookSecret, request.headers.get("x-max-bot-api-secret"));
}

type MaxUpdate = {
  update_type?: string;
  timestamp?: number;
  // bot_started
  chat_id?: number;
  user?: { user_id: number; first_name?: string; username?: string | null };
  // message_created
  message?: {
    sender?: { user_id: number; first_name?: string; username?: string | null } | null;
    recipient?: { chat_id: number | null };
    body?: { mid: string; text?: string | null };
  };
};

export function parseUpdate(body: unknown): IncomingMessage | null {
  const update = body as MaxUpdate;

  // Пользователь нажал «Начать» — отвечаем приветствием, как на /start.
  if (update?.update_type === "bot_started" && update.chat_id != null) {
    return {
      channel: "max",
      chatId: String(update.chat_id),
      messageId: `started:${update.chat_id}:${update.timestamp ?? ""}`,
      text: "/start",
      userName: update.user?.first_name || update.user?.username || undefined,
    };
  }

  if (update?.update_type !== "message_created") return null;

  const message = update.message;
  const chatId = message?.recipient?.chat_id;
  const text = message?.body?.text;
  // Bot API иногда присылает message_created без чата или без текста.
  if (chatId == null || !text) return null;

  return {
    channel: "max",
    chatId: String(chatId),
    messageId: message?.body?.mid ?? `${chatId}:${update.timestamp ?? ""}`,
    text,
    userName: message?.sender?.first_name || message?.sender?.username || undefined,
  };
}

export async function send(chatId: string, text: string): Promise<void> {
  for (const part of chunk(text, MAX_LENGTH)) {
    try {
      await client().api.sendMessageToChat(Number(chatId), part);
    } catch (error) {
      console.error("[max] не отправилось:", error);
    }
  }
}

/** Подписка на обновления. Вызывается один раз из /api/bot/setup. */
export async function subscribe(url: string): Promise<unknown> {
  return client().api.subscribe(url, webhookSecret || undefined, [
    "message_created",
    "bot_started",
  ]);
}
