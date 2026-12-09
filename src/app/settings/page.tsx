"use client";

import { useState } from "react";
import { useData } from "@/components/DataProvider";
import { Button, Card, PageTitle, Select } from "@/components/ui";
import { readTable } from "@/lib/import/table";
import { applyRules } from "@/lib/import/rules";
import type { AccountKind, CategoryKind, Db, PnlGroup } from "@/lib/types";
import { parseNum, uid } from "@/lib/utils";

const KIND_LABEL: Record<CategoryKind, string> = { income: "Поступление", expense: "Выплата", transfer: "Перемещение" };
const PNL_LABEL: Record<PnlGroup, string> = {
  revenue: "Выручка",
  opex: "Операционные расходы",
  ads: "Реклама",
  tax: "Налоги",
  none: "Не входит в P&L",
};
const ACC_LABEL: Record<AccountKind, string> = { bank: "Банк", cash: "Касса", marketplace: "Маркетплейс" };

const input = "rounded-md border border-slate-300 px-2 py-1 text-sm";

export default function SettingsPage() {
  const [tab, setTab] = useState<"accounts" | "categories" | "rules" | "products" | "data">("products");
  const tabs = [
    ["products", "Товары и себестоимость"],
    ["categories", "Статьи"],
    ["rules", "Правила разноски"],
    ["accounts", "Счета"],
    ["data", "Данные"],
  ] as const;
  return (
    <div className="space-y-4">
      <PageTitle title="Справочники" />
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-md px-3 py-1.5 text-sm ${tab === k ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === "products" && <Products />}
      {tab === "categories" && <Categories />}
      {tab === "rules" && <Rules />}
      {tab === "accounts" && <Accounts />}
      {tab === "data" && <DataTab />}
    </div>
  );
}

function Products() {
  const { db, update } = useData();
  const [msg, setMsg] = useState<string | null>(null);
  const known = new Set(db.products.map((p) => p.sku.toLowerCase()));
  const missing = [...new Set(db.mpRows.map((r) => r.sku).filter((s) => s && !known.has(s.toLowerCase())))];

  const setCost = (sku: string, field: "name" | "cost", v: string) =>
    update((d) => ({
      ...d,
      products: d.products.map((p) => (p.sku === sku ? { ...p, [field]: field === "cost" ? parseNum(v) : v } : p)),
    }));

  const importFile = async (f: File) => {
    const t = await readTable(f);
    const low = t.headers.map((h) => h.toLowerCase());
    const iSku = low.findIndex((h) => h.includes("артикул") || h.includes("sku"));
    const iCost = low.findIndex((h) => h.includes("себестоим") || h.includes("цена") || h.includes("cost"));
    const iName = low.findIndex((h) => h.includes("наимен") || h.includes("назван"));
    if (iSku < 0 || iCost < 0) {
      setMsg("Нужны колонки «Артикул» и «Себестоимость» в первой строке.");
      return;
    }
    let n = 0;
    update((d) => {
      const map = new Map(d.products.map((p) => [p.sku.toLowerCase(), p]));
      for (const r of t.rows) {
        const sku = String(r[iSku] ?? "").trim();
        if (!sku) continue;
        const prev = map.get(sku.toLowerCase());
        map.set(sku.toLowerCase(), { sku, name: iName >= 0 ? String(r[iName] ?? "") : prev?.name ?? "", cost: parseNum(r[iCost]) });
        n++;
      }
      return { ...d, products: [...map.values()] };
    });
    setMsg(`Обновлено артикулов: ${n}`);
  };

  return (
    <Card className="space-y-3">
      <div className="text-sm text-slate-600">
        Себестоимость единицы товара нужна для P&L. Загрузите Excel с колонками «Артикул» и «Себестоимость» или правьте прямо в таблице.
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} className="text-sm" />
        {missing.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => update((d) => ({ ...d, products: [...d.products, ...missing.map((sku) => ({ sku, name: "", cost: 0 }))] }))}
          >
            Добавить артикулы из отчётов ({missing.length})
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            const sku = prompt("Артикул продавца");
            if (sku) update((d) => ({ ...d, products: [...d.products, { sku, name: "", cost: 0 }] }));
          }}
        >
          Добавить вручную
        </Button>
      </div>
      {msg && <div className="text-sm text-emerald-700">{msg}</div>}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-500">
            <th className="py-1 font-medium">Артикул</th>
            <th className="py-1 font-medium">Название</th>
            <th className="py-1 font-medium">Себестоимость, ₽</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {db.products.map((p) => (
            <tr key={p.sku} className={`border-t border-slate-100 ${!p.cost ? "bg-amber-50" : ""}`}>
              <td className="py-1 pr-2 font-mono text-xs">{p.sku}</td>
              <td className="py-1 pr-2">
                <input defaultValue={p.name} onBlur={(e) => setCost(p.sku, "name", e.target.value)} className={`${input} w-full`} />
              </td>
              <td className="py-1 pr-2">
                <input defaultValue={p.cost || ""} onBlur={(e) => setCost(p.sku, "cost", e.target.value)} className={`${input} w-28 text-right`} />
              </td>
              <td>
                <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => update((d) => ({ ...d, products: d.products.filter((x) => x.sku !== p.sku) }))}>
                  Удалить
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Categories() {
  const { db, update } = useData();
  const used = new Set(db.operations.map((o) => o.categoryId));
  const set = (id: string, patch: Partial<Db["categories"][number]>) =>
    update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  return (
    <Card className="space-y-3">
      <div className="text-sm text-slate-600">
        Тип определяет раздел ДДС. «Группа P&L» — куда статья попадает в отчёте о прибыли. Закупка товара и выплаты маркетплейсов в P&L не входят: товар учитывается через себестоимость, а выручка — из отчётов о реализации.
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-500">
            <th className="py-1 font-medium">Статья</th>
            <th className="py-1 font-medium">Тип</th>
            <th className="py-1 font-medium">Группа P&L</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {db.categories.map((c) => (
            <tr key={c.id} className="border-t border-slate-100">
              <td className="py-1 pr-2">
                <input defaultValue={c.name} onBlur={(e) => set(c.id, { name: e.target.value })} className={`${input} w-full`} />
              </td>
              <td className="py-1 pr-2">
                <Select value={c.kind} onChange={(v) => set(c.id, { kind: v as CategoryKind })} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />
              </td>
              <td className="py-1 pr-2">
                <Select value={c.pnlGroup} onChange={(v) => set(c.id, { pnlGroup: v as PnlGroup })} options={Object.entries(PNL_LABEL).map(([value, label]) => ({ value, label }))} />
              </td>
              <td>
                {!used.has(c.id) && (
                  <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => update((d) => ({ ...d, categories: d.categories.filter((x) => x.id !== c.id), rules: d.rules.filter((r) => r.categoryId !== c.id) }))}>
                    Удалить
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button onClick={() => update((d) => ({ ...d, categories: [...d.categories, { id: uid(), name: "Новая статья", kind: "expense", pnlGroup: "opex" }] }))}>
        Добавить статью
      </Button>
    </Card>
  );
}

function Rules() {
  const { db, update } = useData();
  const unassigned = db.operations.filter((o) => !o.categoryId).length;
  return (
    <Card className="space-y-3">
      <div className="text-sm text-slate-600">
        Если в контрагенте или назначении платежа встречается текст — операция автоматически получает статью. Правила применяются при импорте; кнопка ниже применит их к уже загруженным неразнесённым операциям.
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-500">
            <th className="py-1 font-medium">Текст содержит</th>
            <th className="py-1 font-medium">Статья</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {db.rules.map((r) => (
            <tr key={r.id} className="border-t border-slate-100">
              <td className="py-1 pr-2">
                <input
                  defaultValue={r.contains}
                  onBlur={(e) => update((d) => ({ ...d, rules: d.rules.map((x) => (x.id === r.id ? { ...x, contains: e.target.value.toLowerCase() } : x)) }))}
                  className={`${input} w-full`}
                />
              </td>
              <td className="py-1 pr-2">
                <Select
                  value={r.categoryId}
                  onChange={(v) => update((d) => ({ ...d, rules: d.rules.map((x) => (x.id === r.id ? { ...x, categoryId: v } : x)) }))}
                  options={db.categories.map((c) => ({ value: c.id, label: c.name }))}
                />
              </td>
              <td>
                <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => update((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id) }))}>
                  Удалить
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2">
        <Button onClick={() => update((d) => ({ ...d, rules: [...d.rules, { id: uid(), contains: "", categoryId: d.categories[0]?.id ?? "" }] }))}>Добавить правило</Button>
        <Button variant="ghost" onClick={() => update((d) => ({ ...d, operations: applyRules(d.operations, d.rules) }))}>
          Применить к неразнесённым ({unassigned})
        </Button>
      </div>
    </Card>
  );
}

function Accounts() {
  const { db, update } = useData();
  const set = (id: string, patch: Partial<Db["accounts"][number]>) =>
    update((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  return (
    <Card className="space-y-3">
      <div className="text-sm text-slate-600">Начальный остаток — сколько денег было на счёте до первой загруженной операции.</div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-500">
            <th className="py-1 font-medium">Счёт</th>
            <th className="py-1 font-medium">Тип</th>
            <th className="py-1 font-medium">Начальный остаток, ₽</th>
          </tr>
        </thead>
        <tbody>
          {db.accounts.map((a) => (
            <tr key={a.id} className="border-t border-slate-100">
              <td className="py-1 pr-2">
                <input defaultValue={a.name} onBlur={(e) => set(a.id, { name: e.target.value })} className={`${input} w-full`} />
              </td>
              <td className="py-1 pr-2">
                <Select value={a.kind} onChange={(v) => set(a.id, { kind: v as AccountKind })} options={Object.entries(ACC_LABEL).map(([value, label]) => ({ value, label }))} />
              </td>
              <td className="py-1 pr-2">
                <input defaultValue={a.openingBalance || ""} onBlur={(e) => set(a.id, { openingBalance: parseNum(e.target.value) })} className={`${input} w-36 text-right`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button onClick={() => update((d) => ({ ...d, accounts: [...d.accounts, { id: uid(), name: "Новый счёт", kind: "bank", openingBalance: 0 }] }))}>Добавить счёт</Button>
    </Card>
  );
}

function DataTab() {
  const { db, update, loadDemo, startClean } = useData();
  const download = () => {
    const blob = new Blob([JSON.stringify(db, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `findashboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const restore = async (f: File) => {
    const data = JSON.parse(await f.text()) as Db;
    if (!Array.isArray(data.operations) || !Array.isArray(data.categories)) {
      alert("Это не файл резервной копии финдашборда");
      return;
    }
    if (confirm("Заменить все текущие данные данными из файла?")) update(() => data);
  };
  return (
    <Card className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <Button onClick={download}>Скачать резервную копию (JSON)</Button>
        <label className="cursor-pointer rounded-md bg-white px-3 py-1.5 text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100">
          Восстановить из копии
          <input type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={() => confirm("Заменить данные демо-примером?") && loadDemo()}>
          Загрузить демо-данные
        </Button>
        <Button variant="ghost" onClick={() => confirm("Удалить все операции и отчёты? Справочники вернутся к стандартным.") && startClean()}>
          Очистить всё
        </Button>
      </div>
    </Card>
  );
}
