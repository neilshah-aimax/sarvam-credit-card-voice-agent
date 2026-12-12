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
  const prompt = `You are a sales QA analyst at a bank. Analyse this credit card sales call between Riya (AI assistant) and a customer. Respond ONLY with a JSON object, in English, with these keys. ${customer.name ? `The customer's name on record is "${customer.name}": always write it with exactly this spelling, never a variant.` : ""}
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
  // Two tries: the second with a shorter transcript, in case the first reply was cut off or not valid JSON.
  for (const limit of [12000, 5000]) {
    try {
      const p = limit === 12000 ? prompt : prompt.replace(transcript, transcript.slice(-limit));
      const { message } = await callLLM([{ role: "user", content: p }], { tools: false, maxTokens: 1600, temperature: 0.1 });
      parsed = extractJSON(message.content ?? "");
      if (parsed) break;
    } catch (e) {
      console.error("analytics failed", e);
    }
  }

  // Facts we know for certain from what Riya actually did on the call. These override the model.
  const log = call.toolLog.join(" ");
  const did = (t: string) => log.includes(`${t}(`);
  const userTurns = call.transcript.filter((t) => t.role === "user").length;
  const declined = call.transcript.filter((t) => t.role === "user" && /not interested|no thanks|don't call|नहीं चाहिए|नको|નથી જોઈતું/i.test(t.content)).length >= 2;
  const factStage: Stage = did("submit_application")
    ? "application_submitted"
    : did("create_application")
      ? "application_sent"
      : did("schedule_callback")
        ? "callback"
        : declined
          ? "not_interested"
          : did("recommend_cards") || did("start_application")
            ? "interested"
            : userTurns
              ? "engaged"
              : "new";
  const modelStage = STAGE_IDS.includes(parsed?.stage as Stage) ? (parsed!.stage as Stage) : factStage;
  const stage = factStage === "not_interested" ? factStage : STAGE_RANK[modelStage] > STAGE_RANK[factStage] ? modelStage : factStage;
  const outcomes = [
    did("submit_application") && "Application submitted on the call",
    did("create_application") && "Application link sent",
    did("send_payment_link") && "Payment link sent",
    did("schedule_callback") && "Callback booked",
    did("send_info") && "Card details sent",
    declined && "Not interested",
  ].filter(Boolean) as string[];
  const cardsFromTools = Array.from(new Set((log.match(/Aakash [A-Za-z ]+? Card/g) ?? []).map((c) => c.trim())));
  // Fallback scores if the model gave none, based on how far the customer went.
  const base: Record<string, [number, number]> = {
    application_submitted: [78, 88], application_sent: [72, 75], callback: [62, 55], interested: [60, 50], engaged: [55, 30], not_interested: [40, 8], new: [50, 0],
  };
  const [s0, w0] = base[factStage] ?? [50, 30];
  const analytics: CallAnalytics = {
    summary: String(parsed?.summary ?? (userTurns ? `Customer discussed credit cards with Riya. ${outcomes.join("; ") || "No action taken"}.` : "Call ended before the customer spoke.")),
    sentiment: clamp(parsed?.sentiment, s0),
    willingness: Math.max(clamp(parsed?.willingness, w0), did("submit_application") ? 80 : 0),
    stage,
    productsDiscussed: Array.isArray(parsed?.products) && (parsed!.products as unknown[]).length ? (parsed!.products as unknown[]).map(String) : cardsFromTools,
    objections: Array.isArray(parsed?.objections) ? (parsed!.objections as unknown[]).map(String) : [],
    nextStep: String(parsed?.next_step ?? (did("submit_application") ? "Customer to complete DigiLocker verification" : "")),
    keyFacts: (parsed?.key_facts && typeof parsed.key_facts === "object" ? Object.fromEntries(Object.entries(parsed.key_facts as object).map(([k, v]) => [k, String(v)])) : {}) as Record<string, string>,
    outcome: outcomes.join("; ") || String(parsed?.outcome ?? ""),
  };
  return { analytics, accountSummary: String(parsed?.account_summary ?? customer.accountSummary ?? analytics.summary) };
}
