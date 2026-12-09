"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useData } from "./DataProvider";

const NAV = [
  { href: "/", label: "Сводка" },
  { href: "/dds", label: "ДДС" },
  { href: "/pnl", label: "P&L" },
  { href: "/operations", label: "Операции" },
  { href: "/import", label: "Импорт" },
  { href: "/settings", label: "Справочники" },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { db, mode, user, saving, saveError, signOut, startClean } = useData();
  const unassigned = db.operations.filter((o) => !o.categoryId).length;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-slate-200 bg-white md:w-56 md:border-r md:border-b-0">
        <div className="px-4 py-4 text-base font-semibold">Финдашборд</div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-4">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center justify-between whitespace-nowrap rounded-md px-3 py-2 text-sm ${
                  active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                {n.label}
                {n.href === "/operations" && unassigned > 0 && (
                  <span className={`ml-2 rounded-full px-2 text-xs ${active ? "bg-white/20" : "bg-amber-100 text-amber-800"}`}>
                    {unassigned}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="hidden px-4 pb-4 text-xs text-slate-500 md:block">
          {mode === "local" ? "Данные хранятся в этом браузере" : user?.email}
          <div>{saveError ? <span className="text-red-600">Ошибка сохранения: {saveError}</span> : saving ? "Сохраняю…" : "Сохранено"}</div>
          {mode === "cloud" && (
            <button onClick={signOut} className="mt-2 underline">
              Выйти
            </button>
          )}
        </div>
      </aside>
      <main className="flex-1 overflow-x-hidden bg-slate-50">
        {db.isDemo && (
          <div className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">
            Сейчас показаны демо-данные вымышленной компании.
            <button
              className="rounded-md bg-amber-900 px-3 py-1 text-white hover:bg-amber-800"
              onClick={() => {
                if (confirm("Удалить демо-данные и начать со своих?")) startClean();
              }}
            >
              Начать со своих данных
            </button>
          </div>
        )}
        <div className="mx-auto max-w-[1400px] p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}
