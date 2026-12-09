"use client";

import { useState } from "react";
import { useData } from "@/components/DataProvider";
import { Button, Card, PageTitle, Select } from "@/components/ui";
import { guessBankMapping, mapBankRows, parse1C, type BankMapping } from "@/lib/import/bank";
import { guessMpMapping, MP_FIELDS, mapMpRows, type MpMapping } from "@/lib/import/marketplace";
import { applyRules } from "@/lib/import/rules";
import { decodeText, readTable, type RawTable } from "@/lib/import/table";
import type { Marketplace, MpRow, Operation } from "@/lib/types";
import { num } from "@/lib/utils";

type Kind = "bank" | "WB" | "Ozon";

export default function ImportPage() {
  const { db, update } = useData();
  const [kind, setKind] = useState<Kind>("bank");
  const [accountId, setAccountId] = useState(db.accounts.find((a) => a.kind === "bank")?.id ?? db.accounts[0]?.id ?? "");
  const [table, setTable] = useState<RawTable | null>(null);
  const [fileName, setFileName] = useState("");
  const [bankMap, setBankMap] = useState<BankMapping | null>(null);
  const [mpMap, setMpMap] = useState<MpMapping | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setTable(null);
    setBankMap(null);
    setMpMap(null);
    setFileName("");
  };

  const commitOps = (ops: Operation[], skipped: number) => {
    const known = new Set(db.operations.map((o) => o.externalId));
    const fresh = applyRules(
      ops.filter((o) => !known.has(o.externalId)),
      db.rules,
    );
    const autoAssigned = fresh.filter((o) => o.categoryId).length;
    update((d) => {
      const k = new Set(d.operations.map((o) => o.externalId));
      return { ...d, isDemo: false, operations: [...d.operations, ...fresh.filter((o) => !k.has(o.externalId))] };
    });
    setMessage(
      `Загружено операций: ${fresh.length}. Уже были в базе: ${ops.length - fresh.length}. Разнесено автоматически: ${autoAssigned}, вручную осталось: ${fresh.length - autoAssigned}.` +
        (skipped ? ` Пропущено строк без даты или суммы: ${skipped}.` : ""),
    );
    reset();
  };

  const commitMp = (rows: MpRow[], skipped: number) => {
    const known = new Set(db.mpRows.map((r) => r.externalId));
    const fresh = rows.filter((r) => !known.has(r.externalId));
    update((d) => {
      const k = new Set(d.mpRows.map((r) => r.externalId));
      return { ...d, isDemo: false, mpRows: [...d.mpRows, ...rows.filter((r) => !k.has(r.externalId))] };
    });
    const skus = new Set(db.products.map((p) => p.sku.toLowerCase()));
    const missing = new Set(fresh.filter((r) => r.sku && !skus.has(r.sku.toLowerCase())).map((r) => r.sku));
    setMessage(
      `Загружено строк отчёта: ${fresh.length}. Уже были в базе: ${rows.length - fresh.length}.` +
        (skipped ? ` Пропущено пустых строк: ${skipped}.` : "") +
        (missing.size ? ` Новых артикулов без себестоимости: ${missing.size} — добавьте её в «Справочниках».` : ""),
    );
    reset();
  };

  const onFile = async (file: File) => {
    setError(null);
    setMessage(null);
    try {
      setFileName(file.name);
      if (kind === "bank" && /\.txt$/i.test(file.name)) {
        const text = decodeText(await file.arrayBuffer());
        if (text.includes("1CClientBankExchange")) {
          commitOps(parse1C(text, accountId), 0);
          return;
        }
      }
      const t = await readTable(file);
      if (!t.rows.length) throw new Error("В файле не нашлось строк с данными");
      setTable(t);
      if (kind === "bank") setBankMap(guessBankMapping(t));
      else setMpMap(guessMpMapping(t));
    } catch (e) {
      setError(String((e as Error).message ?? e));
      reset();
    }
  };

  const colOptions = table
    ? [{ value: "-1", label: "— нет —" }, ...table.headers.map((h, i) => ({ value: String(i), label: h }))]
    : [];

  return (
    <div className="space-y-4">
      <PageTitle title="Импорт данных" />

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["bank", "Выписка банка"],
              ["WB", "Отчёт о реализации WB"],
              ["Ozon", "Отчёт о реализации Ozon"],
            ] as [Kind, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => {
                setKind(k);
                reset();
              }}
              className={`rounded-md px-3 py-1.5 text-sm ${kind === k ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-sm text-slate-600">
          {kind === "bank" ? (
            <>
              Выгрузите выписку из интернет-банка в Excel, CSV или в формате 1С (файл .txt). Повторная загрузка того же периода не создаст дублей.
            </>
          ) : kind === "WB" ? (
            <>
              Личный кабинет WB → Финансовые отчёты → детализация еженедельного отчёта → скачать Excel. Можно загружать отчёты по одному.
            </>
          ) : (
            <>Личный кабинет Ozon → Финансы → Документы → Отчёт о реализации (Excel). Колонки сверьте на следующем шаге.</>
          )}
        </div>

        {kind === "bank" && (
          <label className="flex items-center gap-2 text-sm">
            Счёт:
            <Select value={accountId} onChange={setAccountId} options={db.accounts.map((a) => ({ value: a.id, label: a.name }))} />
          </label>
        )}

        <input
          type="file"
          accept=".xlsx,.xls,.csv,.txt"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = "";
          }}
          className="block text-sm"
        />
        <div className="text-xs text-slate-500">
          Нет файла под рукой? Попробуйте примеры:{" "}
          <a className="underline" href="/samples/bank-sample.csv" download>
            выписка
          </a>
          ,{" "}
          <a className="underline" href="/samples/wb-sample.csv" download>
            отчёт WB
          </a>
          .
        </div>
        {error && <div className="text-sm text-red-600">{error}</div>}
        {message && <div className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">{message}</div>}
      </Card>

      {table && bankMap && (
        <Card className="space-y-3">
          <div className="font-medium">Сопоставьте колонки · {fileName}</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["date", "Дата"],
                ["amount", "Сумма со знаком (если одна колонка)"],
                ["credit", "Приход"],
                ["debit", "Расход"],
                ["counterparty", "Контрагент"],
                ["purpose", "Назначение платежа"],
              ] as [keyof BankMapping, string][]
            ).map(([f, label]) => (
              <label key={f} className="flex flex-col text-sm">
                {label}
                <Select value={String(bankMap[f])} onChange={(v) => setBankMap({ ...bankMap, [f]: Number(v) })} options={colOptions} />
              </label>
            ))}
          </div>
          <Preview
            rows={mapBankRows({ ...table, rows: table.rows.slice(0, 8) }, bankMap, accountId).ops.map((o) => [o.date, o.counterparty, o.purpose, num(o.amount)])}
            headers={["Дата", "Контрагент", "Назначение", "Сумма"]}
          />
          <div className="flex gap-2">
            <Button
              disabled={bankMap.date < 0 || (bankMap.amount < 0 && bankMap.credit < 0 && bankMap.debit < 0)}
              onClick={() => {
                const { ops, skipped } = mapBankRows(table, bankMap, accountId);
                commitOps(ops, skipped);
              }}
            >
              Загрузить {table.rows.length} строк
            </Button>
            <Button variant="ghost" onClick={reset}>
              Отмена
            </Button>
          </div>
        </Card>
      )}

      {table && mpMap && (
        <Card className="space-y-3">
          <div className="font-medium">Сопоставьте колонки · {fileName}</div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MP_FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col text-sm">
                {f.label}
                <Select value={String(mpMap[f.key])} onChange={(v) => setMpMap({ ...mpMap, [f.key]: Number(v) })} options={colOptions} />
              </label>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            Если нет колонки комиссии, она считается как «выручка − к перечислению». Строки с типом «Возврат» записываются с минусом.
          </div>
          <Preview
            rows={mapMpRows({ ...table, rows: table.rows.slice(0, 8) }, mpMap, kind as Marketplace).rows.map((r) => [
              r.date,
              r.sku,
              String(r.qty),
              num(r.revenue),
              num(r.commission),
              num(r.logistics),
              num(r.storage + r.penalties + r.otherFees),
            ])}
            headers={["Дата", "Артикул", "Кол-во", "Выручка", "Комиссия", "Логистика", "Прочие удерж."]}
          />
          <div className="flex gap-2">
            <Button
              disabled={mpMap.date < 0}
              onClick={() => {
                const { rows, skipped } = mapMpRows(table, mpMap, kind as Marketplace);
                commitMp(rows, skipped);
              }}
            >
              Загрузить {table.rows.length} строк
            </Button>
            <Button variant="ghost" onClick={reset}>
              Отмена
            </Button>
          </div>
        </Card>
      )}

      <Card className="text-sm text-slate-600">
        <div className="mb-1 font-medium text-slate-900">Загружено сейчас</div>
        Операций по счетам: {db.operations.length} · строк отчётов WB: {db.mpRows.filter((r) => r.marketplace === "WB").length} · строк отчётов Ozon:{" "}
        {db.mpRows.filter((r) => r.marketplace === "Ozon").length}
      </Card>
    </div>
  );
}

function Preview({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <div className="mb-1 text-xs text-slate-500">Как прочитались первые строки:</div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-slate-500">
            {headers.map((h) => (
              <th key={h} className="px-2 py-1 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-slate-100">
              {r.map((c, j) => (
                <td key={j} className="max-w-72 truncate px-2 py-1">
                  {c}
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td className="px-2 py-2 text-amber-700" colSpan={headers.length}>
                Ни одна строка не прочиталась — проверьте колонку даты и суммы.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
