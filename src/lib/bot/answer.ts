// Ядро бота: одно и то же для всех мессенджеров.
//
// Порядок такой:
// 1. команды (/start, /help, /reset) — отвечаем сами, модель не трогаем;
// 2. готовые ответы на вопросы, где важна точная формулировка (например,
//    про цены: тут нельзя позволить модели фантазировать);
// 3. всё остальное уходит в Claude с базой знаний и историей диалога.

import { ask, claudeEnabled } from "./claude";
import { humanContact, PRODUCT_NAME } from "./knowledge";
import {
  clearHistory,
  DAILY_LIMIT,
  loadHistory,
  overDailyLimit,
  saveTurn,
} from "./store";
import type { IncomingMessage } from "./types";

const fallbackTail = humanContact
  ? ` Напишите, пожалуйста, сюда: ${humanContact}`
  : "";

const GREETING = `
Здравствуйте! Я бот сервиса «${PRODUCT_NAME}» — управленческий учёт для продавца на Wildberries и Ozon.

Спросите что угодно про сервис или про сам учёт. Например:
- чем ДДС отличается от P&L
- почему прибыль есть, а денег на счёте нет
- какие файлы можно импортировать
- как перенести данные из браузера в облако

/help — что я умею
/reset — забыть наш разговор
`.trim();

const HELP = `
Я отвечаю на вопросы про сервис «${PRODUCT_NAME}»: разделы, импорт файлов, как считаются ДДС и P&L, запуск и деплой. Отвечаю и на общие вопросы управленческого учёта продавца на маркетплейсах.

Чего я не знаю: цены и тарифы, сроки разработки, состояние вашего личного кабинета и ваши цифры.${fallbackTail}

Команды:
/help — это сообщение
/reset — забыть наш разговор
`.trim();

/** Вопросы, где ответ должен быть дословным и не зависеть от модели. */
const SCRIPTED: { match: RegExp; text: string }[] = [
  {
    match: /(сколько стоит|цена|цены|тариф|оплат|платн|подписк|бесплатн)/i,
    text: `У меня нет данных о ценах и тарифах, поэтому не буду угадывать.${
      fallbackTail || " Этот вопрос лучше задать человеку."
    }`,
  },
  {
    match: /(когда будет|сроки|дорожная карта|роадмап|релиз)/i,
    text: `Сроков разработки я не знаю и называть их не буду.${
      fallbackTail || " Этот вопрос лучше задать человеку."
    } Из планов в описании сервиса есть автозагрузка данных по API маркетплейсов, сток и оборачиваемость, платёжный календарь и юнит-экономика по SKU.`,
  },
];

export async function answer(message: IncomingMessage): Promise<string> {
  const text = message.text.trim();
  const { channel, chatId } = message;

  // 1. Команды.
  const command = text.toLowerCase().split(/[\s@]/)[0];
  if (command === "/start") {
    await clearHistory(channel, chatId);
    return GREETING;
  }
  if (command === "/help") return HELP;
  if (command === "/reset") {
    await clearHistory(channel, chatId);
    return "Готово, разговор забыт. Спрашивайте заново.";
  }

  // 2. Суточный лимит. Стоит до обращения к модели, иначе он не защищает.
  if (await overDailyLimit(channel, chatId)) {
    return `На сегодня я ответил максимум раз (${DAILY_LIMIT}). Напишите, пожалуйста, завтра.${fallbackTail}`;
  }

  // 3. Готовые ответы.
  const scripted = SCRIPTED.find((item) => item.match.test(text));
  if (scripted) {
    await saveTurn(channel, chatId, "user", text, message.messageId);
    await saveTurn(channel, chatId, "assistant", scripted.text, null);
    return scripted.text;
  }

  // 4. Claude.
  if (!claudeEnabled) {
    return `Я пока не подключён к модели, поэтому могу только показать /help.${fallbackTail}`;
  }

  const history = await loadHistory(channel, chatId);
  const reply = await ask(history, text);

  if (!reply) {
    return `Не получилось ответить — похоже, что-то сломалось на моей стороне. Попробуйте переспросить чуть позже.${fallbackTail}`;
  }

  await saveTurn(channel, chatId, "user", text, message.messageId);
  await saveTurn(channel, chatId, "assistant", reply, null);
  return reply;
}
