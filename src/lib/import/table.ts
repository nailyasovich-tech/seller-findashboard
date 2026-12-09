import * as XLSX from "xlsx";

export interface RawTable {
  headers: string[];
  rows: unknown[][];
}

// Читает Excel/CSV и находит строку заголовков (первая строка, где заполнено
// не меньше трёх текстовых ячеек и есть слово «дата»).
export async function readTable(file: File): Promise<RawTable> {
  const buf = await file.arrayBuffer();
  let wb: XLSX.WorkBook;
  if (/\.csv$/i.test(file.name)) {
    wb = XLSX.read(decodeText(buf), { type: "string", raw: true }); // raw: значения как текст, даты и числа разбираем сами
  } else {
    wb = XLSX.read(buf, { type: "array", cellDates: true });
  }
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const all = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });

  let headerIdx = all.findIndex((r) => {
    const texts = r.filter((c) => typeof c === "string" && c.trim());
    return texts.length >= 3 && texts.some((c) => /дата/i.test(String(c)));
  });
  if (headerIdx < 0) headerIdx = 0;

  const headers = (all[headerIdx] ?? []).map((h, i) => String(h ?? "").replace(/\s+/g, " ").trim() || `Колонка ${i + 1}`);
  const rows = all.slice(headerIdx + 1).filter((r) => r.some((c) => c !== "" && c != null));
  return { headers, rows };
}

// Текст: сначала UTF-8, при «кракозябрах» — windows-1251 (типично для банков и 1С).
export function decodeText(buf: ArrayBuffer): string {
  const utf = new TextDecoder("utf-8").decode(buf);
  if (!utf.includes("�")) return utf;
  return new TextDecoder("windows-1251").decode(buf);
}

// Подбирает колонку по ключевым словам (первое совпадение по порядку слов).
export function guessColumn(headers: string[], keywords: string[], exclude: string[] = []): number {
  const low = headers.map((h) => h.toLowerCase());
  for (const k of keywords) {
    const i = low.findIndex((h) => h.includes(k) && !exclude.some((e) => h.includes(e)));
    if (i >= 0) return i;
  }
  return -1;
}
