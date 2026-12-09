// Вебхук Telegram. Адрес этого обработчика регистрируется через /api/bot/setup.

import { answer } from "@/lib/bot/answer";
import { alreadyHandled } from "@/lib/bot/store";
import { parseUpdate, send, telegramEnabled, verifyRequest } from "@/lib/bot/telegram";

// Ответ модели занимает несколько секунд, стандартных 10 с на Vercel мало.
export const maxDuration = 60;

// Telegram повторяет доставку, если вебхук ответил не 200. Поэтому мы
// отвечаем 200 почти всегда, а о проблемах пишем в лог.
const ok = () => new Response("ok");

export async function POST(request: Request) {
  if (!telegramEnabled) {
    console.error("[telegram] TELEGRAM_BOT_TOKEN не задан");
    return ok();
  }

  if (!verifyRequest(request)) {
    // Неверный секрет — это не Telegram. Не подтверждаем даже существование
    // обработчика.
    return new Response("not found", { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("bad request", { status: 400 });
  }

  const message = parseUpdate(body);
  if (!message) return ok();

  if (await alreadyHandled(message.channel, message.messageId)) return ok();

  try {
    await send(message.chatId, await answer(message));
  } catch (error) {
    console.error("[telegram] обработка сообщения упала", error);
  }

  return ok();
}
