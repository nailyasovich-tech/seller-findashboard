import type { Category, Db, Marketplace } from "./types";
import { monthOf, monthRange } from "./utils";

export function allMonths(db: Db): string[] {
  const dates = [...db.operations.map((o) => o.date), ...db.mpRows.map((r) => r.date)].sort();
  if (!dates.length) return [];
  return monthRange(monthOf(dates[0]), monthOf(dates[dates.length - 1]));
}

// ---------- ДДС ----------

export interface DdsRow {
  key: string;
  name: string;
  values: Record<string, number>;
  total: number;
}

export interface DdsSection {
  kind: "income" | "expense" | "transfer";
  title: string;
  rows: DdsRow[];
  totals: Record<string, number>;
  total: number;
}

export interface DdsReport {
  months: string[];
  sections: DdsSection[];
  net: Record<string, number>;
  netTotal: number;
  balances: { accountId: string; name: string; values: Record<string, number> }[];
  balanceTotal: Record<string, number>;
}

const UNCATEGORIZED = "__none__";

export function buildDds(db: Db, months: string[], accountId?: string): DdsReport {
  const ops = db.operations.filter((o) => !accountId || o.accountId === accountId);
  const catById = new Map(db.categories.map((c) => [c.id, c]));

  const kindOf = (catId: string | null, amount: number): Category["kind"] => {
    const c = catId ? catById.get(catId) : undefined;
    if (c) return c.kind;
    return amount >= 0 ? "income" : "expense";
  };

  const sectionsMeta: { kind: DdsSection["kind"]; title: string }[] = [
    { kind: "income", title: "Поступления" },
    { kind: "expense", title: "Выплаты" },
    { kind: "transfer", title: "Перемещения и собственник" },
  ];

  const sections: DdsSection[] = sectionsMeta.map(({ kind, title }) => {
    const rowsMap = new Map<string, DdsRow>();
    for (const o of ops) {
      if (kindOf(o.categoryId, o.amount) !== kind) continue;
      const m = monthOf(o.date);
      if (!months.includes(m)) continue;
      const key = o.categoryId ?? UNCATEGORIZED;
      const name = o.categoryId ? catById.get(o.categoryId)?.name ?? "?" : "Не разнесено";
      const row = rowsMap.get(key) ?? { key, name, values: {}, total: 0 };
      row.values[m] = (row.values[m] ?? 0) + o.amount;
      row.total += o.amount;
      rowsMap.set(key, row);
    }
    const rows = [...rowsMap.values()].sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
    const totals: Record<string, number> = {};
    for (const m of months) totals[m] = rows.reduce((s, r) => s + (r.values[m] ?? 0), 0);
    return { kind, title, rows, totals, total: rows.reduce((s, r) => s + r.total, 0) };
  });

  const net: Record<string, number> = {};
  for (const m of months) net[m] = sections.reduce((s, sec) => s + sec.totals[m], 0);
  const netTotal = months.reduce((s, m) => s + net[m], 0);

  // Остатки на конец месяца — считаем по всем операциям до конца месяца.
  const accounts = db.accounts.filter((a) => !accountId || a.id === accountId);
  const balances = accounts.map((a) => {
    const values: Record<string, number> = {};
    for (const m of months) {
      values[m] =
        a.openingBalance +
        db.operations
          .filter((o) => o.accountId === a.id && monthOf(o.date) <= m)
          .reduce((s, o) => s + o.amount, 0);
    }
    return { accountId: a.id, name: a.name, values };
  });
  const balanceTotal: Record<string, number> = {};
  for (const m of months) balanceTotal[m] = balances.reduce((s, b) => s + b.values[m], 0);

  return { months, sections, net, netTotal, balances, balanceTotal };
}

// ---------- P&L ----------

export const PNL_LINES = [
  { key: "revenueMp", label: "Выручка маркетплейсов", level: 0 },
  { key: "returns", label: "в т.ч. возвраты", level: 1 },
  { key: "revenueOther", label: "Прочая выручка (опт)", level: 0 },
  { key: "revenue", label: "Выручка итого", level: 0, bold: true },
  { key: "commission", label: "Комиссия МП", level: 1 },
  { key: "logistics", label: "Логистика МП", level: 1 },
  { key: "storage", label: "Хранение", level: 1 },
  { key: "penalties", label: "Штрафы и удержания", level: 1 },
  { key: "otherFees", label: "Прочие услуги МП", level: 1 },
  { key: "cogs", label: "Себестоимость проданного", level: 1 },
  { key: "margin", label: "Маржинальная прибыль", level: 0, bold: true },
  { key: "ads", label: "Реклама (МП + внешняя)", level: 1 },
  { key: "opex", label: "Операционные расходы", level: 1 },
  { key: "ebitda", label: "Операционная прибыль", level: 0, bold: true },
  { key: "tax", label: "Налоги", level: 1 },
  { key: "net", label: "Чистая прибыль", level: 0, bold: true },
] as const;

export type PnlKey = (typeof PNL_LINES)[number]["key"];
export type PnlMonth = Record<PnlKey, number>;

const zero = (): PnlMonth =>
  Object.fromEntries(PNL_LINES.map((l) => [l.key, 0])) as PnlMonth;

export function buildPnl(db: Db, months: string[], marketplace?: Marketplace) {
  const costBySku = new Map(db.products.map((p) => [p.sku.toLowerCase(), p.cost]));
  const catById = new Map(db.categories.map((c) => [c.id, c]));
  const byMonth: Record<string, PnlMonth> = {};
  for (const m of months) byMonth[m] = zero();

  const missingCost = new Set<string>();

  for (const r of db.mpRows) {
    if (marketplace && r.marketplace !== marketplace) continue;
    const p = byMonth[monthOf(r.date)];
    if (!p) continue;
    p.revenueMp += r.revenue;
    if (r.revenue < 0) p.returns += r.revenue;
    p.commission -= r.commission;
    p.logistics -= r.logistics;
    p.storage -= r.storage;
    p.penalties -= r.penalties;
    p.otherFees -= r.otherFees;
    p.ads -= r.ads;
    if (r.qty !== 0) {
      const cost = costBySku.get(r.sku.toLowerCase());
      if (cost == null) missingCost.add(r.sku);
      else p.cogs -= r.qty * cost;
    }
  }

  // Операции из ДДС, которые попадают в P&L (только для общего отчёта, без фильтра по МП).
  if (!marketplace) {
    for (const o of db.operations) {
      const c = o.categoryId ? catById.get(o.categoryId) : undefined;
      if (!c) continue;
      const p = byMonth[monthOf(o.date)];
      if (!p) continue;
      if (c.pnlGroup === "revenue") p.revenueOther += o.amount;
      else if (c.pnlGroup === "opex") p.opex += o.amount;
      else if (c.pnlGroup === "ads") p.ads += o.amount;
      else if (c.pnlGroup === "tax") p.tax += o.amount;
    }
  }

  for (const m of months) {
    const p = byMonth[m];
    p.revenue = p.revenueMp + p.revenueOther;
    p.margin = p.revenue + p.commission + p.logistics + p.storage + p.penalties + p.otherFees + p.cogs;
    p.ebitda = p.margin + p.ads + p.opex;
    p.net = p.ebitda + p.tax;
  }

  const total = zero();
  for (const m of months) for (const l of PNL_LINES) total[l.key] += byMonth[m][l.key];

  return { months, byMonth, total, missingCost: [...missingCost] };
}

