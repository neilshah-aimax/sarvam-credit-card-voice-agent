// Tools the LLM can call. Facts (fees, eligibility, rules) come from these tools,
// never from the model's memory. Tools that touch personal data or create an
// application enforce the compliance rules in code, not just in the prompt.

import { CARDS, feeWords, type Card } from "./knowledge.ts";
import { qualifies, walkTree } from "./cardTree.ts";
import { search } from "./retrieval.ts";
import { event } from "./compliance.ts";
import { sendMessage } from "./messaging.ts";
import { render, type TemplateKind } from "./templates.ts";
import { addJourney, advanceStage, db, mergeCustomers, newId, type Application, type Call, type Callback, type Customer, type Message, type Payment, type PlannedSms } from "./store.ts";
import { CONTACT } from "./greetings.ts";
import { ageFromBirthYear, minorSaid } from "./text.ts";
import { checkCallbackSlot, fixMeridiem, formatIndia, parseIndiaLocal, startSmsPlan } from "./callbacks.ts";

// Consent to an application comes from the customer's own last words: either they ask for the
// application or link themselves, or they say yes right after Riya asked about applying. A goodbye or a
// thank-you is never a yes, and "send me the details" asks for details, not an application.
const ASKS_APPLY = /(apply|application|app link|form|link|आवेदन|अप्लाई|एप्लीकेशन|फ़ॉर्म|फॉर्म|लिंक|अर्ज|अर्ज़ी|અરજી|ફોર્મ|લિંક|ਅਰਜ਼ੀ|ਫਾਰਮ|ਲਿੰਕ)/i;
const YES = /\b(yes|yeah|yep|ok(ay)?|sure|go ahead|please do|do it|haan|haa|han ji|ha ji|ji haan|theek hai|thik hai|bhej (do|dijiye|dena)|kar do|kar dijiye|chalega|hoy|barobar|ho jaye)\b|^\s*(हाँ|हां|हा|जी हाँ|जी हां|ठीक है|हो|होय|હા|ਹਾਂ|ਹਾਂ ਜੀ|ਠੀਕ ਹੈ)|हाँ जी|हां जी|जी हाँ|ठीक है|चलेगा|बरोबर|બરાબર|ਠੀਕ ਹੈ|ਹਾਂ ਜੀ|হ্যাঁ|ঠিক আছে|করে দিন|পাঠান|कर दो|कर दीजिए|भेज दो|भेज दीजिए|ਕਰ ਦਿਓ|ਭੇਜ ਦਿਓ/i;
const GOODBYE = /\b(no|not now|later|bye|goodbye|thank(s| you))\b|नहीं|बाद में|अभी नहीं|धन्यवाद|शुक्रिया|नको|નહીં|ਨਹੀਂ|ਰੱਬ ਰਾਖਾ|ਮਿਹਰਬਾਨੀ|ਬਾਅਦ ਵਿੱਚ|रब राखा|मेहरबानी/i;
const DETAILS_ONLY = /(details|detail|जानकारी|विवरण|माहिती|વિગત|ਜਾਣਕਾਰੀ)/i;
export function customerAgreedToApply(call: Pick<Call, "transcript">) {
  const ts = call.transcript;
  let i = ts.length - 1;
  while (i >= 0 && ts[i].role !== "user") i--;
  if (i < 0) return false;
  const said = ts[i].content;
  const askedBefore = ts.slice(0, i).reverse().find((t) => t.role === "assistant")?.content ?? "";
  if (ASKS_APPLY.test(said) && !/\b(no|not)\b|नहीं|ਨਹੀਂ/i.test(said)) return true;
  if (GOODBYE.test(said) || (DETAILS_ONLY.test(said) && !ASKS_APPLY.test(said))) return false;
  return YES.test(said) && ASKS_APPLY.test(askedBefore);
}

// A yes to a proposed time: a yes word (or "do it at 6") in their last message, and not a question.
const QUESTION = /[?？]|\b(what|where|how|why|when|who|which|is it|are you|do you|can you)\b|क्या|कहाँ|कैसे|क्यों|কি |কী|কোথায়|কেন|কিভাবে|કેમ|ક્યાં|શું|काय|कुठे|कसे/i;
export function saidYesToTime(call: Pick<Call, "transcript">) {
  const said = [...call.transcript].reverse().find((t) => t.role === "user")?.content ?? "";
  if (QUESTION.test(said)) return false;
  return YES.test(said) || /(book|confirm|हाँ|हां|ठीक|ਹਾਂ|হ্যাঁ|হাঁ|ঠিক আছে|করুন|করে দিন|બરાબર|હા|होय|चालेल|कर दो|कीजिए|करना|यही|वही|ওটাই|সেটাই)/i.test(said);
}

// The customer stated an age ("I'm 17", "17 साल", "আমার বয়স 34", "34 years old").
const AGE_SAID = /(\b\d{1,2}\s*(years?|yrs?)\s*old\b|\b(i'?m|i am|age|aged)\s*\d{1,2}\b|\d{1,2}\s*(साल|वर्ष|वर्षे|বছর|વર્ષ|ਸਾਲ)|(उम्र|उमर|वय|বয়স|ઉંમર|ਉਮਰ)\D{0,10}\d{1,2})/i;

// Credit history, from the customer's own words.
const HAS_HISTORY = /(cibil|credit score|experian|\bEMI\b|loan|existing card|already have a (credit )?card|ईएमआई|लोन|सिबिल|स्कोर|पहले से card|કાર્ડ છે|ਲੋਨ|ਸਿਬਿਲ)/i;
const NO_HISTORY = /(first (credit )?card|^\s*(it'?s )?(my )?first one|पहला वाला|पहला ही|never (had|taken)|no (loan|credit history|card)|new to credit|पहला card|पहली बार|कभी (कोई )?(loan|card|लोन)|कोई loan नहीं|कोई card नहीं|पहिलं|पहिले card|પહેલું કાર્ડ|ਪਹਿਲਾ card|student)/i;

// The customer mentions income (not spending) in their last words.
const INCOME_WORDS = /(income|salary|earn|ITR|in hand|take home|कमाई|कमाता|कमाती|तनख्वाह|सैलरी|आय|आमदनी|पगार|उत्पन्न|આવક|પગાર|ਕਮਾਈ|ਤਨਖਾਹ|ਆਮਦਨ)/i;

// A request for a language Riya doesn't speak, and the names of the ones she does.
const OTHER_LANGUAGE = /(punjabi|tamil|telugu|kannada|malayalam|bengali|bangla|odia|oriya|assamese|urdu|पंजाबी|तमिल|तेलुगु|कन्नड़|मलयालम|बंगाली|बांग्ला|उड़िया|उर्दू|ਪੰਜਾਬੀ)/i;
const NAMES_LANGUAGE: Record<string, RegExp> = {
  "en-IN": /(english|अंग्रेज़ी|अंग्रेजी|इंग्लिश|ਅੰਗਰੇਜ਼ੀ|ઇંગ્લિશ)/i,
  "hi-IN": /(hindi|हिंदी|हिन्दी|ਹਿੰਦੀ|હિન્દી)/i,
  "mr-IN": /(marathi|मराठी)/i,
  "gu-IN": /(gujarati|गुजराती|ગુજરાતી)/i,
};

// "Call me back" (Riya calls them) versus "I'll call you" (they call Riya).
export const ASKED_TO_BE_CALLED = /(call me|ring me|call back me|call me back|मुझे.{0,60}(call|कॉल|फ़ोन|फोन)|(call ?back|कॉल ?बैक) (कीजिए|करिए|करो|करना|कर दीजिए)|मला.{0,40}(call|कॉल|फोन)|મને.{0,40}(call|કૉલ|ફોન)|ਮੈਨੂੰ.{0,40}(call|ਫ਼ੋਨ|ਫੋਨ)|আমাকে.{0,40}(call|ফোন))/i;
export const WILL_CALL = /(i('| wi)ll call|i will ring|i'll ring|मैं .{0,40}(call|कॉल|फोन|फ़ोन) (करूँगा|करूंगा|करूँगी|करूंगी)|मी .{0,40}(call|फोन) करेन|હું .{0,40}(call|કૉલ|ફોન) કરીશ)/i;

/** What the customer will receive, in words Riya can repeat. */
function smsSummary(plan: PlannedSms[]) {
  if (!plan.length) return "No messages planned.";
  return plan.map((m) => `${m.kind} ${m.sentAt ? "sent now" : `at ${formatIndia(m.at)}`}${m.note ? ` (${m.note})` : ""}`).join("; ");
}
import { confirmIdentity, firstName, nameProblem, sameName } from "./identity.ts";

/** Names are stored in English letters. If the model passes a name in Devanagari or Gujarati
 * (for example નીલ), transliterate it with Sarvam rather than making the customer spell it. */
async function toLatinName(n: unknown): Promise<string | undefined> {
  const raw = n === undefined || n === null ? "" : String(n).trim();
  if (!raw || !/[^\p{Script=Latin}\s.'-]/u.test(raw)) return raw || undefined;
  try {
    const { sarvam } = await import("./sarvam.ts");
    const r = await sarvam().text.transliterate({ input: raw, source_language_code: "auto" as never, target_language_code: "en-IN" as never });
    const t = String((r as { transliterated_text?: string }).transliterated_text ?? "").trim();
    if (t && !/[^\p{Script=Latin}\s.'-]/u.test(t)) return t.replace(/\b\p{Ll}/gu, (c) => c.toUpperCase());
  } catch {
    /* fall through: the tool asks for the spelling */
  }
  return raw;
}

export type ToolEvent =
  | { kind: "faq"; query: string; hits: string[] }
  | { kind: "recommend"; profile: Record<string, unknown>; cards: string[] }
  | { kind: "profile"; fields: Record<string, string> }
  | { kind: "application"; id: string; card: string; link: string; channel: string; to: string }
  | { kind: "live_application"; id: string; card: string; status: string; changed: string[] }
  | { kind: "payment"; id: string; amount: number; link: string; channel: string; to: string }
  | { kind: "callback"; time: string }
  | { kind: "info"; card: string; channel: string; to: string; link?: string }
  | { kind: "end"; reason: string };

export type ToolContext = {
  /** May be replaced during the call (for example, a different person on a shared device) */
  customer: Customer;
  call: Call;
  baseUrl: string;
  feesDisclosed: boolean;
  events: ToolEvent[];
  ended: boolean;
};

/** Kept for the lead card in the UI */
export type Lead = { leadId: string; type: string; name: string; mobile: string; card?: string; city?: string; preferredTime?: string };

const channelProp = {
  type: "string",
  enum: ["chat", "sms", "email"],
  description: "chat = shown right here in the conversation (no number needed); sms or email need a consented number or address. The link is always shown in the chat as well.",
};

export const TOOL_SPECS = [
  {
    type: "function" as const,
    function: {
      name: "set_preferred_language",
      description: "Only when the customer EXPLICITLY asks to switch language (for example 'please speak in English'). Saves it as their preferred language for this call, messages and future calls. Do not call it just because they mix languages.",
      parameters: { type: "object", properties: { language: { type: "string", enum: ["en-IN", "hi-IN", "mr-IN", "gu-IN"] } }, required: ["language"] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "confirm_identity",
      description: "Use when this device or number has a stored customer record that is NOT yet verified (see IDENTITY). Either confirm the caller is that customer (with the city they state), or record that they are a different person or the same person with a different name.",
      parameters: {
        type: "object",
        properties: {
          confirms_record_name: { type: "boolean", description: "True if the caller says they are the customer named in the record" },
          stated_name: { type: "string", description: "The name the caller gave, in English letters" },
          stated_city: { type: "string", description: "The city the caller says they gave last time" },
          relationship: { type: "string", enum: ["different_person", "same_person_new_name"], description: "Only when the caller's name differs from the record" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_knowledge_base",
      description: "Search the bank's credit card FAQ and product terms. Use it for ANY question about fees, interest, charges, eligibility, documents, rewards, lounge, forex, EMI, limits, process, security or policies.",
      parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "recommend_cards",
      description: "Get best-fit eligible cards (and the ones the customer is NOT eligible for). Call once you know spending habits and income range or employment; call again when facts change.",
      parameters: {
        type: "object",
        properties: {
          spend_categories: { type: "array", items: { type: "string" } },
          monthly_income_inr: { type: "number", description: "The customer's INCOME a month: salary, or ITR a year divided by 12 for self-employed. Never what they spend (fuel, shopping, bills). Use the midpoint of a range" },
          employment: { type: "string", enum: ["salaried", "self-employed", "student", "other", "unknown"], description: "Infer it from what they said: runs a shop or business = self-employed; a job or salary = salaried. Don't ask if they already told you" },
          age: { type: "number", description: "Only if they said their age" },
          has_credit_history: { type: "boolean", description: "False ONLY if they said they never had a loan or credit card" },
          travels_often: { type: "boolean", description: "True if they travel (especially by air) often; false if only occasionally" },
          fee_sensitive: { type: "boolean", description: "True if the customer worries about fees" },
        },
        required: ["spend_categories"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "update_customer",
      description: "Save what the customer told you (name, city, profile). Mobile number or email are saved ONLY with consent=true after the customer explicitly agreed.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          city: { type: "string" },
          mobile: { type: "string", description: "10-digit Indian mobile" },
          email: { type: "string" },
          consent: { type: "boolean", description: "True only if the customer explicitly agreed to share contact details and be contacted" },
          stop_reminders: { type: "boolean", description: "True if the customer asks not to receive reminder messages or calls" },
          employment: { type: "string" },
          income_range: { type: "string" },
          spend_categories: { type: "string", description: "Comma separated" },
          existing_card: { type: "string" },
          travel: { type: "string" },
          interested_card: { type: "string" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "start_application",
      description: "Start filling the credit card application LIVE on this call, when the customer wants to apply now over the call. Pre-fills what you already know and returns the fields still missing. Then ask for the missing fields one at a time and save each with fill_application.",
      parameters: { type: "object", properties: { card: { type: "string" } }, required: ["card"] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "fill_application",
      description: "Save one or more application fields the customer just told you on the call. Only these fields exist. NEVER PAN, Aadhaar, date of birth, bank or card numbers: identity is verified by the customer with DigiLocker, not on the call. mobile/email need consent=true.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Full name as on PAN" },
          mobile: { type: "string" },
          email: { type: "string" },
          address_line: { type: "string", description: "House/flat, building, street, area" },
          city: { type: "string" },
          pincode: { type: "string", description: "6-digit PIN code" },
          employment: { type: "string", enum: ["Salaried", "Self-employed", "Student", "Retired", "Homemaker"] },
          employer: { type: "string", description: "Employer or business name" },
          income_range: { type: "string", description: "Monthly income range, e.g. Rs 50,000 to 1 lakh" },
          consent: { type: "boolean", description: "True only if the customer agreed to share contact details" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "submit_application",
      description: "Submit the live application on the call. Only after: all required fields are filled; you read the details back and the customer confirmed them; you stated joining fee, annual fee and interest; and the customer clearly said yes to submitting.",
      parameters: {
        type: "object",
        properties: {
          details_read_back: { type: "boolean", description: "You read the filled details back and the customer said they are correct" },
          customer_confirmed: { type: "boolean", description: "The customer clearly said yes to submitting the application" },
          credit_check_consent: { type: "boolean", description: "The customer agreed to Aakash Bank checking their credit report with a credit bureau (not needed for the secured card)" },
        },
        required: ["details_read_back", "customer_confirmed"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "create_application",
      description: "Send the customer a secure, pre-filled application LINK to complete themselves (use when they prefer to fill it later, not live on the call). Only after fees were stated and the customer explicitly said yes to applying.",
      parameters: {
        type: "object",
        properties: { card: { type: "string" }, customer_confirmed: { type: "boolean" }, channel: channelProp },
        required: ["card", "customer_confirmed"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "send_payment_link",
      description: "Send a secure payment link for the fixed deposit behind the Starter Secured Card. Other cards never need an upfront payment: their joining fee is billed on the card's first statement after approval and activation.",
      parameters: { type: "object", properties: { card: { type: "string" }, channel: channelProp }, required: ["card"] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "schedule_callback",
      description: "When the customer wants to BE called ('call me back at...'). Book a callback at the exact date and time the customer has agreed to, with a consented mobile number. Riya (AI) calls 10 AM to 9 PM by default, and 7 AM to 11 PM if the customer explicitly asks for a time outside that window and confirms it. Specialists (humans) call Monday to Saturday, 10 AM to 7 PM. If the time is not possible, the result explains why and lists slots to offer. Use the current India date and time given in the instructions to work out the exact date.",
      parameters: {
        type: "object",
        properties: {
          when_india: { type: "string", description: "Exact India local date and time, format YYYY-MM-DDTHH:mm, e.g. 2026-12-14T18:00" },
          as_said: { type: "string", description: "The time in the customer's words, e.g. 'tomorrow at 6 pm'" },
          topic: { type: "string", description: "What the callback is about, e.g. 'Travel Plus card application'" },
          with_specialist: { type: "boolean", description: "True if a human specialist must call (the customer asked for a person, or the question needs one, e.g. refunds or complaints)" },
          customer_agreed: { type: "boolean", description: "True only if the customer clearly said yes to this exact date and time. A question, a half sentence or silence is not a yes." },
          outside_hours_consent: { type: "boolean", description: "True only after the customer confirmed they want Riya to call at a time outside 10 AM to 9 PM" },
        },
        required: ["when_india", "topic", "customer_agreed"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "log_data_request",
      description: "Log a customer's request about their personal data under the DPDP Act: delete it (erasure), see it (access), correct it, or withdraw consent. Staff and the grievance officer action it.",
      parameters: { type: "object", properties: { kind: { type: "string", enum: ["erasure", "access", "correction", "withdraw_consent"] }, details: { type: "string" } }, required: ["kind"] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "note_customer_callback",
      description: "ONLY when the customer says THEY will call Aakash Bank (e.g. 'I'll call you tomorrow at 11 pm'). 'Call me back at...' means you call them: use schedule_callback instead. Riya answers calls 24/7, so any time is fine and nothing needs checking. A reminder SMS is planned if they have a consented mobile. Do not use schedule_callback for this: that is for Riya calling them.",
      parameters: {
        type: "object",
        properties: {
          when_india: { type: "string", description: "Exact India local date and time, format YYYY-MM-DDTHH:mm" },
          as_said: { type: "string", description: "The time in the customer's words" },
          topic: { type: "string", description: "What they will call about" },
        },
        required: ["when_india", "topic"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "send_info",
      description: "Send the customer the card's key details and fees by SMS or email, with consent.",
      parameters: { type: "object", properties: { card: { type: "string" }, channel: channelProp }, required: ["card"] },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "end_call",
      description: "Call this right after your closing message (thank you and contact details) to end the call.",
      parameters: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"] },
    },
  },
];

type RecommendArgs = {
  spend_categories?: string[];
  monthly_income_inr?: number;
  employment?: string;
  has_credit_history?: boolean;
  travels_often?: boolean;
  fee_sensitive?: boolean;
  age?: number;
};

export function recommendCards(args: RecommendArgs) {
  // Follows the card decision tree (lib/cardTree.ts), the same one shown on the FAQ page.
  const profile = { ...args };
  const tree = walkTree(profile);
  const noHistory = args.has_credit_history === false || args.employment === "student";
  const notEligible = CARDS.filter((c) => !qualifies(c, profile)).map((c) => ({
    name: c.name,
    reason:
      args.age !== undefined && args.age < 21 && c.minCreditScore !== null
        ? "Applicants must be 21 or older for this card"
        : noHistory
          ? "Needs a credit history; customer has none"
          : args.monthly_income_inr === undefined
            ? "Income range not known yet"
            : args.employment === "self-employed"
              ? `Needs ITR income of Rs ${c.minAnnualIncomeSelfEmployed.toLocaleString("en-IN")}+ a year`
              : `Needs net income of Rs ${c.minMonthlyIncomeSalaried.toLocaleString("en-IN")}+ a month`,
  }));
  const ranked = [tree.primary, tree.alternative]
    .filter((c): c is Card => !!c)
    .map((c) => ({
      name: c.name,
      job: c.tagline,
      fees: feeWords(c),
      rewards: c.rewards,
      benefits: c.benefits,
      eligibility:
        c.minCreditScore === null
          ? "No credit history needed; needs a fixed deposit of Rs 10,000 or more; age 18+"
          : `Age 21+; salaried Rs ${c.minMonthlyIncomeSalaried.toLocaleString("en-IN")}+ a month or self-employed ITR Rs ${c.minAnnualIncomeSelfEmployed.toLocaleString("en-IN")}+ a year; credit score about ${c.minCreditScore}+`,
    }));
  if (!ranked.length)
    return { recommendations: [], decision_path: tree.path, not_eligible: notEligible, next: tree.ask, note: "No personal recommendation yet. First answer what the customer asked: if they asked which card is for a need (online shopping, travel, fuel), name the one card built for that need and its main benefit and fees, and say whether they qualify depends on income; answer fee or feature questions from the knowledge base. Then do what 'next' says." };
  return {
    recommendations: ranked,
    decision_path: tree.path,
    needs_not_covered: tree.notCovered,
    not_eligible: notEligible,
    note: "Lead with the first card and say why in plain words from decision_path; mention the second as an option. State the fees. Describe ONLY the rewards and benefits listed for each card; never claim a card helps with a need it isn't built for. For each needs_not_covered item, say plainly that this card doesn't cover it and what the right card needs. Never pitch a not_eligible card. Never promise approval.",
  };
}

function findCard(name: string | undefined): Card | undefined {
  if (!name) return undefined;
  const n = name.toLowerCase();
  return CARDS.find((c) => c.name.toLowerCase() === n) ?? CARDS.find((c) => n.includes(c.id.split("-")[0]) || c.name.toLowerCase().includes(n) || n.includes(c.name.toLowerCase().replace("aakash ", "").replace(" card", "")));
}

function contactFor(customer: Customer, channel: string | undefined): { channel: "sms" | "email" | "chat"; to: string } {
  if (channel === "chat") return { channel: "chat", to: "this conversation" };
  if (channel === "email" && customer.email) return { channel: "email", to: customer.email };
  if (customer.mobile) return { channel: "sms", to: customer.mobile };
  if (customer.email) return { channel: "email", to: customer.email };
  return { channel: "chat", to: "this conversation" }; // no consented contact: share it in the chat
}

/**
 * Send a link to the customer in their preferred language: by SMS or email when they have consented
 * contact details, and always as a card in this chat. Each copy gets its own tracked link, so we can see
 * which one was opened. Returns the link for the chat card.
 */
async function deliver(
  ctx: ToolContext,
  o: { kind: Message["kind"]; template: TemplateKind; vars: Record<string, string | number | undefined>; link: string; ref: NonNullable<Message["ref"]>; channel?: string },
) {
  const c = ctx.customer;
  const lang = c.language;
  const contact = contactFor(c, o.channel);
  const body = render(o.template, lang, { name: c.name ?? "Customer", ...o.vars });
  let primary: Message | null = null;
  if (contact.channel !== "chat") primary = await sendMessage({ customerId: c.id, channel: contact.channel, to: contact.to, kind: o.kind, link: o.link, body, ref: o.ref, language: lang });
  const chat = await sendMessage({ customerId: c.id, channel: "chat", to: "this conversation", kind: o.kind, link: o.link, body, ref: o.ref, language: lang });
  return { chatLink: chat.trackedLink ?? o.link, channel: contact.channel, to: contact.to, primary };
}

/** Save a consented mobile number, handling a number that already belongs to another customer. */
async function attachMobile(mobile: string, ctx: ToolContext): Promise<{ conflict?: string }> {
  const { call } = ctx;
  const existing = await db.findCustomerByMobile(mobile);
  if (existing && existing.id !== ctx.customer.id) {
    if (!ctx.customer.name || sameName(existing.name, ctx.customer.name)) {
      // Very likely the same person on a new device: link the records, but stored details stay
      // hidden until the caller verifies (knowing a number is not proof of identity).
      const merged = await mergeCustomers(existing, ctx.customer);
      Object.assign(ctx.customer, merged); // same object, so every reference sees the linked record
      call.customerId = merged.id;
      if (call.identity?.status !== "verified") call.identity = { matchedBy: "mobile", status: "unverified", recordName: merged.name, attempts: 0 };
    } else {
      // Same number, different name: never merge and never reveal the other record.
      const note = `Mobile ${mobile.slice(0, 2)}•••••${mobile.slice(-3)} is also on ${existing.id} under a different name`;
      ctx.customer.flags = Array.from(new Set([...(ctx.customer.flags ?? []), note]));
      existing.flags = Array.from(new Set([...(existing.flags ?? []), `Mobile also given by ${ctx.customer.id} under a different name`]));
      await db.saveCustomer(existing);
      ctx.customer.mobile = mobile;
      return { conflict: "This number is already registered with us under a different name. Do not reveal anything about that record. Tell the customer the number will be confirmed with a one-time password on the secure application page, then continue." };
    }
  }
  ctx.customer.mobile = mobile;
  await db.linkMobile(mobile, ctx.customer.id);
  return {};
}

export const REQUIRED_FIELDS = ["name", "mobile", "address_line", "city", "pincode", "employment", "income_range"] as const;
export function missingFields(fields: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((k) => !fields[k]);
}

const NEED_CONTACT = JSON.stringify({
  ok: false,
  error: "No consented mobile number or email yet. Ask for consent and the mobile number (or email), call update_customer with consent=true, then try again.",
});

export async function runTool(name: string, rawArgs: string, ctx: ToolContext): Promise<string> {
  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return JSON.stringify({ error: "Arguments were not valid JSON" });
  }
  const { customer, call, events } = ctx;
  call.toolLog.push(`${name}(${rawArgs.slice(0, 200)})`);

  if (name === "set_preferred_language") {
    const to = String(args.language ?? "");
    if (!["en-IN", "hi-IN", "mr-IN", "gu-IN"].includes(to)) return JSON.stringify({ ok: false, error: "Unsupported language." });
    const said = [...call.transcript].reverse().find((t) => t.role === "user")?.content ?? "";
    if (OTHER_LANGUAGE.test(said) && !NAMES_LANGUAGE[to].test(said))
      return JSON.stringify({ ok: false, error: `They asked for a language you don't speak, not ${to}. Say politely that you can speak Hindi, English, Marathi and Gujarati, and carry on in Hindi (or whichever of these they prefer). Change nothing.` });
    const from = customer.language;
    if (from !== to) {
      customer.language = to;
      call.languageChanges = [...(call.languageChanges ?? []), { from, to, at: new Date().toISOString() }];
      call.toolLog.push(`preferred_language(${from} -> ${to}, on request)`);
    }
    events.push({ kind: "profile", fields: { language: to } });
    const label = { "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi", "gu-IN": "Gujarati" }[to];
    return JSON.stringify({ ok: true, note: `Confirm briefly in ${label}: you'll continue in ${label} and have noted it as their preferred language for messages and future calls.` });
  }

  if (name === "confirm_identity") {
    const { result, customer: next } = await confirmIdentity(args as Record<string, never>, call, customer);
    ctx.customer = next;
    events.push({ kind: "profile", fields: { identity: String(call.identity?.status ?? "") } });
    return JSON.stringify(result);
  }

  if (name === "search_knowledge_base") {
    const query = String(args.query ?? "");
    const hits = search(query, 3);
    events.push({ kind: "faq", query, hits: hits.map((h) => h.title) });
    if (!hits.length) return JSON.stringify({ results: [], note: "Nothing found. Say a specialist will confirm; do not guess." });
    return JSON.stringify({ results: hits.map((h) => h.text) });
  }

  if (name === "recommend_cards") {
    // Income given once on the call stays unless the customer gives a new income: a spending figure
    // ("₹15-20 thousand of diesel a month") must never replace it.
    const said = [...call.transcript].reverse().find((t) => t.role === "user")?.content ?? "";
    const prior = Number(customer.profile.monthly_income_inr ?? NaN);
    const given = Number(args.monthly_income_inr ?? NaN);
    if (Number.isFinite(prior) && Number.isFinite(given) && Math.abs(given - prior) / prior > 0.3 && !INCOME_WORDS.test(said)) args.monthly_income_inr = prior;
    if (Number.isFinite(Number(args.monthly_income_inr))) customer.profile.monthly_income_inr = String(args.monthly_income_inr);
    // Age only if the customer said one (the model has filled in 0 when it didn't know).
    if (args.age !== undefined && (!(Number(args.age) > 0) || !AGE_SAID.test(call.transcript.filter((t) => t.role === "user").map((t) => t.content).join(" ")))) delete args.age;
    // A birth year counts as saying an age; under 18 (by age or birth year) means no card at all.
    const userWords = call.transcript.filter((t) => t.role === "user").map((t) => t.content).join(" ");
    const fromBirth = ageFromBirthYear(userWords);
    if (args.age === undefined && fromBirth !== undefined) args.age = fromBirth;
    if (minorSaid(userWords)) args.age = Math.min(Number(args.age ?? 17), 17);
    // "No credit history" only on the customer's own words; a credit score, EMI, loan or another card means history.
    const words = call.transcript.filter((t) => t.role === "user").map((t) => t.content).join(" ");
    if (HAS_HISTORY.test(words)) args.has_credit_history = true;
    else if (args.has_credit_history === false && !NO_HISTORY.test(words)) delete args.has_credit_history;
    // What the customer told us is saved as soon as it is used, so the application form is pre-filled and
    // Riya never asks again later in the call.
    if (args.employment && args.employment !== "unknown") customer.profile.employment ??= String(args.employment);
    if (Number(args.monthly_income_inr) > 0 && !customer.profile.income_range)
      customer.profile.income_range = args.employment === "self-employed"
        ? `ITR about Rs ${(Number(args.monthly_income_inr) * 12).toLocaleString("en-IN")} a year`
        : `about Rs ${Number(args.monthly_income_inr).toLocaleString("en-IN")} a month`;
    if (args.has_credit_history !== undefined) customer.profile.existing_card ??= args.has_credit_history ? "yes" : "no (first card)";
    if (Array.isArray(args.spend_categories) && args.spend_categories.length) customer.profile.spend_categories ??= (args.spend_categories as string[]).join(", ");
    const result = recommendCards(args as RecommendArgs);
    // Remembered so the chat route can check that any card Riya recommends is one the tree chose.
    customer.profile.tree_cards = result.recommendations.map((r) => r.name).join(" | ");
    events.push({ kind: "recommend", profile: args, cards: result.recommendations.map((r) => r.name) });
    customer.stage = advanceStage(customer.stage, "interested");
    return JSON.stringify(result);
  }

  if (name === "update_customer") {
    if (args.name) args.name = await toLatinName(args.name);
    if (args.city) args.city = await toLatinName(args.city);
    const saved: Record<string, string> = {};
    const str = (k: string) => (args[k] !== undefined && args[k] !== null && String(args[k]).trim() ? String(args[k]).trim() : undefined);
    // A stored name or city is never overwritten until the caller is verified (see IDENTITY).
    const guarded = call.identity?.status === "unverified" || call.identity?.status === "not_verified";
    if (nameProblem(str("name"))) return JSON.stringify({ ok: false, error: nameProblem(str("name")) });
    if (str("name")) {
      if (guarded && customer.name && !sameName(customer.name, str("name"))) {
        if (call.identity?.status === "unverified")
          return JSON.stringify({ ok: false, error: `The record on this device is under a different name. Do not change it: call confirm_identity first (different person, or same person with a different name).` });
        customer.profile.name_given_on_call = saved.name_given_on_call = str("name")!;
      } else customer.name = saved.name = str("name")!;
    }
    if (str("city")) {
      if (guarded && customer.city && call.identity?.status !== "verified") customer.profile.city_given_on_call = saved.city_given_on_call = str("city")!;
      else customer.city = saved.city = str("city")!;
    }
    for (const k of ["employment", "income_range", "spend_categories", "existing_card", "travel", "interested_card"]) {
      const v = str(k);
      if (v) customer.profile[k] = saved[k] = v;
    }
    // Stopping contact never needs consent. A number given only to stop calls goes on the bank's
    // do-not-contact list (to suppress future calls and messages), not into the customer's contact details.
    if (args.stop_reminders === true && args.consent !== true && str("mobile")) {
      const dnc = str("mobile")!.replace(/\D/g, "").slice(-10);
      if (/^[6-9]\d{9}$/.test(dnc)) await db.setFlag(`dnc:${dnc}`, new Date().toISOString());
      delete args.mobile;
    }
    const wantsContact = str("mobile") || str("email");
    if (wantsContact && args.consent !== true) {
      call.compliance.push(event("consent_personal_data", "prevented", "Tried to save contact details without recorded consent.", "Blocked; Riya asks for consent first."));
      return JSON.stringify({ ok: false, error: "Consent not recorded. Ask: 'Do I have your consent to take your mobile number to send you the details?' then call again with consent=true." });
    }
    if (str("mobile")) {
      const mobile = str("mobile")!.replace(/\D/g, "").slice(-10);
      if (!/^[6-9]\d{9}$/.test(mobile)) return JSON.stringify({ ok: false, error: "Not a valid 10-digit Indian mobile number. Ask the customer to repeat it slowly." });
      const { conflict } = await attachMobile(mobile, ctx);
      saved.mobile = mobile;
      if (conflict) {
        events.push({ kind: "profile", fields: saved });
        return JSON.stringify({ ok: true, saved, warning: conflict });
      }
    }
    if (str("email")) customer.email = saved.email = str("email")!;
    if (args.consent === true) customer.profile.contact_consent = saved.contact_consent = new Date().toISOString();
    if (args.stop_reminders === true) {
      customer.profile.reminders_opt_out = saved.reminders_opt_out = new Date().toISOString();
      customer.flags = Array.from(new Set([...(customer.flags ?? []), "Opted out of calls and reminders (on a call)"]));
      // No more calls from the bank either: cancel any callback Riya was going to make.
      for (const b of await db.listCallbacks())
        if (b.customerId === customer.id && (b.direction ?? "riya_calls") === "riya_calls" && ["scheduled", "reminder_sent", "dialing"].includes(b.status)) {
          b.status = "cancelled";
          b.outcome = "Customer asked not to be called";
          await db.saveCallback(b);
        }
    }
    if (Object.keys(saved).length) customer.stage = advanceStage(customer.stage, "engaged");
    events.push({ kind: "profile", fields: saved });
    if (saved.email)
      return JSON.stringify({ ok: true, saved, note: `Read the email address back slowly, spelling the part before the @ letter by letter (${saved.email}), and ask them to confirm it before sending anything to it.` });
    if (args.stop_reminders === true)
      return JSON.stringify({ ok: true, saved, note: "Confirm in one sentence that they won't get sales calls or reminders, give the customer care number, and close politely. Ask nothing further and do not pitch." });
    return JSON.stringify({ ok: true, saved });
  }

  if (name === "start_application") {
    const card = findCard(String(args.card ?? "")) ?? findCard(customer.profile.interested_card);
    if (!card) return JSON.stringify({ ok: false, error: "Unknown card. Use the exact card name." });
    let app = call.applicationId ? await db.getApplication(call.applicationId) : null;
    if (!app || app.status !== "draft") {
      app = {
        id: newId("APP"),
        customerId: customer.id,
        callId: call.id,
        card: card.name,
        fields: {
          name: customer.name ?? "",
          mobile: customer.mobile ?? "",
          email: customer.email ?? "",
          address_line: "",
          city: customer.city ?? "",
          pincode: "",
          employment: customer.profile.employment ?? "",
          employer: "",
          income_range: customer.profile.income_range ?? "",
        },
        status: "draft",
        createdAt: new Date().toISOString(),
      };
    }
    app.card = card.name;
    app.updatedAt = new Date().toISOString();
    await db.saveApplication(app);
    call.applicationId = app.id;
    customer.profile.interested_card = card.name;
    customer.stage = advanceStage(customer.stage, "interested");
    events.push({ kind: "live_application", id: app.id, card: card.name, status: app.status, changed: [] });
    return JSON.stringify({
      ok: true,
      application_id: app.id,
      card: card.name,
      already_filled: Object.fromEntries(Object.entries(app.fields).filter(([, v]) => v)),
      missing_required: missingFields(app.fields),
      note: "The customer can see the form filling in on their screen. Ask for ONE missing field at a time, save it with fill_application, and briefly confirm what you saved. Ask consent before taking mobile or email. Never ask for PAN, Aadhaar, date of birth or bank details.",
    });
  }

  if (name === "fill_application") {
    const app = call.applicationId ? await db.getApplication(call.applicationId) : null;
    if (!app || app.status !== "draft") return JSON.stringify({ ok: false, error: "No live application on this call. Call start_application first." });
    if (args.name) args.name = await toLatinName(args.name);
    const badName = nameProblem(args.name ? String(args.name) : undefined);
    if (badName) return JSON.stringify({ ok: false, error: badName });
    for (const banned of Object.keys(args)) {
      if (/pan|aadhaar|aadhar|dob|birth|account|card_number|otp|cvv/i.test(banned)) {
        call.compliance.push(event("no_sensitive_data", "prevented", `Tried to put '${banned}' into the application on the call.`, "Blocked; identity details are verified by the customer through DigiLocker."));
        return JSON.stringify({ ok: false, error: "That field cannot be collected on a call." });
      }
    }
    const str = (k: string) => (args[k] !== undefined && args[k] !== null && String(args[k]).trim() ? String(args[k]).trim() : undefined);
    const changed: string[] = [];
    const errors: string[] = [];
    const set = (k: string, v: string) => {
      if (app.fields[k] !== v) changed.push(k);
      app.fields[k] = v;
    };
    if ((str("mobile") || str("email")) && args.consent !== true && !customer.profile.contact_consent) {
      call.compliance.push(event("consent_personal_data", "prevented", "Tried to save contact details without recorded consent.", "Blocked; Riya asks for consent first."));
      errors.push("Ask for consent before saving mobile or email, then call again with consent=true.");
    } else {
      if (args.consent === true && !customer.profile.contact_consent) customer.profile.contact_consent = new Date().toISOString();
      if (str("mobile")) {
        const m = str("mobile")!.replace(/\D/g, "").slice(-10);
        if (/^[6-9]\d{9}$/.test(m)) {
          set("mobile", m);
          const { conflict } = await attachMobile(m, ctx);
          app.customerId = ctx.customer.id;
          if (conflict) errors.push(conflict);
        } else errors.push("Mobile is not a valid 10-digit Indian number; ask them to repeat it slowly.");
      }
      if (str("email")) {
        const e = str("email")!.replace(/\s+at\s+/i, "@").replace(/\s+dot\s+/gi, ".").replace(/\s/g, "").toLowerCase();
        if (/^[^@]+@[^@]+\.[a-z]{2,}$/.test(e)) {
          set("email", e);
          customer.email = e;
        } else errors.push("Email doesn't look valid; ask them to spell it.");
      }
    }
    if (str("pincode")) {
      const pin = str("pincode")!.replace(/\D/g, "");
      if (/^[1-9]\d{5}$/.test(pin)) set("pincode", pin);
      else errors.push("PIN code must be 6 digits; ask them to repeat it.");
    }
    for (const k of ["name", "address_line", "city", "employment", "employer", "income_range"]) if (str(k)) set(k, str(k)!);
    // The application needs the full name as on PAN; Riya addresses the customer by first name.
    if (str("name") && !customer.name) customer.name = firstName(str("name"));
    if (str("name")) customer.profile.full_name = str("name")!;
    if (str("city")) customer.city = str("city");
    if (str("employment")) customer.profile.employment = str("employment")!;
    if (str("income_range")) customer.profile.income_range = str("income_range")!;
    app.updatedAt = new Date().toISOString();
    await db.saveApplication(app);
    customer.stage = advanceStage(customer.stage, "engaged");
    events.push({ kind: "live_application", id: app.id, card: app.card, status: app.status, changed });
    return JSON.stringify({ ok: errors.length === 0, saved: changed, errors, missing_required: missingFields(app.fields) });
  }

  if (name === "submit_application") {
    const app = call.applicationId ? await db.getApplication(call.applicationId) : null;
    if (!app || app.status !== "draft") return JSON.stringify({ ok: false, error: "No live application to submit. Call start_application first." });
    const card = findCard(app.card)!;
    const missing = missingFields(app.fields);
    if (missing.length) return JSON.stringify({ ok: false, error: `Still missing: ${missing.join(", ")}. Ask for them first.` });
    if (!ctx.feesDisclosed) {
      call.compliance.push(event("fee_disclosure", "prevented", "Submission attempted before fees were stated.", "Blocked; Riya states the fees first."));
      return JSON.stringify({ ok: false, error: `State the fees first: ${feeWords(card)}; interest 3.6% a month only if the bill is not paid in full. Then ask again for their yes.` });
    }
    if (card.minCreditScore !== null && args.credit_check_consent !== true)
      return JSON.stringify({ ok: false, error: "Ask for consent to check their credit report with a credit bureau (needed to decide on the application), then call again with credit_check_consent true." });
    if (args.details_read_back !== true) return JSON.stringify({ ok: false, error: "Read the details back to the customer and ask them to confirm they are correct first." });
    if (args.customer_confirmed !== true) {
      call.compliance.push(event("explicit_consent_card", "prevented", "Submission attempted without the customer's explicit yes.", "Blocked; Riya must ask clearly and wait for a yes."));
      return JSON.stringify({ ok: false, error: "Ask clearly: 'Shall I submit your application now?' and wait for a clear yes." });
    }
    const now = new Date().toISOString();
    app.status = "submitted";
    app.submittedVia = "call";
    app.submittedAt = now;
    app.updatedAt = now;
    app.consents = {
      application: `Verbal yes on recorded call ${call.id}`,
      fees_and_terms: "Fees and key terms stated on the call; full MITC sent by SMS",
      bureau: card.minCreditScore === null ? "Not needed (secured card)" : `Given verbally on recorded call ${call.id}`,
      at: now,
    };
    call.compliance.push(event("explicit_consent_card", "info", "Customer gave an explicit, recorded yes after the details and fees were read back.", "Application submitted on the call."));
    addJourney(app, "submitted", "on the call");
    const sent = await deliver(ctx, { kind: "application", template: "application_submitted", vars: { card: card.name, id: app.id }, link: `${ctx.baseUrl}/apply/${app.id}`, ref: { type: "app", id: app.id } });
    addJourney(app, "link_sent", "for DigiLocker verification");
    await db.saveApplication(app);
    events.push({ kind: "application", id: app.id, card: card.name, link: sent.chatLink, channel: sent.channel, to: sent.to });
    customer.stage = advanceStage(customer.stage, "application_submitted");
    events.push({ kind: "live_application", id: app.id, card: card.name, status: "submitted", changed: [] });
    return JSON.stringify({
      ok: true,
      application_id: app.id,
      note: "Tell the customer: application submitted, reference number (read it out), approval depends on the bank's checks, and the one remaining step is identity verification with DigiLocker using the button on their screen or the SMS link. Say nothing is paid now: the joining fee is charged only if approved, on the first statement. Only for the Starter Secured Card, offer the fixed-deposit payment link.",
    });
  }

  if (name === "create_application") {
    const card = findCard(String(args.card ?? "")) ?? findCard(customer.profile.interested_card);
    if (!card) return JSON.stringify({ ok: false, error: "Unknown card. Use the exact card name." });
    if (args.customer_confirmed === true && !customerAgreedToApply(call)) {
      call.compliance.push(event("explicit_consent_card", "prevented", "Application link attempted, but the customer's last words were not a yes to applying.", "Blocked in code; Riya must ask and wait for a clear yes."));
      return JSON.stringify({ ok: false, error: "The customer's last message is not a yes to applying (a goodbye or a thank-you is not consent). Do not send an application link. If they want one, they will ask; you may ask once." });
    }
    if (args.customer_confirmed !== true) {
      call.compliance.push(event("explicit_consent_card", "prevented", "Application attempted without the customer's explicit yes.", "Blocked; Riya must ask for explicit confirmation."));
      return JSON.stringify({ ok: false, error: "The customer has not explicitly agreed to apply. Ask clearly and wait for a yes." });
    }
    // A self-service link isn't an application: the customer applies on the form, which shows the fees
    // and key facts. If Riya hasn't stated the fees yet, she must in this same reply (checked in the chat
    // route before anything is spoken), so the customer who asked for the link doesn't have to ask twice.
    const feesDue = !ctx.feesDisclosed;
    if (feesDue)
      call.compliance.push(event("fee_disclosure", "info", "Customer asked for the application link before hearing the fees.", "Link sent with the joining fee, annual fee and interest stated in the same reply; the form repeats them before submission."));
    const app: Application = {
      id: newId("APP"),
      customerId: customer.id,
      callId: call.id,
      card: card.name,
      fields: {
        name: customer.name ?? "",
        mobile: customer.mobile ?? "",
        email: customer.email ?? "",
        city: customer.city ?? "",
        employment: customer.profile.employment ?? "",
        income_range: customer.profile.income_range ?? "",
        language: call.language,
      },
      status: "sent",
      createdAt: new Date().toISOString(),
    };
    const sent = await deliver(ctx, { kind: "application", template: "application_link", vars: { card: card.name }, link: `${ctx.baseUrl}/apply/${app.id}`, ref: { type: "app", id: app.id }, channel: args.channel as string | undefined });
    addJourney(app, "link_sent", sent.channel === "chat" ? "in chat" : `by ${sent.channel} and in chat`);
    await db.saveApplication(app);
    call.applicationId = app.id;
    customer.stage = advanceStage(customer.stage, "application_sent");
    customer.profile.interested_card = card.name;
    events.push({ kind: "application", id: app.id, card: card.name, link: sent.chatLink, channel: sent.channel, to: sent.to });
    return JSON.stringify({ ok: true, application_id: app.id, shared: sent.channel === "chat" ? "in this chat" : `by ${sent.channel} and in this chat`, note: "Tell the customer where the link is (in this chat, and by SMS if sent). The form is pre-filled; identity checks happen only on that secure page." + (feesDue ? ` You have NOT stated the fees yet: in this reply also say the fees: ${feeWords(card)}, charged only if approved, and that interest applies only if the bill isn't paid in full.` : "") });
  }

  if (name === "send_payment_link") {
    const card = findCard(String(args.card ?? "")) ?? findCard(customer.profile.interested_card);
    if (!card) return JSON.stringify({ ok: false, error: "Unknown card." });
    const secured = card.minCreditScore === null;
    // Fees are collected only for an application the customer has submitted (the fixed deposit for the
    // secured card can be funded once the application exists).
    if (!secured)
      return JSON.stringify({
        ok: false,
        nothing_to_pay: true,
        say: `Nothing is paid now. The ${card.name} joining fee of Rs ${card.joiningFee} plus 18% GST (Rs ${Math.round(card.joiningFee * 1.18)} in total) is charged only if the card is approved, and appears on the card's first statement. If the application is not approved, nothing is charged. If an approved card is never activated, the bank closes it within 30 days at no cost (RBI rule).`,
      });
    const myApps = (await db.listApplications()).filter((a) => a.customerId === customer.id);
    if (!myApps.some((a) => a.status === "submitted" || (secured && a.card === card.name)))
      return JSON.stringify({ ok: false, error: "A payment link can be sent only after the application is submitted. Offer to complete the application first (live on this call or by link)." });
    const amount = 10000;
    const purpose = `Fixed deposit for ${card.name}`;
    const forApp = myApps.filter((a) => a.card === card.name).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    const pay: Payment = { id: newId("PAY"), customerId: customer.id, amount, purpose, card: card.name, applicationId: forApp?.id ?? call.applicationId, status: "pending", createdAt: new Date().toISOString() };
    const sent = await deliver(ctx, { kind: "payment", template: "payment_link", vars: { amount: `Rs ${amount.toLocaleString("en-IN")}`, purpose }, link: `${ctx.baseUrl}/pay/${pay.id}`, ref: { type: "pay", id: pay.id }, channel: args.channel as string | undefined });
    addJourney(pay, "link_sent", sent.channel === "chat" ? "in chat" : `by ${sent.channel} and in chat`);
    await db.savePayment(pay);
    events.push({ kind: "payment", id: pay.id, amount, link: sent.chatLink, channel: sent.channel, to: sent.to });
    return JSON.stringify({ ok: true, amount, purpose, say: "This is a Rs 10,000 fixed deposit in the customer's name that backs the card, not a fee; it earns interest and is returned when the card is closed.", shared: sent.channel === "chat" ? "in this chat" : `by ${sent.channel} and in this chat` });
  }

  if (name === "schedule_callback") {
    // A callback reminder has to reach the customer, so it needs a consented mobile or email.
    if (!customer.mobile && !customer.email) return NEED_CONTACT;
    const contact = contactFor(customer, "sms");
    const saidLast = [...call.transcript].reverse().slice(0, 4).filter((t) => t.role === "user").map((t) => t.content).join(" ");
    if (args.when_india) args.when_india = fixMeridiem(String(args.when_india), saidLast);
    const when = parseIndiaLocal(String(args.when_india ?? ""));
    if (!when) return JSON.stringify({ ok: false, error: "Give when_india as YYYY-MM-DDTHH:mm in India time, worked out from the current date and time." });
    const specialist = args.with_specialist === true;
    const check = checkCallbackSlot(when, { specialist, outsideHoursConsent: args.outside_hours_consent === true });
    if (!check.ok) {
      call.toolLog.push(`callback_slot_refused(${String(args.when_india)}, ${specialist ? "specialist" : "riya"})`);
      return JSON.stringify({ ok: false, booked: false, asked_for: formatIndia(when), error: check.error, needs_consent: check.needsConsent ?? false, slots_to_offer: check.alternatives?.map((a) => a.label), slots_when_india: check.alternatives?.map((a) => a.when_india) });
    }
    if (args.customer_agreed === true && !saidYesToTime(call))
      return JSON.stringify({ ok: false, error: "The customer's last message is not a yes to this time (it is a question or something else). Answer what they said first, then ask them to confirm the time. Nothing is booked." });
    if (args.customer_agreed !== true)
      return JSON.stringify({ ok: false, booked: false, error: `Nothing is booked yet. Ask the customer: "Shall I book the callback for ${formatIndia(when)}?" and book only after a clear yes.` });
    const topic = String(args.topic ?? customer.profile.interested_card ?? "credit cards").slice(0, 120);
    const cb = {
      id: newId("CB"),
      customerId: customer.id,
      callId: call.id,
      dueAt: when.toISOString(),
      requested: String(args.as_said ?? "").slice(0, 80),
      topic,
      card: customer.profile.interested_card,
      language: call.language,
      specialist,
      outsideHoursConsent: check.outsideDefaultHours || undefined,
      status: "scheduled" as const,
      createdAt: new Date().toISOString(),
    };
    const label = formatIndia(when);
    customer.profile.callback = label;
    const plan = await startSmsPlan({ ...cb, direction: "riya_calls" }, ctx.baseUrl);
    customer.stage = advanceStage(customer.stage, "callback");
    events.push({ kind: "callback", time: label });
    return JSON.stringify({ ok: true, booked_for: label, caller: specialist ? "a specialist" : "Riya (AI)", outside_default_hours_with_consent: check.outsideDefaultHours, reference: cb.id, messages: smsSummary(plan), note: "Confirm the day, time and who will call back in words, and that they'll get a reminder message before it." });
  }

  if (name === "log_data_request") {
    const kind = ["erasure", "access", "correction", "withdraw_consent"].includes(String(args.kind)) ? String(args.kind) : "erasure";
    const at = new Date().toISOString();
    customer.flags = Array.from(new Set([...(customer.flags ?? []), `Data request (${kind.replace("_", " ")}) on ${formatIndia(at)}: for the grievance officer`]));
    if (kind === "erasure" || kind === "withdraw_consent") {
      customer.profile.reminders_opt_out ??= at;
      delete customer.profile.contact_consent;
    }
    call.compliance.push(event("no_sensitive_data", "info", `Customer made a data ${kind} request.`, "Logged for the bank's grievance officer to action under the DPDP Act; messages stopped."));
    return JSON.stringify({ ok: true, reference: `DPR-${call.id.slice(-6)}`, say: "Confirm the request is logged with this reference, that the bank's grievance officer (privacy@aakashbank.example) will process it and confirm, that some records must be kept by law (for example call recordings and KYC for a set period), and that no further marketing messages will be sent. Do not claim anything is already deleted or that nothing is stored." });
  }

  if (name === "note_customer_callback") {
    // The customer says THEY will call back. Riya answers 24/7, so any time is fine; nothing to check.
    const said = [...call.transcript].reverse().find((t) => t.role === "user")?.content ?? "";
    if (ASKED_TO_BE_CALLED.test(said) && !WILL_CALL.test(said))
      return JSON.stringify({ ok: false, error: "The customer asked to BE called ('call me'), so Riya calls them: use schedule_callback with customer_agreed false to check the time, and answer from its result." });
    const saidLast = [...call.transcript].reverse().slice(0, 4).filter((t) => t.role === "user").map((t) => t.content).join(" ");
    if (args.when_india) args.when_india = fixMeridiem(String(args.when_india), saidLast);
    const when = parseIndiaLocal(String(args.when_india ?? ""));
    if (!when) return JSON.stringify({ ok: false, error: "Give when_india as YYYY-MM-DDTHH:mm in India time, worked out from the current date and time. If they gave no time, just thank them; nothing needs noting." });
    if (when.getTime() < Date.now() - 5 * 60_000) return JSON.stringify({ ok: false, error: "That time has already passed. Check the date with the customer." });
    const topic = String(args.topic ?? customer.profile.interested_card ?? "credit cards").slice(0, 120);
    const cb: Callback = {
      id: newId("CB"),
      customerId: customer.id,
      callId: call.id,
      dueAt: when.toISOString(),
      requested: String(args.as_said ?? "").slice(0, 80),
      topic,
      card: customer.profile.interested_card,
      language: call.language,
      direction: "customer_calls",
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    await db.saveCallback(cb);
    const label = formatIndia(when);
    const hasContact = Boolean(customer.mobile || customer.email);
    const plan = hasContact ? await startSmsPlan(cb, ctx.baseUrl) : [];
    events.push({ kind: "callback", time: label });
    return JSON.stringify({
      ok: true,
      noted_for: label,
      messages: hasContact ? smsSummary(plan) : "No consented mobile number, so no reminder can be sent. You may ask once whether they'd like a reminder by SMS (with consent to use their number).",
      note: "Thank them, confirm the day and time, and say Riya is available 24/7, so they can call any time. Do not mention calling hours.",
    });
  }

  if (name === "send_info") {
    const card = findCard(String(args.card ?? "")) ?? findCard(customer.profile.interested_card);
    if (!card) return JSON.stringify({ ok: false, error: "Unknown card." });
    const sent = await deliver(ctx, {
      kind: "info",
      template: "card_info",
      vars: { card: card.name, tagline: card.tagline, jf: `Rs ${card.joiningFee}`, af: `Rs ${card.annualFee}`, waiver: card.feeWaiver },
      link: `${ctx.baseUrl}/cards/${card.id}`,
      ref: { type: "card", id: card.id },
      channel: args.channel as string | undefined,
    });
    events.push({ kind: "info", card: card.name, channel: sent.channel, to: sent.to, link: sent.chatLink });
    return JSON.stringify({ ok: true });
  }

  if (name === "end_call") {
    ctx.ended = true;
    events.push({ kind: "end", reason: String(args.reason ?? "") });
    return JSON.stringify({ ok: true, note: "The call will end after your closing line is spoken. Reply with nothing further." });
  }

  return JSON.stringify({ error: `Unknown tool ${name}` });
}
