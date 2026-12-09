import { timingSafeEqual } from "node:crypto";

/**
 * Режет длинный ответ на части под лимит мессенджера, по возможности по
 * границам абзацев и строк, чтобы не рвать слова посередине.
 */
export function chunk(text: string, limit: number): string[] {
  if (text.length <= limit) return [text];

  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    // Ищем, где разрезать: сначала пустая строка, потом перевод строки, потом пробел.
    let cut = window.lastIndexOf("\n\n");
    if (cut < limit * 0.5) cut = window.lastIndexOf("\n");
    if (cut < limit * 0.5) cut = window.lastIndexOf(" ");
    if (cut < limit * 0.5) cut = limit; // длинное слово — режем жёстко
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/**
 * Сравнение секретов за постоянное время: обычное === по строкам позволяет
 * подобрать секрет по времени ответа.
 */
export function secretsMatch(expected: string, received: string | null): boolean {
  if (!received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
