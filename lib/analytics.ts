// End-of-call analytics: summary, sentiment and willingness to buy (0-100),
// funnel stage, objections and next step, plus an updated account summary.
import { callLLM } from "./llm.ts";
import { STAGE_RANK, type Call, type CallAnalytics, type Customer, type Stage } from "./store.ts";

const STAGE_IDS = Object.keys(STAGE_RANK) as Stage[];

function extractJSON(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

const clamp = (n: unknown, d: number) => {
  const v = Number(n);
  return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : d;
};

export async function analyseCall(call: Call, customer: Customer): Promise<{ analytics: CallAnalytics; accountSummary: string }> {
  const transcript = call.transcript.map((t) => `${t.role === "user" ? "Customer" : "Riya"}: ${t.content}`).join("\n").slice(-12000);
  const prompt = `You are a sales QA analyst at a bank. Analyse this credit card sales call between Riya (AI assistant) and a customer. Respond ONLY with a JSON object, in English, with these keys:
"summary": 2-3 sentence call summary,
"sentiment": customer sentiment 0-100 (0 very negative, 50 neutral, 100 very positive),
"willingness": customer's willingness to get a credit card 0-100,
"stage": one of ${STAGE_IDS.join(", ")} describing where the customer ended up,
"products": array of card names discussed,
"objections": array of short objection descriptions,
"next_step": one short sentence,
"key_facts": object of facts the customer shared (e.g. city, employment, income_range, spend, existing_card),
"outcome": short phrase (e.g. "Application sent", "Callback booked", "Not interested"),
"account_summary": 2-3 sentence summary of this customer's relationship so far, combining the previous account summary below with this call.

Previous account summary: ${customer.accountSummary ?? "none (first call)"}
Tools used on the call: ${call.toolLog.join("; ").slice(0, 1500) || "none"}

TRANSCRIPT:
${transcript}`;

  let parsed: Record<string, unknown> | null = null;
  try {
    const { message } = await callLLM([{ role: "user", content: prompt }], { tools: false, maxTokens: 900, temperature: 0.1 });
    parsed = extractJSON(message.content ?? "");
  } catch (e) {
    console.error("analytics failed", e);
  }
  const userTurns = call.transcript.filter((t) => t.role === "user").length;
  const fallbackStage: Stage = userTurns === 0 ? "new" : "engaged";
  const stage = STAGE_IDS.includes(parsed?.stage as Stage) ? (parsed!.stage as Stage) : fallbackStage;
  const analytics: CallAnalytics = {
    summary: String(parsed?.summary ?? (userTurns ? "Customer spoke with Riya about credit cards." : "Call ended before the customer spoke.")),
    sentiment: clamp(parsed?.sentiment, 50),
    willingness: clamp(parsed?.willingness, userTurns ? 30 : 0),
    stage,
    productsDiscussed: Array.isArray(parsed?.products) ? (parsed!.products as unknown[]).map(String) : [],
    objections: Array.isArray(parsed?.objections) ? (parsed!.objections as unknown[]).map(String) : [],
    nextStep: String(parsed?.next_step ?? ""),
    keyFacts: (parsed?.key_facts && typeof parsed.key_facts === "object" ? Object.fromEntries(Object.entries(parsed.key_facts as object).map(([k, v]) => [k, String(v)])) : {}) as Record<string, string>,
    outcome: String(parsed?.outcome ?? ""),
  };
  return { analytics, accountSummary: String(parsed?.account_summary ?? customer.accountSummary ?? analytics.summary) };
}
