import type { Operation } from "../types";
import { parseDate, parseNum, uid } from "../utils";
import { makeKeyer } from "./rules";
import { guessColumn, type RawTable } from "./table";

export interface BankMapping {
  date: number;
  amount: number; // одна колонка со знаком; -1 если используются приход/расход
  credit: number; // приход
  debit: number; // расход
  counterparty: number;
  purpose: number;
}

export function guessBankMapping(t: RawTable): BankMapping {
  const h = t.headers;
  return {
    date: guessColumn(h, ["дата операции", "дата проводки", "дата"]),
    amount: guessColumn(h, ["сумма операции", "сумма в валюте счета", "сумма"], ["дебет", "кредит", "приход", "расход", "списан", "поступ"]),
    credit: guessColumn(h, ["приход", "поступление", "кредит", "зачислен"]),
    debit: guessColumn(h, ["расход", "списание", "дебет", "списан"]),
    counterparty: guessColumn(h, ["контрагент", "наименование получателя", "корреспондент", "получатель", "плательщик"], ["инн", "счет", "счёт", "бик", "банк"]),
    purpose: guessColumn(h, ["назначение", "описание", "комментарий"]),
  };
}

export function mapBankRows(t: RawTable, m: BankMapping, accountId: string): { ops: Operation[]; skipped: number } {
  const key = makeKeyer();
  const ops: Operation[] = [];
  let skipped = 0;
  for (const r of t.rows) {
    const date = parseDate(r[m.date]);
    let amount = 0;
    if (m.amount >= 0) amount = parseNum(r[m.amount]);
    else amount = Math.abs(parseNum(r[m.credit])) - Math.abs(parseNum(r[m.debit]));
    if (!date || !amount) {
      skipped++;
      continue;
    }
    const counterparty = m.counterparty >= 0 ? String(r[m.counterparty] ?? "").trim() : "";
    const purpose = m.purpose >= 0 ? String(r[m.purpose] ?? "").trim() : "";
    ops.push({
      id: uid(),
      date,
      amount: Math.round(amount * 100) / 100,
      accountId,
      categoryId: null,
      counterparty,
      purpose,
      source: "bank-import",
      externalId: key(`bank|${accountId}|${date}|${amount}|${counterparty}|${purpose}`),
    });
  }
  return { ops, skipped };
}

// Формат обмена с 1С (1CClientBankExchange), который выгружают почти все банки.
export function parse1C(text: string, accountId: string): Operation[] {
  const own = text.match(/^РасчСчет=(\d+)/m)?.[1];
  const docs = text.split(/^СекцияДокумент=/m).slice(1);
  const key = makeKeyer();
  const ops: Operation[] = [];
  for (const d of docs) {
    const body = d.split(/^КонецДокумента/m)[0];
    const f: Record<string, string> = {};
    for (const line of body.split(/\r?\n/)) {
      const i = line.indexOf("=");
      if (i > 0) f[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    const date = parseDate(f["ДатаСписано"] || f["ДатаПоступило"] || f["Дата"]);
    const sum = parseNum(f["Сумма"]);
    if (!date || !sum) continue;
    const outgoing = own ? f["ПлательщикСчет"] === own : Boolean(f["ДатаСписано"]);
    const counterparty = outgoing ? f["Получатель1"] || f["Получатель"] || "" : f["Плательщик1"] || f["Плательщик"] || "";
    const purpose = f["НазначениеПлатежа"] || "";
    const amount = outgoing ? -sum : sum;
    ops.push({
      id: uid(),
      date,
      amount,
      accountId,
      categoryId: null,
      counterparty: counterparty.replace(/^ИНН \d+ /, ""),
      purpose,
      source: "bank-import",
      externalId: key(`bank|${accountId}|${date}|${amount}|${f["Номер"] ?? ""}|${purpose}`),
    });
  }
  return ops;
}
