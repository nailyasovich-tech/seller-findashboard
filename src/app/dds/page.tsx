"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useData } from "@/components/DataProvider";
import { Card, Empty, PageTitle, Select } from "@/components/ui";
import { usePeriod } from "@/components/usePeriod";
import { buildDds } from "@/lib/reports";
import { monthLabel, monthOf, num, rub } from "@/lib/utils";

export default function DdsPage() {
  const { db } = useData();
  const period = usePeriod(db);
  const [account, setAccount] = useState("");
  const [drill, setDrill] = useState<{ key: string; month?: string; name: string } | null>(null);
  const report = useMemo(() => buildDds(db, period.months, account || undefined), [db, period.months, account]);

  if (!period.months.length) return <Empty>Пока нет операций. Загрузите выписку на странице «Импорт».</Empty>;

  const chart = report.months.map((m) => ({ month: monthLabel(m), balance: Math.round(report.balanceTotal[m]) }));
  const drillOps = drill
    ? db.operations
        .filter((o) => (drill.key === "__none__" ? !o.categoryId : o.categoryId === drill.key))
        .filter((o) => (drill.month ? monthOf(o.date) === drill.month : period.months.includes(monthOf(o.date))))
        .filter((o) => !account || o.accountId === account)
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  return (
    <div className="space-y-4">
      <PageTitle title="Движение денежных средств">
        <Select value={period.span} onChange={period.setSpan} options={period.options} />
        <Select
          value={account}
          onChange={setAccount}
          options={[{ value: "", label: "Все счета" }, ...db.accounts.map((a) => ({ value: a.id, label: a.name }))]}
        />
      </PageTitle>

      <Card>
        <div className="mb-2 text-sm text-slate-500">Остаток денег на конец месяца</div>
        <div className="h-56">
          <ResponsiveContainer>
            <AreaChart data={chart} margin={{ left: 10, right: 10 }}>
              <CartesianGrid stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}к`} tick={{ fontSize: 12 }} width={50} />
              <Tooltip formatter={(v) => rub(Number(v))} />
              <Area isAnimationActive={false} type="monotone" dataKey="balance" name="Остаток" stroke="#0f172a" fill="#cbd5e1" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="sticky left-0 min-w-56 bg-white px-3 py-2 text-left font-medium">Статья</th>
              {report.months.map((m) => (
                <th key={m} className="num px-3 py-2 font-medium">
                  {monthLabel(m)}
                </th>
              ))}
              <th className="num px-3 py-2 font-medium">Итого</th>
            </tr>
          </thead>
          <tbody>
            {report.sections.map((sec) => (
              <Section key={sec.kind} sec={sec} months={report.months} onDrill={setDrill} />
            ))}
            <tr className="border-t-2 border-slate-300 font-semibold">
              <td className="sticky left-0 bg-white px-3 py-2">Чистый денежный поток</td>
              {report.months.map((m) => (
                <td key={m} className={`num px-3 py-2 ${report.net[m] < 0 ? "text-red-600" : ""}`}>
                  {num(report.net[m])}
                </td>
              ))}
              <td className="num px-3 py-2">{num(report.netTotal)}</td>
            </tr>
            <tr className="bg-slate-50 text-slate-500">
              <td className="sticky left-0 bg-slate-50 px-3 py-2" colSpan={1}>
                Остаток на конец месяца
              </td>
              {report.months.map((m) => (
                <td key={m} className="num px-3 py-2 font-medium text-slate-900">
                  {num(report.balanceTotal[m])}
                </td>
              ))}
              <td />
            </tr>
            {report.balances.length > 1 &&
              report.balances.map((b) => (
                <tr key={b.accountId} className="bg-slate-50 text-slate-500">
                  <td className="sticky left-0 bg-slate-50 px-3 py-1 pl-6">{b.name}</td>
                  {report.months.map((m) => (
                    <td key={m} className="num px-3 py-1">
                      {num(b.values[m])}
                    </td>
                  ))}
                  <td />
                </tr>
              ))}
          </tbody>
        </table>
      </Card>

      {drill && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/30 p-4" onClick={() => setDrill(null)}>
          <div className="max-h-[80vh] w-full max-w-3xl overflow-auto rounded-xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div className="font-semibold">
                {drill.name}
                {drill.month ? ` · ${monthLabel(drill.month)}` : ""}
              </div>
              <button onClick={() => setDrill(null)} className="text-slate-500">
                Закрыть
              </button>
            </div>
            <table className="w-full text-sm">
              <tbody>
                {drillOps.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100">
                    <td className="py-1 pr-3 whitespace-nowrap text-slate-500">{o.date}</td>
                    <td className="py-1 pr-3">
                      <div>{o.counterparty}</div>
                      <div className="text-xs text-slate-500">{o.purpose}</div>
                    </td>
                    <td className={`num py-1 ${o.amount < 0 ? "text-red-600" : ""}`}>{num(o.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Section({
  sec,
  months,
  onDrill,
}: {
  sec: ReturnType<typeof buildDds>["sections"][number];
  months: string[];
  onDrill: (d: { key: string; month?: string; name: string }) => void;
}) {
  if (!sec.rows.length) return null;
  return (
    <>
      <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
        <td className="sticky left-0 bg-slate-50 px-3 py-2">{sec.title}</td>
        {months.map((m) => (
          <td key={m} className="num px-3 py-2">
            {num(sec.totals[m])}
          </td>
        ))}
        <td className="num px-3 py-2">{num(sec.total)}</td>
      </tr>
      {sec.rows.map((r) => (
        <tr key={r.key} className="border-t border-slate-100 hover:bg-slate-50">
          <td
            className={`sticky left-0 cursor-pointer bg-white px-3 py-1.5 pl-6 ${r.key === "__none__" ? "text-amber-700" : ""}`}
            onClick={() => onDrill({ key: r.key, name: r.name })}
          >
            {r.name}
          </td>
          {months.map((m) => (
            <td
              key={m}
              className="num cursor-pointer px-3 py-1.5 hover:underline"
              onClick={() => onDrill({ key: r.key, month: m, name: r.name })}
            >
              {num(r.values[m] ?? 0)}
            </td>
          ))}
          <td className="num px-3 py-1.5 font-medium">{num(r.total)}</td>
        </tr>
      ))}
    </>
  );
}
