import assert from "node:assert/strict";
import { parseUpdate as parseTg } from "@/lib/bot/telegram";
import { parseUpdate as parseMax } from "@/lib/bot/max";
import { chunk, secretsMatch } from "@/lib/bot/chunk";
import { answer } from "@/lib/bot/answer";

let passed = 0;
const check = (name: string, fn: () => void | Promise<void>) =>
  Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
      console.log("  ok  ", name);
    })
    .catch((e) => {
      console.error("  FAIL", name, "\n      ", e.message);
      process.exitCode = 1;
    });

console.log("Telegram: разбор апдейта");
await check("обычное текстовое сообщение", () => {
  const m = parseTg({
    update_id: 1,
    message: {
      message_id: 42,
      chat: { id: -100123 },
      from: { first_name: "Наиля", username: "n" },
      text: "Чем ДДС отличается от P&L?",
    },
  });
  assert.deepEqual(m, {
    channel: "telegram",
    chatId: "-100123",
    messageId: "42",
    text: "Чем ДДС отличается от P&L?",
    userName: "Наиля",
  });
});
await check("фото без текста игнорируется", () =>
  assert.equal(parseTg({ message: { message_id: 1, chat: { id: 1 }, photo: [] } }), null));
await check("правка сообщения игнорируется", () =>
  assert.equal(parseTg({ edited_message: { message_id: 1, chat: { id: 1 }, text: "x" } }), null));
await check("мусор не роняет разбор", () => {
  assert.equal(parseTg(null), null);
  assert.equal(parseTg({}), null);
  assert.equal(parseTg("строка"), null);
});

console.log("MAX: разбор апдейта");
await check("message_created", () => {
  const m = parseMax({
    update_type: "message_created",
    timestamp: 1700000000,
    message: {
      sender: { user_id: 7, first_name: "Иван", username: null },
      recipient: { chat_id: 555, chat_type: "dialog", user_id: 7, post_id: null },
      body: { mid: "mid-1", seq: 1, text: "Какие файлы можно импортировать?" },
    },
  });
  assert.deepEqual(m, {
    channel: "max",
    chatId: "555",
    messageId: "mid-1",
    text: "Какие файлы можно импортировать?",
    userName: "Иван",
  });
});
await check("bot_started превращается в /start", () => {
  const m = parseMax({
    update_type: "bot_started",
    timestamp: 1700000001,
    chat_id: 777,
    user: { user_id: 7, first_name: "Иван" },
  });
  assert.equal(m?.text, "/start");
  assert.equal(m?.chatId, "777");
});
await check("пустой message_created игнорируется", () => {
  assert.equal(parseMax({ update_type: "message_created", message: {} }), null);
  assert.equal(
    parseMax({
      update_type: "message_created",
      message: { recipient: { chat_id: null }, body: { mid: "m", text: "x" } },
    }),
    null,
  );
});
await check("прочие типы апдейтов игнорируются", () =>
  assert.equal(parseMax({ update_type: "user_added", chat_id: 1 }), null));

console.log("Нарезка длинных ответов");
await check("короткий текст не режется", () =>
  assert.deepEqual(chunk("привет", 4096), ["привет"]));
await check("режется по абзацам и влезает в лимит", () => {
  const text = Array.from({ length: 200 }, (_, i) => `Строка номер ${i}.`).join("\n");
  const parts = chunk(text, 500);
  assert.ok(parts.length > 1, "должно получиться несколько частей");
  for (const p of parts) assert.ok(p.length <= 500, `часть длиной ${p.length}`);
  // Ничего не потеряли и не продублировали.
  assert.equal(parts.join("\n").replace(/\s+/g, " "), text.replace(/\s+/g, " "));
});
await check("одно длинное слово режется жёстко", () => {
  const parts = chunk("я".repeat(1000), 400);
  assert.deepEqual(parts.map((p) => p.length), [400, 400, 200]);
});

console.log("Сравнение секретов");
await check("совпадение и несовпадение", () => {
  assert.equal(secretsMatch("s3cret", "s3cret"), true);
  assert.equal(secretsMatch("s3cret", "s3creT"), false);
  assert.equal(secretsMatch("s3cret", "короче"), false);
  assert.equal(secretsMatch("s3cret", null), false);
});

console.log("Ядро: команды и готовые ответы (без обращения к модели)");
const msg = (text: string) => ({
  channel: "telegram" as const,
  chatId: "1",
  messageId: `m${Math.random()}`,
  text,
});
await check("/start даёт приветствие", async () => {
  const r = await answer(msg("/start"));
  assert.ok(r.includes("Финдашборд селлера"), r);
});
await check("/help перечисляет, чего бот не знает", async () => {
  const r = await answer(msg("/help"));
  assert.ok(r.includes("цены и тарифы"), r);
});
await check("/start@botname тоже работает", async () => {
  const r = await answer(msg("/start@findash_bot"));
  assert.ok(r.includes("Финдашборд селлера"), r);
});
await check("вопрос о цене не идёт в модель", async () => {
  const r = await answer(msg("Сколько стоит подписка?"));
  assert.ok(r.includes("нет данных о ценах"), r);
});
await check("вопрос о сроках не идёт в модель", async () => {
  const r = await answer(msg("Когда будет автозагрузка по API?"));
  assert.ok(r.includes("Сроков разработки я не знаю"), r);
});
await check("без ключа Claude бот честно это говорит", async () => {
  const r = await answer(msg("Почему прибыль есть, а денег нет?"));
  assert.ok(r.includes("не подключён к модели"), r);
});

console.log(`\n${passed} проверок прошло`);
