// Основные сущности учёта.

export type AccountKind = "bank" | "cash" | "marketplace";

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  openingBalance: number; // остаток на дату начала учёта, ₽
}

// Тип статьи ДДС:
// income / expense — реальные доходы и расходы бизнеса;
// transfer — перемещения (выплата WB на счёт, перевод между счетами, вклад/изъятие собственника).
export type CategoryKind = "income" | "expense" | "transfer";

// Куда статья попадает в P&L. "none" — не попадает (например, закупка товара:
// в P&L она учитывается через себестоимость проданного, а не в момент оплаты).
export type PnlGroup = "revenue" | "opex" | "tax" | "ads" | "none";

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  pnlGroup: PnlGroup;
}

export interface Operation {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // + приход, − расход, ₽
  accountId: string;
  categoryId: string | null; // null — не разнесено
  counterparty: string;
  purpose: string;
  source: string; // "bank-import" | "manual" | "demo" | ...
  externalId: string; // ключ для защиты от дублей при повторном импорте
}

export interface Product {
  sku: string; // артикул продавца
  name: string;
  cost: number; // себестоимость единицы, ₽
}

export type Marketplace = "WB" | "Ozon";

// Одна строка отчёта о реализации маркетплейса, приведённая к общему виду.
export interface MpRow {
  id: string;
  marketplace: Marketplace;
  date: string; // YYYY-MM-DD
  sku: string;
  qty: number; // + продажа, − возврат
  revenue: number; // выручка по цене продажи (− для возврата)
  commission: number; // комиссия маркетплейса (положительное число = расход)
  logistics: number;
  storage: number;
  penalties: number;
  ads: number;
  otherFees: number;
  payout: number; // к перечислению продавцу
  externalId: string;
}

export interface Rule {
  id: string;
  contains: string; // подстрока в назначении или контрагенте (без учёта регистра)
  categoryId: string;
}

export interface Db {
  accounts: Account[];
  categories: Category[];
  operations: Operation[];
  products: Product[];
  mpRows: MpRow[];
  rules: Rule[];
  isDemo?: boolean;
}

export const emptyDb = (): Db => ({
  accounts: [],
  categories: [],
  operations: [],
  products: [],
  mpRows: [],
  rules: [],
});
