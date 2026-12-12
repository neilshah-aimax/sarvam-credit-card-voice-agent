// Calls Sarvam's chat completions API (OpenAI-compatible) with graceful fallback.
import { MODELS } from "./sarvam.ts";
import { TOOL_SPECS } from "./tools.ts";

export type Msg = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

const ENDPOINT = process.env.SARVAM_CHAT_URL ?? `${process.env.SARVAM_BASE_URL ?? "https://api.sarvam.ai"}/v2/chat/completions`;
let workingAttempt = 0;

export async function callLLM(messages: Msg[], opts: { tools?: boolean; maxTokens?: number; temperature?: number } = {}) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");
  const attempts: Record<string, unknown>[] = [
    { model: MODELS.llm, reasoning_effort: "none" },
    { model: MODELS.llm },
    { model: MODELS.llmFallback, reasoning_effort: "none" },
    { model: MODELS.llmFallback },
  ];
  const ordered = [...attempts.slice(workingAttempt), ...attempts.slice(0, workingAttempt)];
  let lastErr = "";
  for (const extra of ordered) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-subscription-key": key },
      body: JSON.stringify({
        messages,
        ...(opts.tools === false ? {} : { tools: TOOL_SPECS, tool_choice: "auto" }),
        temperature: opts.temperature ?? 0.3,
        max_tokens: opts.maxTokens ?? 600,
        ...extra,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const message = data?.choices?.[0]?.message as Msg | undefined;
      if (message) {
        workingAttempt = attempts.indexOf(extra);
        return { message, model: String(extra.model) };
      }
      lastErr = "Empty response";
      continue;
    }
    lastErr = `${res.status} ${await res.text()}`;
    if (res.status === 403 || res.status === 429) break;
  }
  throw new Error(`LLM call failed: ${lastErr.slice(0, 500)}`);
}
