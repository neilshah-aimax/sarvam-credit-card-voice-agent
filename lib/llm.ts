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
    const res = await post(key, {
      messages,
      ...(opts.tools === false ? {} : { tools: TOOL_SPECS, tool_choice: "auto" }),
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 600,
      ...extra,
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** POST with up to three quick retries when Sarvam is busy (429 or 5xx) or the network blips.
 *  Waits 0.4 s, 1 s, then 2 s (or Retry-After, capped at 3 s) so a burst doesn't reach the customer. */
async function post(key: string, body: Record<string, unknown>): Promise<Response> {
  const waits = [400, 1000, 2000];
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", "api-subscription-key": key }, body: JSON.stringify(body) });
      if ((res.status === 429 || res.status >= 500) && i < waits.length) {
        const after = Number(res.headers.get("retry-after"));
        await res.text().catch(() => "");
        await sleep(after > 0 ? Math.min(after * 1000, 3000) : waits[i]);
        continue;
      }
      return res;
    } catch (e) {
      if (i >= waits.length) throw e;
      await sleep(waits[i]);
    }
  }
}
