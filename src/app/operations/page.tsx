"use client";

import { useMemo, useState } from "react";
import { useData } from "@/components/DataProvider";
import { Button, Card, PageTitle, Select } from "@/components/ui";
import { applyRules } from "@/lib/import/rules";
import type { Operation } from "@/lib/types";
import { allMonths } from "@/lib/reports";
import { monthLabel, monthOf, num, uid } from "@/lib/utils";

const PAGE = 200;

export default function OperationsPage() {
  const { db, update } = useData();
  // Страница рендерится только в браузере (после загрузки данных), поэтому window доступен.
  const [cat, setCat] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("filter") === "none" ? "__none__" : "",
  );
  const [month, setMonth] = useState("");
  const [account, setAccount] = useState("");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [adding, setAdding] = useState(false);

  const months = useMemo(() => allMonths(db).reverse(), [db]);
  const catOptions = useMemo(
    () => [...db.categories].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)),
    [db.categories],
  );
  const accName = new Map(db.accounts.map((a) => [a.id, a.name]));

  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return db.operations
      .filter((o) => (cat === "__none__" ? !o.categoryId : !cat || o.categoryId === cat))
      .filter((o) => !month || monthOf(o.date) === month)
      .filter((o) => !account || o.accountId === account)
      .filter((o) => !ql || `${o.counterparty} ${o.purpose}`.toLowerCase().includes(ql))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [db.operations, cat, month, account, q]);

  const setCategory = (op: Operation, categoryId: string, makeRule: boolean) => {
    update((d) => {
      let rules = d.rules;
      let operations = d.operations.map((o) => (o.id === op.id ? { ...o, categoryId: categoryId || null } : o));
      if (makeRule && categoryId && op.counterparty.trim()) {
        rules = [...rules, { id: uid(), contains: op.counterparty.trim().toLowerCase(), categoryId }];
        operations = applyRules(operations, rules);
      }
      return { ...d, rules, operations };
    });
  };

  const total = list.reduce((s, o) => s + o.amount, 0);

  return (
    <div className="space-y-4">
      <PageTitle title="Операции">
        <Button onClick={() => setAdding(true)}>Добавить вручную</Button>
      </PageTitle>

      <Card className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск по контрагенту и назначению"
          className="min-w-60 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        <Select
          value={cat}
          onChange={setCat}
          options={[
            { value: "", label: "Все статьи" },
            { value: "__none__", label: "Не разнесено" },
            ...catOptions.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <Select value={month} onChange={setMonth} options={[{ value: "", label: "Все месяцы" }, ...months.map((m) => ({ value: m, label: monthLabel(m) }))]} />
        <Select value={account} onChange={setAccount} options={[{ value: "", label: "Все счета" }, ...db.accounts.map((a) => ({ value: a.id, label: a.name }))]} />
        <div className="ml-auto text-sm text-slate-500">
          {list.length} шт · {num(total)} ₽
        </div>
      </Card>

      {adding && <AddForm onClose={() => setAdding(false)} />}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="px-3 py-2 font-medium">Дата</th>
              <th className="px-3 py-2 font-medium">Контрагент и назначение</th>
              <th className="px-3 py-2 font-medium">Счёт</th>
              <th className="num px-3 py-2 font-medium">Сумма</th>
              <th className="px-3 py-2 font-medium">Статья</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((o) => (
              <Row
                key={o.id}
                o={o}
                accountName={accName.get(o.accountId) ?? "?"}
                categories={catOptions}
                onCategory={(c, rule) => setCategory(o, c, rule)}
                onDelete={() => update((d) => ({ ...d, operations: d.operations.filter((x) => x.id !== o.id) }))}
              />
            ))}
          </tbody>
        </table>
        {list.length > limit && (
          <div className="p-3 text-center">
            <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
              Показать ещё
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

function Row({
  o,
  accountName,
  categories,
  onCategory,
  onDelete,
}: {
  o: Operation;
  accountName: string;
  categories: { id: string; name: string }[];
  onCategory: (c: string, makeRule: boolean) => void;
  onDelete: () => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  return (
    <tr className={`border-t border-slate-100 ${!o.categoryId ? "bg-amber-50/50" : ""}`}>
      <td className="px-3 py-1.5 whitespace-nowrap text-slate-500">{o.date}</td>
      <td className="px-3 py-1.5">
        <div>{o.counterparty || "—"}</div>
        <div className="text-xs text-slate-500">{o.purpose}</div>
      </td>
      <td className="px-3 py-1.5 whitespace-nowrap text-slate-500">{accountName}</td>
      <td className={`num px-3 py-1.5 ${o.amount < 0 ? "text-red-600" : "text-emerald-700"}`}>{num(o.amount)}</td>
      <td className="px-3 py-1.5">
        <select
          value={pending ?? o.categoryId ?? ""}
          onChange={(e) => {
            if (!o.categoryId && o.counterparty) setPending(e.target.value);
            else onCategory(e.target.value, false);
          }}
          className="w-52 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
        >
          <option value="">— не разнесено —</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {pending && (
          <div className="mt-1 flex gap-2 text-xs">
            <button
              className="underline"
              onClick={() => {
                onCategory(pending, true);
                setPending(null);
              }}
            >
              Для всех от «{o.counterparty.slice(0, 20)}»
            </button>
            <button
              className="underline"
              onClick={() => {
                onCategory(pending, false);
                setPending(null);
              }}
            >
              Только эту
            </button>
          </div>
        )}
      </td>
      <td className="px-3 py-1.5">
        <button
          className="text-xs text-slate-400 hover:text-red-600"
          onClick={() => confirm("Удалить операцию?") && onDelete()}
        >
          Удалить
        </button>
      </td>
    </tr>
  );
}

function AddForm({ onClose }: { onClose: () => void }) {
  const { db, update } = useData();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(db.accounts[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(db.categories.find((c) => c.kind === "expense")?.id ?? "");
  const [purpose, setPurpose] = useState("");
  const kind = db.categories.find((c) => c.id === categoryId)?.kind;

  const save = () => {
    const raw = Number(amount.replace(",", ".").replace(/\s/g, ""));
    if (!raw) return;
    const signed = kind === "expense" ? -Math.abs(raw) : kind === "income" ? Math.abs(raw) : raw;
    update((d) => ({
      ...d,
      operations: [
        ...d.operations,
        { id: uid(), date, amount: signed, accountId, categoryId, counterparty: "", purpose, source: "manual", externalId: uid() },
      ],
    }));
    onClose();
  };

  return (
    <Card className="flex flex-wrap items-end gap-2 text-sm">
      <label className="flex flex-col">
        Дата
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1" />
      </label>
      <label className="flex flex-col">
        Сумма, ₽
        <input value={amount} onChange={(e) => setAmount(e.target.value)} className="w-32 rounded-md border border-slate-300 px-2 py-1" />
      </label>
      <label className="flex flex-col">
        Счёт
        <Select value={accountId} onChange={setAccountId} options={db.accounts.map((a) => ({ value: a.id, label: a.name }))} />
      </label>
      <label className="flex flex-col">
        Статья
        <Select value={categoryId} onChange={setCategoryId} options={db.categories.map((c) => ({ value: c.id, label: c.name }))} />
      </label>
      <label className="flex min-w-48 flex-1 flex-col">
        Комментарий
        <input value={purpose} onChange={(e) => setPurpose(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1" />
      </label>
      <Button onClick={save}>Сохранить</Button>
      <Button variant="ghost" onClick={onClose}>
        Отмена
      </Button>
      <div className="w-full text-xs text-slate-500">
        Знак ставится по статье: для расходов сумма запишется с минусом. Для перемещений укажите минус сами, если деньги уходят со счёта.
      </div>
    </Card>
  );
}
