import type { Operation, Rule } from "../types";

// Разносит неразнесённые операции по правилам «текст содержит → статья».
export function applyRules(ops: Operation[], rules: Rule[]): Operation[] {
  return ops.map((o) => {
    if (o.categoryId) return o;
    const text = `${o.counterparty} ${o.purpose}`.toLowerCase();
    const rule = rules.find((r) => r.contains && text.includes(r.contains.toLowerCase()));
    return rule ? { ...o, categoryId: rule.categoryId } : o;
  });
}

// Ключ для защиты от дублей: одинаковые строки получают порядковый номер.
export function makeKeyer() {
  const seen = new Map<string, number>();
  return (base: string) => {
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}#${n}`;
  };
}
