"use client";

import type { User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { defaultAccounts, defaultCategories, defaultRules } from "@/lib/defaults";
import { buildDemoDb } from "@/lib/demo";
import { cloudEnabled, loadCloud, loadLocal, saveCloud, saveLocal, supabase } from "@/lib/store";
import { emptyDb, type Db } from "@/lib/types";
import Login from "./Login";

interface Ctx {
  db: Db;
  update: (fn: (db: Db) => Db) => void;
  mode: "local" | "cloud";
  user: User | null;
  saving: boolean;
  saveError: string | null;
  signOut: () => Promise<void>;
  loadDemo: () => void;
  startClean: () => void;
}

const DataCtx = createContext<Ctx | null>(null);

export const useData = () => {
  const ctx = useContext(DataCtx);
  if (!ctx) throw new Error("useData вне DataProvider");
  return ctx;
};

const cleanDb = (): Db => ({
  ...emptyDb(),
  accounts: defaultAccounts,
  categories: defaultCategories,
  rules: defaultRules,
});

export default function DataProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(!cloudEnabled);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Авторизация (только облачный режим).
  useEffect(() => {
    if (!cloudEnabled) return;
    const sb = supabase();
    sb.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setAuthChecked(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Загрузка данных.
  useEffect(() => {
    if (!authChecked) return;
    if (cloudEnabled && !user) return;
    (async () => {
      const loaded = cloudEnabled ? await loadCloud(user!.id) : await loadLocal();
      setDb(loaded ?? (cloudEnabled ? cleanDb() : buildDemoDb()));
    })().catch((e) => {
      console.error(e);
      setSaveError(String(e?.message ?? e));
      setDb(cleanDb());
    });
  }, [authChecked, user]);

  const persist = useCallback(
    (next: Db) => {
      if (timer.current) clearTimeout(timer.current);
      setSaving(true);
      timer.current = setTimeout(async () => {
        try {
          if (cloudEnabled && user) await saveCloud(user.id, next);
          else await saveLocal(next);
          setSaveError(null);
        } catch (e) {
          setSaveError(String((e as Error)?.message ?? e));
        } finally {
          setSaving(false);
        }
      }, 400);
    },
    [user],
  );

  const update = useCallback(
    (fn: (db: Db) => Db) => {
      setDb((prev) => {
        if (!prev) return prev;
        const next = fn(prev);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  if (cloudEnabled && authChecked && !user) return <Login />;
  if (!db)
    return <div className="flex min-h-screen items-center justify-center text-slate-500">Загрузка…</div>;

  return (
    <DataCtx.Provider
      value={{
        db,
        update,
        mode: cloudEnabled ? "cloud" : "local",
        user,
        saving,
        saveError,
        signOut: async () => {
          await supabase().auth.signOut();
        },
        loadDemo: () => update(() => buildDemoDb()),
        startClean: () => update(() => cleanDb()),
      }}
    >
      {children}
    </DataCtx.Provider>
  );
}
