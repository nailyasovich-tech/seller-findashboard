"use client";

import { useMemo, useState } from "react";
import { useData } from "@/components/DataProvider";
import { Card, Empty, PageTitle, Select } from "@/components/ui";
import { usePeriod } from "@/components/usePeriod";
import { buildPnl, PNL_LINES } from "@/lib/reports";
import type { Marketplace } from "@/lib/types";
import { monthLabel, num, pct } from "@/lib/utils";

export default function PnlPage() {
  const { db } = useData();
  const period = usePeriod(db);
  const [mp, setMp] = useState("");
  const pnl = useMemo(() => buildPnl(db, period.months, (mp || undefined) as Marketplace | undefined), [db, period.months, mp]);

  if (!period.months.length) return <Empty>Пока нет данных. Загрузите отчёты маркетплейсов на странице «Импорт».</Empty>;

  return (
    <div className="space-y-4">
      <PageTitle title="Прибыли и убытки (P&L)">
        <Select value={period.span} onChange={period.setSpan} options={period.options} />
        <Select
          value={mp}
          onChange={setMp}
          options={[
            { value: "", label: "Весь бизнес" },
            { value: "WB", label: "Только Wildberries" },
            { value: "Ozon", label: "Только Ozon" },
          ]}
        />
      </PageTitle>

      {mp && (
        <div className="text-sm text-slate-500">
          В разрезе маркетплейса показаны только его доходы и удержания; общие расходы (зарплата, аренда, налоги) не распределяются.
        </div>
      )}
      {pnl.missingCost.length > 0 && (
        <Card className="bg-amber-50 text-sm text-amber-900 ring-amber-200">
          Нет себестоимости для артикулов: {pnl.missingCost.slice(0, 10).join(", ")}
          {pnl.missingCost.length > 10 ? ` и ещё ${pnl.missingCost.length - 10}` : ""}. Добавьте их в «Справочниках», иначе прибыль завышена.
        </Card>
      )}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="sticky left-0 min-w-60 bg-white px-3 py-2 text-left font-medium">Показатель</th>
              {pnl.months.map((m) => (
                <th key={m} className="num px-3 py-2 font-medium">
                  {monthLabel(m)}
                </th>
              ))}
              <th className="num px-3 py-2 font-medium">Итого</th>
              <th className="num px-3 py-2 font-medium">% выручки</th>
            </tr>
          </thead>
          <tbody>
            {PNL_LINES.map((l) => {
              const bold = "bold" in l && l.bold;
              return (
                <tr key={l.key} className={`border-t ${bold ? "border-slate-300 bg-slate-50 font-semibold" : "border-slate-100"}`}>
                  <td className={`sticky left-0 px-3 py-1.5 ${bold ? "bg-slate-50" : "bg-white"} ${l.level ? "pl-6 text-slate-600" : ""}`}>
                    {l.label}
                  </td>
                  {pnl.months.map((m) => {
                    const v = pnl.byMonth[m][l.key];
                    return (
                      <td key={m} className={`num px-3 py-1.5 ${bold && v < 0 ? "text-red-600" : ""}`}>
                        {num(v)}
                      </td>
                    );
                  })}
                  <td className="num px-3 py-1.5 font-medium">{num(pnl.total[l.key])}</td>
                  <td className="num px-3 py-1.5 text-slate-500">
                    {l.key === "revenue" ? "100%" : pnl.total.revenue ? pct(pnl.total[l.key] / pnl.total.revenue) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
