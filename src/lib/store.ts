"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Db } from "./types";

// Хранилище данных. Два режима:
// - "local": данные в браузере (localStorage). Работает сразу, без настройки.
// - "cloud": данные в Supabase, вход по email. Включается, если заданы
//   NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY.
//
// В MVP всё хранится одним JSON-документом на пользователя (таблица workspace_data).
// Это просто и надёжно до десятков тысяч строк; дальше стоит разложить по таблицам.

const LS_KEY = "fin-dashboard-db-v1";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const cloudEnabled = Boolean(supabaseUrl && supabaseKey);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!cloudEnabled) throw new Error("Supabase не настроен");
  if (!client) client = createBrowserClient(supabaseUrl!, supabaseKey!);
  return client;
}

export async function loadLocal(): Promise<Db | null> {
  const raw = localStorage.getItem(LS_KEY);
  return raw ? (JSON.parse(raw) as Db) : null;
}

export async function saveLocal(db: Db) {
  localStorage.setItem(LS_KEY, JSON.stringify(db));
}

export async function loadCloud(userId: string): Promise<Db | null> {
  const { data, error } = await supabase()
    .from("workspace_data")
    .select("data")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return (data?.data as Db) ?? null;
}

export async function saveCloud(userId: string, db: Db) {
  const { error } = await supabase()
    .from("workspace_data")
    .upsert({ user_id: userId, data: db, updated_at: new Date().toISOString() });
  if (error) throw error;
}
