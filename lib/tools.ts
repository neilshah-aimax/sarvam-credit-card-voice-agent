// Tools the LLM can call. Facts (fees, eligibility, rules) come from these tools,
// never from the model's memory, so the agent can't invent product terms.

import { CARDS, type Card } from "./knowledge.ts";
import { search } from "./retrieval.ts";

export type Lead = {
  leadId: string;
  type: "application" | "callback";
  name: string;
  mobile: string;
  city?: string;
  employment?: string;
  incomeRange?: string;
  card?: string;
  preferredTime?: string;
  language?: string;
  notes?: string;
  consent: boolean;
  createdAt: string;
};

export type ToolEvent =
  | { kind: "faq"; query: string; hits: string[] }
  | { kind: "recommend"; profile: Record<string, unknown>; cards: string[] }
  | { kind: "lead"; lead: Lead };

export const TOOL_SPECS = [
  {
    type: "function" as const,
    function: {
      name: "search_knowledge_base",
      description:
        "Search the bank's credit card FAQ and product terms. Use it for ANY question about fees, interest, charges, eligibility, documents, rewards, lounge, forex, EMI, limits, application process, security or policies. Always use the returned facts; never guess numbers.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "The customer's question in English, e.g. 'annual fee travel card'" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "recommend_cards",
      description:
        "Get the best-fit credit cards for the customer's profile, with eligibility checked. Call this once you know at least their main spending habits and roughly their income or employment.",
      parameters: {
        type: "object",
        properties: {
          spend_categories: {
            type: "array",
            items: { type: "string" },
            description: "What they spend on most, e.g. ['online shopping','travel','fuel','groceries','dining']",
          },
          monthly_income_inr: { type: "number", description: "Approximate net monthly income in rupees, if known" },
          employment: { type: "string", enum: ["salaried", "self-employed", "student", "other", "unknown"] },
          has_credit_history: { type: "boolean", description: "False if they have never had a loan or credit card" },
          travels_often: { type: "boolean" },
        },
        required: ["spend_categories"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "capture_lead",
      description:
        "Start an application or book a callback. Only call AFTER the customer has explicitly agreed to share details and be contacted. Never collect PAN, Aadhaar, OTP, card numbers or bank account numbers.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["application", "callback"] },
          name: { type: "string" },
          mobile: { type: "string", description: "10-digit Indian mobile number" },
          city: { type: "string" },
          employment: { type: "string" },
          income_range: { type: "string" },
          card: { type: "string", description: "Card the customer is interested in" },
          preferred_time: { type: "string", description: "For callbacks: preferred day and time" },
          language: { type: "string", description: "Language the customer prefers" },
          notes: { type: "string", description: "Short summary of needs and objections, for the specialist" },
          consent: { type: "boolean", description: "True only if the customer explicitly agreed" },
        },
        required: ["type", "name", "mobile", "consent"],
      },
    },
  },
];

type RecommendArgs = {
  spend_categories?: string[];
  monthly_income_inr?: number;
  employment?: string;
  has_credit_history?: boolean;
  travels_often?: boolean;
};

export function recommendCards(args: RecommendArgs) {
  const cats = (args.spend_categories ?? []).map((c) => c.toLowerCase());
  const income = args.monthly_income_inr;
  const selfEmployed = args.employment === "self-employed";
  const noHistory = args.has_credit_history === false || args.employment === "student";

  const eligible = (c: Card) => {
    if (noHistory) return c.minCreditScore === null;
    if (income === undefined) return true; // unknown income: show, but flag eligibility
    const annual = income * 12;
    return selfEmployed ? annual >= c.minAnnualIncomeSelfEmployed : income >= c.minMonthlyIncomeSalaried;
  };

  const score = (c: Card) => {
    let s = 0;
    for (const cat of cats) for (const tag of c.bestFor) if (tag.includes(cat) || cat.includes(tag)) s += 2;
    if (args.travels_often && c.bestFor.includes("travel")) s += 3;
    if (income !== undefined && c.minMonthlyIncomeSalaried <= income) s += c.minMonthlyIncomeSalaried / 100000; // prefer the richest card they qualify for
    return s;
  };

  const ranked = CARDS.filter(eligible)
    .map((c) => ({ c, s: score(c) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 2)
    .map(({ c }) => ({
      name: c.name,
      why_it_fits: c.tagline,
      joining_fee: `Rs ${c.joiningFee} + GST`,
      annual_fee: `Rs ${c.annualFee} + GST (${c.feeWaiver})`,
      top_rewards: c.rewards.slice(0, 2),
      top_benefits: c.benefits.slice(0, 2),
      eligibility:
        c.minCreditScore === null
          ? "No credit history needed; needs a fixed deposit of Rs 10,000 or more"
          : `Salaried Rs ${c.minMonthlyIncomeSalaried.toLocaleString("en-IN")}+ a month or self-employed ITR Rs ${c.minAnnualIncomeSelfEmployed.toLocaleString("en-IN")}+ a year; credit score about ${c.minCreditScore}+`,
      income_check: income === undefined ? "Income not confirmed yet - confirm before promising eligibility" : "Meets the income guideline",
    }));

  return {
    recommendations: ranked,
    note: "Approval is subject to the bank's credit assessment and documents. Never promise approval.",
  };
}

function newLeadId() {
  return "AKB-" + Math.random().toString(36).slice(2, 8).toUpperCase();
}

export async function runTool(name: string, rawArgs: string, events: ToolEvent[]): Promise<string> {
  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return JSON.stringify({ error: "Arguments were not valid JSON" });
  }

  if (name === "search_knowledge_base") {
    const query = String(args.query ?? "");
    const hits = search(query, 3);
    events.push({ kind: "faq", query, hits: hits.map((h) => h.title) });
    if (!hits.length) return JSON.stringify({ results: [], note: "Nothing found. Say you will check with a specialist; do not guess." });
    return JSON.stringify({ results: hits.map((h) => h.text) });
  }

  if (name === "recommend_cards") {
    const result = recommendCards(args as RecommendArgs);
    events.push({ kind: "recommend", profile: args, cards: result.recommendations.map((r) => r.name) });
    return JSON.stringify(result);
  }

  if (name === "capture_lead") {
    if (args.consent !== true) {
      return JSON.stringify({ ok: false, error: "No explicit consent. Ask the customer for consent first." });
    }
    const mobile = String(args.mobile ?? "").replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      return JSON.stringify({ ok: false, error: "Mobile number must be a valid 10-digit Indian number. Ask the customer to repeat it slowly." });
    }
    const lead: Lead = {
      leadId: newLeadId(),
      type: args.type === "callback" ? "callback" : "application",
      name: String(args.name ?? ""),
      mobile,
      city: args.city ? String(args.city) : undefined,
      employment: args.employment ? String(args.employment) : undefined,
      incomeRange: args.income_range ? String(args.income_range) : undefined,
      card: args.card ? String(args.card) : undefined,
      preferredTime: args.preferred_time ? String(args.preferred_time) : undefined,
      language: args.language ? String(args.language) : undefined,
      notes: args.notes ? String(args.notes) : undefined,
      consent: true,
      createdAt: new Date().toISOString(),
    };
    events.push({ kind: "lead", lead });

    const hook = process.env.LEAD_WEBHOOK_URL;
    if (hook) {
      fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead) }).catch(() => {});
    }
    return JSON.stringify({
      ok: true,
      lead_id: lead.leadId,
      next_step:
        lead.type === "application"
          ? "A secure application link will be sent by SMS to the mobile number (simulated in this demo)."
          : `A card specialist will call at the preferred time (simulated in this demo).`,
    });
  }

  return JSON.stringify({ error: `Unknown tool ${name}` });
}
