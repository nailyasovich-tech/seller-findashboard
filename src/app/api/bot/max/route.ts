// Вебхук MAX. Подписка оформляется через /api/bot/setup.

import { answer } from "@/lib/bot/answer";
import { maxEnabled, parseUpdate, send, verifyRequest } from "@/lib/bot/max";
import { alreadyHandled } from "@/lib/bot/store";

export const maxDuration = 60;

const ok = () => new Response("ok");

export async function POST(request: Request) {
  if (!maxEnabled) {
    console.error("[max] MAX_BOT_TOKEN не задан");
    return ok();
  }

  if (!verifyRequest(request)) {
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
    console.error("[max] обработка сообщения упала", error);
  }

  return ok();
}
