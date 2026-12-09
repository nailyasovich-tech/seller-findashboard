// Серверное хранилище переписки бота.
//
// Работает в двух режимах, как и остальной проект:
// - Supabase задан (SUPABASE_SERVICE_ROLE_KEY) — история, защита от дублей и
//   суточный лимит живут в таблице bot_messages и работают честно;
// - Supabase не задан — всё держится в памяти процесса. На Vercel это значит
//   «почти не работает»: экземпляры функции живут недолго и их несколько.
//   Бот при этом отвечает, но без контекста предыдущих сообщений.
//
// Здесь нужен service role key, а не anon: у бота нет пользователя Supabase,
// он пишет от имени сервера. Этот ключ обходит RLS, поэтому он должен быть
// только в переменных окружения сервера и никогда в коде клиента.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Channel } from "./types";

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const dbEnabled = Boolean(url && serviceKey);

let client: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (!dbEnabled) throw new Error("Supabase для бота не настроен");
  if (!client) {
    client = createClient(url!, serviceKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** Сколько последних сообщений диалога отдавать модели как контекст. */
const HISTORY_LIMIT = 10;

/** Сколько ответов бота разрешено одному чату в сутки. */
export const DAILY_LIMIT = Number(process.env.BOT_DAILY_MESSAGE_LIMIT || 50);

export type Turn = { role: "user" | "assistant"; text: string };

// --- Режим без базы: память процесса -----------------------------------------

const seenIds = new Set<string>();
const memoryHistory = new Map<string, Turn[]>();
const memoryCounters = new Map<string, { day: string; count: number }>();

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function key(channel: Channel, chatId: string): string {
  return `${channel}:${chatId}`;
}

// --- Защита от повторной обработки -------------------------------------------

/**
 * Мессенджеры повторяют доставку, если вебхук ответил не 200 или ответил
 * слишком долго. Без этой проверки пользователь получит два одинаковых ответа,
 * а мы — двойной счёт за запрос к модели.
 */
export async function alreadyHandled(
  channel: Channel,
  messageId: string,
): Promise<boolean> {
  const id = key(channel, messageId);
  if (seenIds.has(id)) return true;
  seenIds.add(id);
  // Не даём множеству расти бесконечно в долгоживущем процессе.
  if (seenIds.size > 1000) {
    for (const old of Array.from(seenIds).slice(0, 500)) seenIds.delete(old);
  }

  if (!dbEnabled) return false;

  const { data, error } = await db()
    .from("bot_messages")
    .select("id")
    .eq("channel", channel)
    .eq("message_id", messageId)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[bot] проверка дубля не удалась", error);
    return false; // лучше ответить дважды, чем молчать
  }
  return Boolean(data);
}

// --- История диалога ---------------------------------------------------------

export async function loadHistory(
  channel: Channel,
  chatId: string,
): Promise<Turn[]> {
  if (!dbEnabled) return memoryHistory.get(key(channel, chatId)) ?? [];

  const { data, error } = await db()
    .from("bot_messages")
    .select("role, text")
    .eq("channel", channel)
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) {
    console.error("[bot] история не загрузилась", error);
    return [];
  }
  return (data ?? [])
    .reverse()
    .map((row) => ({ role: row.role as Turn["role"], text: row.text }));
}

export async function saveTurn(
  channel: Channel,
  chatId: string,
  role: Turn["role"],
  text: string,
  messageId: string | null,
): Promise<void> {
  if (!dbEnabled) {
    const k = key(channel, chatId);
    const list = memoryHistory.get(k) ?? [];
    list.push({ role, text });
    memoryHistory.set(k, list.slice(-HISTORY_LIMIT));
    return;
  }
  const { error } = await db().from("bot_messages").insert({
    channel,
    chat_id: chatId,
    message_id: messageId,
    role,
    text,
  });
  if (error) console.error("[bot] сообщение не записалось", error);
}

export async function clearHistory(
  channel: Channel,
  chatId: string,
): Promise<void> {
  if (!dbEnabled) {
    memoryHistory.delete(key(channel, chatId));
    return;
  }
  const { error } = await db()
    .from("bot_messages")
    .delete()
    .eq("channel", channel)
    .eq("chat_id", chatId);
  if (error) console.error("[bot] история не очистилась", error);
}

// --- Суточный лимит ----------------------------------------------------------

/**
 * Бот публичный, а запрос к модели платный. Без лимита один человек (или бот
 * чужого разработчика) может потратить ваш ключ за вечер.
 */
export async function overDailyLimit(
  channel: Channel,
  chatId: string,
): Promise<boolean> {
  if (DAILY_LIMIT <= 0) return false;

  if (!dbEnabled) {
    const k = key(channel, chatId);
    const now = today();
    const counter = memoryCounters.get(k);
    if (!counter || counter.day !== now) {
      memoryCounters.set(k, { day: now, count: 1 });
      return false;
    }
    counter.count += 1;
    return counter.count > DAILY_LIMIT;
  }

  const since = `${today()}T00:00:00.000Z`;
  const { count, error } = await db()
    .from("bot_messages")
    .select("id", { count: "exact", head: true })
    .eq("channel", channel)
    .eq("chat_id", chatId)
    .eq("role", "assistant")
    .gte("created_at", since);
  if (error) {
    console.error("[bot] лимит не проверился", error);
    return false;
  }
  return (count ?? 0) >= DAILY_LIMIT;
}
