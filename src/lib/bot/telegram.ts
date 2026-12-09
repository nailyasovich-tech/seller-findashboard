// Адаптер Telegram. Знает только про формат Telegram и ничего про логику бота.

import { chunk, secretsMatch } from "./chunk";
import type { IncomingMessage } from "./types";

const token = process.env.TELEGRAM_BOT_TOKEN;
const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

export const telegramEnabled = Boolean(token);

/** Telegram не принимает сообщения длиннее 4096 символов. */
const MAX_LENGTH = 4096;

const api = (method: string) => `https://api.telegram.org/bot${token}/${method}`;

/**
 * Telegram присылает секрет, который мы задали при регистрации вебхука.
 * Без этой проверки на ваш /api/bot/telegram сможет писать кто угодно.
 */
export function verifyRequest(request: Request): boolean {
  if (!webhookSecret) return true; // секрет не задан — проверять нечего
  return secretsMatch(
    webhookSecret,
    request.headers.get("x-telegram-bot-api-secret-token"),
  );
}

type TelegramUpdate = {
  message?: {
    message_id: number;
    chat: { id: number };
    from?: { first_name?: string; username?: string };
    text?: string;
  };
};

export function parseUpdate(body: unknown): IncomingMessage | null {
  const update = body as TelegramUpdate;
  const message = update?.message;
  // Отвечаем только на текст. Фото, голосовые и правки сообщений пропускаем.
  if (!message?.text || !message.chat?.id) return null;

  return {
    channel: "telegram",
    chatId: String(message.chat.id),
    messageId: String(message.message_id),
    text: message.text,
    userName: message.from?.first_name || message.from?.username,
  };
}

export async function send(chatId: string, text: string): Promise<void> {
  for (const part of chunk(text, MAX_LENGTH)) {
    try {
      const response = await fetch(api("sendMessage"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        // parse_mode не ставим: модель отвечает обычным текстом, а любой
        // «лишний» символ в MarkdownV2 ломает отправку целиком.
        body: JSON.stringify({ chat_id: chatId, text: part }),
      });
      if (!response.ok) {
        console.error("[telegram] не отправилось:", await response.text());
      }
    } catch (error) {
      // Сеть недоступна или Telegram не ответил. Остальные части всё равно
      // пробуем отправить.
      console.error("[telegram] не отправилось:", error);
    }
  }
}

/** Регистрация вебхука. Вызывается один раз из /api/bot/setup. */
export async function setWebhook(url: string): Promise<unknown> {
  const response = await fetch(api("setWebhook"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url,
      secret_token: webhookSecret || undefined,
      allowed_updates: ["message"],
      drop_pending_updates: true,
    }),
  });
  return response.json();
}
