// Запрос к Claude. Единственное место, где вызывается модель.

import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./knowledge";
import type { Turn } from "./store";

const MODEL = "claude-opus-5-5";

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!client) client = new Anthropic(); // читает ANTHROPIC_API_KEY из окружения
  return client;
}

export const claudeEnabled = Boolean(process.env.ANTHROPIC_API_KEY);

/**
 * Задаёт вопрос модели с учётом истории диалога.
 * Возвращает текст ответа или null, если ответить не удалось.
 */
export async function ask(history: Turn[], question: string): Promise<string | null> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((turn) => ({ role: turn.role, content: turn.text })),
    { role: "user" as const, content: question },
  ];

  try {
    const response = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 1200,
      // База знаний не меняется между запросами, поэтому кешируем её на стороне
      // API: платим за эти токены один раз на пять минут, а не на каждое
      // сообщение.
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
      ],
      // Это диалог поддержки, а не разбор сложной задачи: низкое усилие даёт
      // быстрый ответ и меньший счёт. Поднимите до "medium", если ответы
      // кажутся поверхностными.
      output_config: { effort: "low" },
      // Если модель откажется отвечать по правилам безопасности, запрос
      // автоматически переедет на запасную модель вместо того, чтобы молча
      // ничего не вернуть.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    });

    if (response.stop_reason === "refusal") {
      console.warn("[bot] модель отказалась отвечать", response.stop_details);
      return null;
    }

    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    return text || null;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("[bot] неверный ANTHROPIC_API_KEY");
    } else if (error instanceof Anthropic.RateLimitError) {
      console.error("[bot] превышен лимит запросов к Claude");
    } else if (error instanceof Anthropic.APIError) {
      console.error(`[bot] ошибка Claude ${error.status}:`, error.message);
    } else {
      console.error("[bot] не удалось обратиться к Claude", error);
    }
    return null;
  }
}
