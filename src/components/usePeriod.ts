"use client";

import { useMemo, useState } from "react";
import { allMonths } from "@/lib/reports";
import type { Db } from "@/lib/types";
import { monthLabel } from "@/lib/utils";

// Выбор периода: последние 3 / 6 / 12 месяцев или всё.
export function usePeriod(db: Db) {
  const months = useMemo(() => allMonths(db), [db]);
  const [span, setSpan] = useState("12");
  const selected = span === "all" ? months : months.slice(-Number(span));
  const options = [
    { value: "3", label: "3 месяца" },
    { value: "6", label: "6 месяцев" },
    { value: "12", label: "12 месяцев" },
    { value: "all", label: "Весь период" },
  ];
  const label = selected.length ? `${monthLabel(selected[0])} — ${monthLabel(selected[selected.length - 1])}` : "";
  return { months: selected, span, setSpan, options, label };
}
