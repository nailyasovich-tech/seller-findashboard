// Разовая регистрация вебхуков. Откройте в браузере после деплоя:
//
//   https://ваш-домен/api/bot/setup?secret=BOT_SETUP_SECRET
//
// Адрес вебхука берётся из домена, по которому пришёл запрос, поэтому на
// превью-деплое Vercel вебхук укажет на превью, а на основном — на основной.
//
// Повторный вызов безопасен: и Telegram, и MAX просто перезаписывают подписку.

import { maxEnabled, subscribe } from "@/lib/bot/max";
import { secretsMatch } from "@/lib/bot/chunk";
import { setWebhook, telegramEnabled } from "@/lib/bot/telegram";

export const maxDuration = 60;

export async function GET(request: Request) {
  const setupSecret = process.env.BOT_SETUP_SECRET;
  if (!setupSecret) {
    return Response.json(
      { error: "Задайте BOT_SETUP_SECRET в переменных окружения" },
      { status: 500 },
    );
  }

  const url = new URL(request.url);
  if (!secretsMatch(setupSecret, url.searchParams.get("secret"))) {
    return new Response("not found", { status: 404 });
  }

  // Домен, на котором нас открыли. x-forwarded-host важен за прокси Vercel.
  const host = request.headers.get("x-forwarded-host") || url.host;
  const base = `https://${host}`;

  const result: Record<string, unknown> = {};

  if (telegramEnabled) {
    const webhook = `${base}/api/bot/telegram`;
    try {
      result.telegram = { webhook, response: await setWebhook(webhook) };
    } catch (error) {
      result.telegram = { webhook, error: String(error) };
    }
  } else {
    result.telegram = "пропущено: TELEGRAM_BOT_TOKEN не задан";
  }

  if (maxEnabled) {
    const webhook = `${base}/api/bot/max`;
    try {
      result.max = { webhook, response: await subscribe(webhook) };
    } catch (error) {
      result.max = { webhook, error: String(error) };
    }
  } else {
    result.max = "пропущено: MAX_BOT_TOKEN не задан";
  }

  return Response.json(result);
}
