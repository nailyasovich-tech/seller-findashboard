import { defaultAccounts, defaultCategories, defaultRules } from "./defaults";
import type { Db, Marketplace, MpRow, Operation, Product } from "./types";

// Детерминированный генератор, чтобы демо-цифры не прыгали при перезагрузке.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const products: Product[] = [
  { sku: "PLD-GREY-150", name: "Плед флисовый серый 150×200", cost: 410 },
  { sku: "PLD-BEIGE-200", name: "Плед вязаный бежевый 200×220", cost: 880 },
  { sku: "PIL-SET-2", name: "Набор подушек 50×70, 2 шт", cost: 520 },
  { sku: "TWL-SET-3", name: "Набор полотенец махровых, 3 шт", cost: 470 },
  { sku: "CRT-LIN-2", name: "Шторы льняные 2×140×260", cost: 1100 },
  { sku: "BOX-ORG-6", name: "Органайзеры для хранения, 6 шт", cost: 290 },
];
const price: Record<string, number> = {
  "PLD-GREY-150": 1390,
  "PLD-BEIGE-200": 2990,
  "PIL-SET-2": 1790,
  "TWL-SET-3": 1590,
  "CRT-LIN-2": 3690,
  "BOX-ORG-6": 990,
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const minDate = (a: Date, b: Date) => (a < b ? a : b);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

export function buildDemoDb(endMonth = "2026-11"): Db {
  const rand = rng(42);
  const [ey, em] = endMonth.split("-").map(Number);
  const start = new Date(Date.UTC(ey, em - 12, 1));
  const end = new Date(Date.UTC(ey, em, 0));

  const accounts = defaultAccounts.map((a) =>
    a.id === "a-bank" ? { ...a, openingBalance: 1200000 } : { ...a, openingBalance: 20000 },
  );
  const mpRows: MpRow[] = [];
  const operations: Operation[] = [];
  let n = 0;
  const op = (date: Date, amount: number, accountId: string, categoryId: string | null, counterparty: string, purpose: string) =>
    operations.push({
      id: `op${++n}`,
      date: iso(date),
      amount: Math.round(amount),
      accountId,
      categoryId,
      counterparty,
      purpose,
      source: "demo",
      externalId: `demo-${n}`,
    });

  // Недели: продажи на МП и еженедельная выплата.
  let week = 0;
  for (let d = new Date(start); d <= end; d = addDays(d, 7), week++) {
    const growth = 1 + week * 0.012; // плавный рост
    const season = 1 + 0.35 * Math.max(0, Math.cos(((d.getUTCMonth() - 11) / 12) * 2 * Math.PI)); // пик зимой
    for (const mp of ["WB", "Ozon"] as Marketplace[]) {
      const share = mp === "WB" ? 1 : 0.55;
      let payout = 0;
      for (const p of products) {
        const qty = Math.round((6 + rand() * 10) * growth * season * share);
        const ret = Math.round(qty * (0.04 + rand() * 0.06));
        const pr = price[p.sku] * (0.9 + rand() * 0.15);
        const revenue = qty * pr;
        const commission = revenue * (mp === "WB" ? 0.245 : 0.21);
        const logistics = qty * (mp === "WB" ? 78 : 92) + ret * 50;
        const storage = qty * 9 * (1 + rand());
        const penalties = rand() < 0.05 ? 500 + rand() * 1500 : 0;
        const ads = revenue * (0.04 + rand() * 0.04);
        const rowPayout = revenue - commission - logistics - storage - penalties - ads;
        payout += rowPayout - ret * pr;
        mpRows.push({
          id: `mp${mpRows.length + 1}`,
          marketplace: mp,
          date: iso(minDate(addDays(d, Math.floor(rand() * 6)), end)),
          sku: p.sku,
          qty,
          revenue: Math.round(revenue),
          commission: Math.round(commission),
          logistics: Math.round(logistics),
          storage: Math.round(storage),
          penalties: Math.round(penalties),
          ads: Math.round(ads),
          otherFees: 0,
          payout: Math.round(rowPayout),
          externalId: `demo-${mp}-${week}-${p.sku}`,
        });
        if (ret > 0) {
          mpRows.push({
            id: `mp${mpRows.length + 1}`,
            marketplace: mp,
            date: iso(minDate(addDays(d, 6), end)),
            sku: p.sku,
            qty: -ret,
            revenue: -Math.round(ret * pr),
            commission: -Math.round(ret * pr * (mp === "WB" ? 0.245 : 0.21)),
            logistics: 0,
            storage: 0,
            penalties: 0,
            ads: 0,
            otherFees: 0,
            payout: -Math.round(ret * pr),
            externalId: `demo-${mp}-${week}-${p.sku}-ret`,
          });
        }
      }
      const payDay = addDays(d, mp === "WB" ? 8 : 10);
      if (payDay <= end)
        op(payDay, payout, "a-bank", null, mp === "WB" ? 'ООО "РВБ"' : 'ООО "Интернет Решения"', `Оплата по отчёту о реализации №${1000 + week}`);
    }
  }

  // Себестоимость продаж по месяцам — от неё считаем закупки товара.
  const costBySku = new Map(products.map((p) => [p.sku, p.cost]));
  const cogsByMonth = new Map<string, number>();
  for (const r of mpRows) {
    const k = r.date.slice(0, 7);
    cogsByMonth.set(k, (cogsByMonth.get(k) ?? 0) + r.qty * (costBySku.get(r.sku) ?? 0));
  }

  // Ежемесячные расходы.
  for (let m = 0; m < 12; m++) {
    const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1));
    const f = (day: number) => addDays(first, day - 1);
    const scale = 1 + m * 0.05;
    op(f(3), -95000, "a-bank", null, 'ООО "Склад-Сервис"', "Аренда склада за месяц");
    const cogs = cogsByMonth.get(iso(first).slice(0, 7)) ?? 0;
    op(f(5), -110000 * scale, "a-bank", null, "Сотрудники", "Перечисление заработной платы");
    op(f(20), -70000 * scale, "a-bank", null, "Сотрудники", "Перечисление заработной платы");
    op(f(12), -(cogs * 0.06 + rand() * 10000), "a-bank", null, 'ООО "ФФ Логистик"', "Услуги фулфилмента");
    op(f(8), -cogs * (0.88 + rand() * 0.1), "a-bank", null, 'ООО "Текстиль Опт"', "Оплата за товар по счёту");
    op(f(15), -(25000 + rand() * 20000), "a-bank", null, "ИП Таргетов", "Реклама у блогеров");
    op(f(1), -(14000 + rand() * 4000), "a-bank", null, "Сервисы", "Подписка на сервисы аналитики");
    op(f(28), -(2500 + rand() * 1500), "a-bank", null, "Банк", "Комиссия банка за обслуживание");
    op(f(18), -(3000 + rand() * 5000), "a-cash", null, "", "Хозтовары, упаковочный материал");
    if (rand() < 0.5) op(f(22), 90000 + rand() * 120000, "a-bank", null, 'ООО "Дом и Уют"', "Оплата по договору поставки (опт)");
    op(f(25), -(cogs * 0.12), "a-bank", null, "УФК", "Налог УСН, авансовый платёж");
    if (m % 3 === 2) op(f(27), -120000, "a-bank", null, "Собственник", "Перевод на личную карту");
  }

  // Автоматическая разноска по правилам, как при реальном импорте.
  for (const o of operations) {
    const text = `${o.counterparty} ${o.purpose}`.toLowerCase();
    const rule = defaultRules.find((r) => text.includes(r.contains));
    if (rule) o.categoryId = rule.categoryId;
  }
  for (const o of operations) {
    if (o.categoryId) continue;
    if (o.purpose.includes("блогер")) o.categoryId = "c-ads-ext";
    else if (o.purpose.includes("Подписка")) o.categoryId = "c-services";
    else if (o.purpose.includes("опт")) o.categoryId = "c-sales-opt";
    else if (o.purpose.includes("личную карту")) o.categoryId = "c-owner-out";
    // хозтовары оставляем неразнесёнными — пример ручной работы
  }

  return {
    isDemo: true,
    accounts,
    categories: defaultCategories,
    rules: defaultRules,
    products,
    operations: operations.sort((a, b) => a.date.localeCompare(b.date)),
    mpRows,
  };
}
