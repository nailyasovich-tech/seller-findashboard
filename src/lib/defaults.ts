import type { Account, Category, Rule } from "./types";

// Стандартный набор статей для селлера. Можно менять в «Справочниках».
export const defaultCategories: Category[] = [
  { id: "c-sales-opt", name: "Продажи опт", kind: "income", pnlGroup: "revenue" },
  { id: "c-other-income", name: "Прочие поступления", kind: "income", pnlGroup: "none" },

  { id: "c-goods", name: "Закупка товара", kind: "expense", pnlGroup: "none" },
  { id: "c-ff", name: "Фулфилмент и упаковка", kind: "expense", pnlGroup: "opex" },
  { id: "c-salary", name: "Зарплата", kind: "expense", pnlGroup: "opex" },
  { id: "c-rent", name: "Аренда", kind: "expense", pnlGroup: "opex" },
  { id: "c-ads-ext", name: "Внешняя реклама", kind: "expense", pnlGroup: "ads" },
  { id: "c-services", name: "Сервисы и подписки", kind: "expense", pnlGroup: "opex" },
  { id: "c-bank", name: "Банковские комиссии", kind: "expense", pnlGroup: "opex" },
  { id: "c-tax", name: "Налоги", kind: "expense", pnlGroup: "tax" },
  { id: "c-other-exp", name: "Прочие расходы", kind: "expense", pnlGroup: "opex" },

  { id: "c-payout-wb", name: "Выплата от WB", kind: "transfer", pnlGroup: "none" },
  { id: "c-payout-ozon", name: "Выплата от Ozon", kind: "transfer", pnlGroup: "none" },
  { id: "c-internal", name: "Перевод между счетами", kind: "transfer", pnlGroup: "none" },
  { id: "c-owner-in", name: "Вложения собственника", kind: "transfer", pnlGroup: "none" },
  { id: "c-owner-out", name: "Дивиденды / вывод собственнику", kind: "transfer", pnlGroup: "none" },
];

export const defaultAccounts: Account[] = [
  { id: "a-bank", name: "Расчётный счёт", kind: "bank", openingBalance: 0 },
  { id: "a-cash", name: "Касса", kind: "cash", openingBalance: 0 },
];

export const defaultRules: Rule[] = [
  { id: "r1", contains: "вайлдберриз", categoryId: "c-payout-wb" },
  { id: "r2", contains: "wildberries", categoryId: "c-payout-wb" },
  { id: "r3", contains: "рвб", categoryId: "c-payout-wb" },
  { id: "r4", contains: "интернет решения", categoryId: "c-payout-ozon" },
  { id: "r5", contains: "ozon", categoryId: "c-payout-ozon" },
  { id: "r6", contains: "аренд", categoryId: "c-rent" },
  { id: "r7", contains: "заработн", categoryId: "c-salary" },
  { id: "r8", contains: "зарплат", categoryId: "c-salary" },
  { id: "r9", contains: "комиссия банка", categoryId: "c-bank" },
  { id: "r10", contains: "налог", categoryId: "c-tax" },
  { id: "r11", contains: "усн", categoryId: "c-tax" },
  { id: "r12", contains: "фулфилмент", categoryId: "c-ff" },
  { id: "r13", contains: "за товар", categoryId: "c-goods" },
];
