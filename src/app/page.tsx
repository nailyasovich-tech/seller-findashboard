"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useData } from "@/components/DataProvider";
import { Card, Empty, PageTitle } from "@/components/ui";
import { allMonths, buildDds, buildPnl } from "@/lib/reports";
import { monthLabel, pct, rub } from "@/lib/utils";

export default function SummaryPage() {
  const { db } = useData();
  const months = useMemo(() => allMonths(db).slice(-12), [db]);
  const pnl = useMemo(() => buildPnl(db, months), [db, months]);
  const dds = useMemo(() => buildDds(db, months), [db, months]);
  const wb = useMemo(() => buildPnl(db, months, "WB"), [db, months]);
  const ozon = useMemo(() => buildPnl(db, months, "Ozon"), [db, months]);

  if (!months.length)
    return (
      <Empty>
        Данных пока нет. Начните с <Link href="/import" className="underline">импорта выписки и отчётов</Link>.
      </Empty>
    );

  const cur = months[months.length - 1];
  const prev = months[months.length - 2];
  const p = pnl.byMonth[cur];
  const pp = prev ? pnl.byMonth[prev] : undefined;
  const unassigned = db.operations.filter((o) => !o.categoryId).length;

  const kpis = [
    { label: "Выручка", value: p.revenue, prev: pp?.revenue, fmt: rub },
    { label: "Чистая прибыль", value: p.net, prev: pp?.net, fmt: rub },
    { label: "Рентабельность", value: p.revenue ? p.net / p.revenue : 0, prev: pp && pp.revenue ? pp.net / pp.revenue : undefined, fmt: pct, isPct: true },
    { label: "Деньги на счетах", value: dds.balanceTotal[cur], prev: prev ? dds.balanceTotal[prev] : undefined, fmt: rub },
    { label: "Денежный поток за месяц", value: dds.net[cur], prev: prev ? dds.net[prev] : undefined, fmt: rub },
  ];

  const chart = months.map((m) => ({
    month: monthLabel(m),
    "Выручка": Math.round(pnl.byMonth[m].revenue),
    "Чистая прибыль": Math.round(pnl.byMonth[m].net),
  }));

  const mpSplit = [
    { name: "Wildberries", r: wb.byMonth[cur] },
    { name: "Ozon", r: ozon.byMonth[cur] },
  ];

  return (
    <div className="space-y-4">
      <PageTitle title={`Итоги месяца · ${monthLabel(cur)}`} />

      {unassigned > 0 && (
        <Card className="bg-amber-50 text-sm text-amber-900 ring-amber-200">
          {unassigned} операций не разнесены по статьям — отчёты неполные.{" "}
          <Link href="/operations?filter=none" className="underline">
            Разнести
          </Link>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map((k) => {
          const delta = k.prev == null ? null : k.isPct ? k.value - k.prev : k.prev ? (k.value - k.prev) / Math.abs(k.prev) : null;
          return (
            <Card key={k.label}>
              <div className="text-xs text-slate-500">{k.label}</div>
              <div className={`mt-1 text-xl font-semibold ${k.value < 0 ? "text-red-600" : ""}`}>{k.fmt(k.value)}</div>
              {delta != null && (
                <div className={`mt-1 text-xs ${delta >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                  {delta >= 0 ? "▲" : "▼"} {k.isPct ? `${(Math.abs(delta) * 100).toFixed(1).replace(".", ",")} п.п.` : pct(Math.abs(delta))} к прошлому месяцу
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Card>
        <div className="mb-2 text-sm text-slate-500">Выручка и чистая прибыль по месяцам</div>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={chart} margin={{ left: 10, right: 10 }}>
              <CartesianGrid stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={(v) => `${(v / 1e6).toFixed(1)}м`} tick={{ fontSize: 12 }} width={45} />
              <Tooltip formatter={(v) => rub(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="Выручка" fill="#94a3b8" radius={[3, 3, 0, 0]} />
              <Bar isAnimationActive={false} dataKey="Чистая прибыль" fill="#0f172a" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="overflow-x-auto">
        <div className="mb-2 text-sm text-slate-500">Маркетплейсы за {monthLabel(cur)}</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-500">
              <th className="py-1 text-left font-medium">Площадка</th>
              <th className="num py-1 font-medium">Выручка</th>
              <th className="num py-1 font-medium">Удержания МП</th>
              <th className="num py-1 font-medium">Реклама</th>
              <th className="num py-1 font-medium">Себестоимость</th>
              <th className="num py-1 font-medium">Прибыль после рекламы</th>
              <th className="num py-1 font-medium">Маржа</th>
            </tr>
          </thead>
          <tbody>
            {mpSplit.map(({ name, r }) => {
              const fees = r.commission + r.logistics + r.storage + r.penalties + r.otherFees;
              const contrib = r.margin + r.ads;
              return (
                <tr key={name} className="border-t border-slate-100">
                  <td className="py-1.5">{name}</td>
                  <td className="num py-1.5">{rub(r.revenue)}</td>
                  <td className="num py-1.5">{rub(fees)}</td>
                  <td className="num py-1.5">{rub(r.ads)}</td>
                  <td className="num py-1.5">{rub(r.cogs)}</td>
                  <td className="num py-1.5 font-medium">{rub(contrib)}</td>
                  <td className="num py-1.5">{r.revenue ? pct(contrib / r.revenue) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
