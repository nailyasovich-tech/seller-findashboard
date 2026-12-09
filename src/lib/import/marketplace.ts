import type { Marketplace, MpRow } from "../types";
import { parseDate, parseNum, uid } from "../utils";
import { makeKeyer } from "./rules";
import { guessColumn, type RawTable } from "./table";

export const MP_FIELDS = [
  { key: "date", label: "Дата", required: true },
  { key: "sku", label: "Артикул продавца", required: false },
  { key: "qty", label: "Количество", required: false },
  { key: "revenue", label: "Выручка (цена продажи)", required: false },
  { key: "payout", label: "К перечислению продавцу", required: false },
  { key: "commission", label: "Комиссия", required: false },
  { key: "logistics", label: "Логистика / доставка", required: false },
  { key: "storage", label: "Хранение", required: false },
  { key: "penalties", label: "Штрафы", required: false },
  { key: "ads", label: "Реклама / продвижение", required: false },
  { key: "otherFees", label: "Прочие удержания", required: false },
  { key: "docType", label: "Тип документа (продажа/возврат)", required: false },
] as const;

export type MpField = (typeof MP_FIELDS)[number]["key"];
export type MpMapping = Record<MpField, number>;

// Подсказки под названия колонок отчётов о реализации WB и Ozon.
// Если колонка не угадалась — её можно выбрать вручную на экране импорта.
export function guessMpMapping(t: RawTable): MpMapping {
  const h = t.headers;
  return {
    date: guessColumn(h, ["дата продажи", "дата операции", "дата начисления", "дата"], ["заказ", "поставк"]),
    sku: guessColumn(h, ["артикул поставщика", "артикул продавца", "артикул", "offer id", "sku"], ["wb", "ozon sku"]),
    qty: guessColumn(h, ["кол-во", "количество"], ["возврат", "доставок"]),
    revenue: guessColumn(h, ["вайлдберриз реализовал товар", "реализовано на сумму", "сумма реализации", "реализ", "выручка", "цена реализации"], ["перечисл", "комисс"]),
    payout: guessColumn(h, ["к перечислению продавцу", "к перечислению", "итого к начислению", "к начислению"]),
    commission: guessColumn(h, ["вознаграждение вайлдберриз", "комиссия", "вознаграждение"], ["эквайр", "%"]),
    logistics: guessColumn(h, ["услуги по доставке", "логистика", "доставка покупателю"]),
    storage: guessColumn(h, ["хранение"]),
    penalties: guessColumn(h, ["общая сумма штрафов", "штраф"]),
    ads: guessColumn(h, ["реклам", "продвижение"]),
    otherFees: guessColumn(h, ["удержания", "платная приемка", "приемка"]),
    docType: guessColumn(h, ["тип документа", "обоснование для оплаты", "тип операции", "тип начисления"]),
  };
}

export function mapMpRows(t: RawTable, m: MpMapping, marketplace: Marketplace): { rows: MpRow[]; skipped: number } {
  const key = makeKeyer();
  const rows: MpRow[] = [];
  let skipped = 0;
  const get = (r: unknown[], f: MpField) => (m[f] >= 0 ? parseNum(r[m[f]]) : 0);

  for (const r of t.rows) {
    const date = parseDate(r[m.date]);
    if (!date) {
      skipped++;
      continue;
    }
    const docType = m.docType >= 0 ? String(r[m.docType] ?? "").toLowerCase() : "";
    const isReturn = docType.includes("возврат");
    const sign = isReturn ? -1 : 1;

    let qty = Math.abs(get(r, "qty")) * sign;
    const revenue = Math.abs(get(r, "revenue")) * sign;
    const payout = get(r, "payout") * (isReturn && get(r, "payout") > 0 ? -1 : 1);
    let commission = Math.abs(get(r, "commission")) * sign;
    // Если колонки комиссии нет — считаем её как выручка минус «к перечислению».
    if (m.commission < 0 && m.revenue >= 0 && m.payout >= 0 && revenue !== 0) commission = Math.round((revenue - payout) * 100) / 100;
    // Строки без выручки (логистика, хранение, штрафы) не должны давать количество проданного.
    if (revenue === 0) qty = 0;

    const row: MpRow = {
      id: uid(),
      marketplace,
      date,
      sku: m.sku >= 0 ? String(r[m.sku] ?? "").trim() : "",
      qty,
      revenue,
      commission,
      logistics: Math.abs(get(r, "logistics")),
      storage: Math.abs(get(r, "storage")),
      penalties: Math.abs(get(r, "penalties")),
      ads: Math.abs(get(r, "ads")),
      otherFees: Math.abs(get(r, "otherFees")),
      payout,
      externalId: "",
    };
    if (!row.revenue && !row.commission && !row.logistics && !row.storage && !row.penalties && !row.ads && !row.otherFees) {
      skipped++;
      continue;
    }
    row.externalId = key(
      `${marketplace}|${date}|${row.sku}|${row.qty}|${row.revenue}|${row.commission}|${row.logistics}|${row.storage}|${row.penalties}|${row.ads}|${row.otherFees}|${docType}`,
    );
    rows.push(row);
  }
  return { rows, skipped };
}
