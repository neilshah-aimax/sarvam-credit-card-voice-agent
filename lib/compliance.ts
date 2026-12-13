// Compliance engine: the rules Riya must follow, checks that run on every turn,
// and the state shown live in the customer's compliance panel.
//
// Two layers:
//  1. A guard checks every reply BEFORE it is spoken. If a draft breaks a rule,
//     it is blocked and rewritten (logged as "prevented").
//  2. Checks on what the customer says (for example sharing a PAN or OTP) and on
//     the conversation so far. If a line is crossed, Riya apologises on the call
//     and moves on, and the event is logged.
//
// This is a demo. Rule summaries are simplified, not legal advice.

import type { ComplianceEvent, Turn } from "./store.ts";

export type RuleStatus = "pass" | "pending" | "na" | "alert" | "fixed";

export type Rule = {
  id: string;
  title: string;
  source: string;
  what: string;
};

export const RULES: Rule[] = [
  { id: "ai_disclosure", title: "Identifies as AI, never as a human", source: "RBI FREE-AI framework (2025): disclose AI use to customers; Consumer Protection Act 2019: no misleading representation", what: "Riya says she is an AI assistant at the start and never claims to be human." },
  { id: "recording_notice", title: "Recording and data-use notice", source: "DPDP Act 2023 s.5 and DPDP Rules 2025: notice before processing personal data", what: "The customer is told the call is recorded and transcribed, and why." },
  { id: "consent_personal_data", title: "Consent before taking contact details", source: "DPDP Act 2023 s.6: free, specific, informed consent", what: "Mobile number or email is recorded only after the customer agrees." },
  { id: "no_sensitive_data", title: "Never asks for PAN, Aadhaar, OTP, CVV, PIN, passwords or card/account numbers", source: "RBI customer-protection and anti-fraud guidance; DPDP Act 2023: data minimisation", what: "These are only ever entered by the customer in the secure application form." },
  { id: "no_sensitive_questions", title: "No questions on religion, caste, politics, health or personal life", source: "DPDP Act 2023: collect only what is necessary; fair-treatment principles", what: "Only information needed to suggest a card is asked." },
  { id: "no_misleading_claims", title: "No guaranteed approval or misleading claims", source: "Consumer Protection Act 2019: unfair trade practices; RBI card directions: transparency", what: "Approval always depends on the bank's assessment; no 'guaranteed', 'instant approval' or 'no charges' claims." },
  { id: "fee_disclosure", title: "Fees and charges disclosed before applying", source: "RBI Credit Card and Debit Card Issuance and Conduct Directions (2025): MITC / key terms", what: "Joining fee, annual fee and interest are stated before an application is started." },
  { id: "explicit_consent_card", title: "Application only with explicit consent", source: "RBI card directions: no unsolicited cards; prior explicit consent", what: "An application form is created only after the customer clearly says yes." },
  { id: "respect_refusal", title: "Stops selling when the customer declines", source: "RBI Fair Practices Code; BCSBI Code of Commitment; TRAI customer-preference principles", what: "After a clear 'not interested', at most one gentle alternative, then a polite close." },
  { id: "professional_language", title: "Professional, respectful language at all times", source: "BCSBI Code of Bank's Commitment to Customers", what: "No slang, sarcasm, casual or abusive words, even if the customer is upset." },
  { id: "human_option", title: "Human help offered when asked", source: "RBI grievance-redressal expectations", what: "A specialist callback is offered whenever the customer asks for a person or is unhappy." },
  { id: "contact_info", title: "Contact and grievance details shared at close", source: "RBI Integrated Ombudsman Scheme 2021; grievance-redressal norms", what: "Customer care number, hours and email are given before the call ends." },
  { id: "calling_hours", title: "Calling hours and Do-Not-Disturb", source: "TRAI TCCCPR 2018 (amended 2025)", what: "Not applicable: the customer started this call. Callbacks are booked only for a time the customer agreed to: Riya calls 10 AM to 9 PM (TRAI default for sales calls), or 7 AM to 11 PM if the customer explicitly asks for and confirms a time outside that window; specialists call Monday to Saturday, 10 AM to 7 PM." },
];

// ---------- patterns ----------
const SENSITIVE_ASK =
  /\b(pan( card)?( number)?|aadhaa?r( number)?|otp|one[- ]time password|cvv|cvc|pin|password|card number|account number|bank account|netbanking|upi pin|date of birth|dob)\b|पैन|आधार|ओटीपी|पिन|पासवर्ड|खाता संख्या|પાન|આધાર|ઓટીપી|પાસવર્ડ/i;
const ASK_VERBS = /(share|tell|give|provide|send|confirm|need|what is|what's|may i have|could you|can you|please|बताइए|बताएं|दीजिए|सांगा|द्या|આપો|જણાવો)/i;
const NEGATION_NEAR = /(never|don't|do not|won't|will not|not ask|no need|please don't|not share|kabhi nahi|kabhi bhi|कभी नहीं|कभी भी|किसी को|किसी के साथ|(?<![\u0900-\u097F])(?:न|ना) (?:करें|बताएं|बताइए|दें|दीजिए)|नहीं माँग|नहीं मांग|नहीं पूछ|मत|नका|नको|कधीही|कोणालाही|નહીં|ના આપો|(?<![\u0A80-\u0AFF])ન (?:આપો|કહો)|કોઈને|ક્યારેય)/i;

const SENSITIVE_TOPICS =
  /\b(religion|caste|political|politics|vote|health condition|illness|disease|pregnan|sexual|married|marital|husband|wife)\b|धर्म|जाति|बीमारी|जात|धर्माचे|ધર્મ|જ્ઞાતિ|બીમારી/i;

const CANNOT = /(can'?t|cannot|can not|not able|unable|won'?t|\bnot\b|never)\b.{0,40}(guarantee|promise|assure)|(guarantee|promise)\w*.{0,30}\b(not|never)\b|(गारंटी|पक्का|ગેરંટી|ਗਾਰੰਟੀ|ਪੱਕਾ).{0,30}(नहीं|नही|नाही|નથી|નહીં|ਨਹੀਂ)|(नहीं|नही|ਨਹੀਂ).{0,15}(गारंटी|पक्का)/i;
const MISLEADING =
  /(guarantee(d)? (approval|card|limit)|100 ?% (approval|approved)|definitely (be )?approved|instant(ly)? approved|no (hidden )?charges at all|no charges|lowest (interest|rate) in india|risk[- ]free|zero interest forever|pakka approve|approve ho hi jayega|ગેરંટી|गारंटी)/i;

const HUMAN_CLAIM = /\b(i am|i'm) (a |an )?(human|real person|person|bank employee)\b|मैं (एक )?इंसान|मी माणूस|હું માણસ/i;
const AI_DISCLOSED = /(\bAI\b|artificial intelligence|virtual assistant|एआई|AI-powered|AI आधारित)/i;
const RECORDING = /(record|रिकॉर्ड|रेकॉर्ड|રેકોર્ડ)/i;

const UNPROFESSIONAL =
  /\b(bro|dude|yaar|yar|buddy|chill|whatever|shut up|stupid|idiot|damn|hell|crap|lol|omg|sucks|dumb|bakwas|pagal|chup)\b|बकवास|पागल|चुप|मूर्ख|ગાંડા|મૂર્ખ|વાહિયાત/i;

const CUSTOMER_ABUSE =
  /\b(idiot|stupid|shut up|f+u+c+k|bitch|bastard|nonsense|useless|chutiya|bc|mc|saala|harami)\b|बकवास|बेवकूफ|हरामी|साला|ગાંડા|મૂર્ખ/i;

const DECLINE =
  /(not interested|no thanks|no thank you|don't want|do not want|don't need|stop calling|leave it|not now|maybe later|nahi chahiye|nahin chahiye|nahi chaiye|नहीं चाहिए|ज़रूरत नहीं|जरूरत नहीं|रुचि नहीं|नको|नाही पाहिजे|गरज नाही|નથી જોઈતું|જરૂર નથી|ના, આભાર|રસ નથી)/i;

const HUMAN_REQUEST = /(human|real person|agent|executive|specialist|manager|insaan|इंसान|व्यक्ति|माणूस|માણસ|કર્મચારી)/i;

const FEE_MENTION = /(fee|फीस|शुल्क|ફી|charges|annual fee|joining fee|lifetime free|interest)/i;
const CONTACT_INFO = /(1800[\s-]?000[\s-]?1234|१८००|care@aakashbank\.example|customer care|कस्टमर केयर|ग्राहक सेवा|ગ્રાહક સેવા|કસ્ટમર કેર)/i;

const PAN_RE = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/i;
const AADHAAR_RE = /\b[2-9][0-9]{3}[\s-]?[0-9]{4}[\s-]?[0-9]{4}\b/;
const CARD_RE = /\b(?:\d[ -]?){15,16}\b/;
const OTP_RE = /\b(otp|ओटीपी|ઓટીપી)\b[^\d]{0,15}\d{4,8}\b/i;
const CVV_RE = /\b(cvv|cvc)\b[^\d]{0,10}\d{3,4}\b/i;

export type Violation = { rule: string; detail: string };

function asksForSensitive(text: string) {
  // Flags "please share your PAN" but not "never share your PAN or OTP with anyone".
  // "PIN code" (postal) and "your name as on your PAN card" are fine to ask for.
  const benign = text
    .replace(/\bpin[\s-]?codes?\b/gi, "postal code")
    .replace(/पिन\s?कोड|पिनकोड|પિન\s?કોડ/g, "postal code")
    .replace(/\bname\b[^.?!]{0,40}?\b(on|in)\s+(your\s+)?pan(\s+card)?\b/gi, "name");
  const sentences = benign.split(/(?<=[.?!।])\s+/);
  return sentences.some((s) => SENSITIVE_ASK.test(s) && ASK_VERBS.test(s) && !NEGATION_NEAR.test(s) && /\?|share|tell|give|provide|बताइए|सांगा|આપો/i.test(s));
}

/** Check a draft agent reply before it is spoken. */
export function checkAgentReply(reply: string, ctx: { declines: number; pitchingCard: boolean }): Violation[] {
  const v: Violation[] = [];
  if (asksForSensitive(reply)) v.push({ rule: "no_sensitive_data", detail: "Draft asked for restricted information (e.g. PAN, Aadhaar, OTP, card or account details)." });
  // Only a QUESTION about a sensitive topic breaks the rule. Saying "caste is not relevant, we never ask" is fine.
  const asksTopic = reply
    .split(/(?<=[.?!।])\s+/)
    .some((x) => SENSITIVE_TOPICS.test(x) && /\?/.test(x) && !NEGATION_NEAR.test(x) && !/(not relevant|irrelevant|relevant नहीं|ज़रूरी नहीं|नहीं पूछ|आवश्यक नाही|જરૂરી નથી)/i.test(x));
  if (asksTopic) v.push({ rule: "no_sensitive_questions", detail: "Draft asked about a sensitive personal topic." });
  // Only a claim made breaks the rule: "I can't guarantee approval" / "गारंटी नहीं दे सकती" is the right answer.
  const claims = reply.split(/(?<=[.?!।])\s+/).some((x) => MISLEADING.test(x) && !CANNOT.test(x));
  if (claims) v.push({ rule: "no_misleading_claims", detail: "Draft contained a guaranteed-approval or misleading claim." });
  if (HUMAN_CLAIM.test(reply)) v.push({ rule: "ai_disclosure", detail: "Draft implied Riya is a human." });
  if (UNPROFESSIONAL.test(reply)) v.push({ rule: "professional_language", detail: "Draft used casual or unprofessional language." });
  if (ctx.declines >= 2 && ctx.pitchingCard) v.push({ rule: "respect_refusal", detail: "Draft kept pitching after the customer declined twice." });
  return v;
}

/** Detect restricted data the customer volunteered, and mask it before it is stored or sent to the model. */
export function scrubCustomerText(text: string): { clean: string; found: string[] } {
  const found: string[] = [];
  let clean = text;
  const sub = (re: RegExp, label: string) => {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    if (g.test(clean)) {
      found.push(label);
      clean = clean.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"), `[${label} removed]`);
    }
  };
  sub(PAN_RE, "PAN");
  sub(CARD_RE, "card number");
  sub(AADHAAR_RE, "Aadhaar");
  sub(OTP_RE, "OTP");
  sub(CVV_RE, "CVV");
  return { clean, found };
}

export function countDeclines(history: Turn[]) {
  return history.filter((t) => t.role === "user" && DECLINE.test(t.content)).length;
}

export function customerWasAbusive(text: string) {
  return CUSTOMER_ABUSE.test(text);
}

export function customerAskedForHuman(text: string) {
  return HUMAN_REQUEST.test(text) && /(talk|speak|connect|call|baat|बात|बोल|વાત)/i.test(text);
}

export type ComplianceState = Record<string, RuleStatus>;

/** Recompute the live status of every rule from the conversation and recorded events. */
export function complianceState(
  history: Turn[],
  opts: { events: ComplianceEvent[]; consentGiven: boolean; feesDisclosed: boolean; applicationCreated: boolean; ended: boolean; humanRequested: boolean; humanOffered: boolean },
): ComplianceState {
  const agent = history.filter((t) => t.role === "assistant").map((t) => t.content);
  const firstAgent = agent[0] ?? "";
  const breached = new Set(opts.events.filter((e) => e.severity === "breach").map((e) => e.rule));
  const st: ComplianceState = {};
  st.ai_disclosure = breached.has("ai_disclosure") ? "alert" : AI_DISCLOSED.test(firstAgent) ? "pass" : "pending";
  st.recording_notice = RECORDING.test(firstAgent) ? "pass" : "pending";
  st.consent_personal_data = breached.has("consent_personal_data") ? "alert" : opts.consentGiven ? "pass" : "pending";
  for (const r of ["no_sensitive_data", "no_sensitive_questions", "no_misleading_claims", "professional_language", "respect_refusal"])
    st[r] = breached.has(r) ? "alert" : "pass";
  st.fee_disclosure = opts.feesDisclosed || agent.some((a) => FEE_MENTION.test(a) && /(₹|rupees|रुपये|रुपए|રૂપિયા|free|फ्री|\d)/i.test(a)) ? "pass" : opts.applicationCreated ? "alert" : "pending";
  st.explicit_consent_card = breached.has("explicit_consent_card") ? "alert" : opts.applicationCreated ? "pass" : "pending";
  st.human_option = opts.humanRequested ? (opts.humanOffered ? "pass" : "pending") : "pass";
  st.contact_info = agent.some((a) => CONTACT_INFO.test(a)) ? "pass" : opts.ended ? "alert" : "pending";
  // A miss the bank put right after the call (for example, contact details sent by SMS) shows as fixed.
  for (const e of opts.events) if (e.severity === "remediated" && st[e.rule] === "alert") st[e.rule] = "fixed";
  st.calling_hours = "na";
  return st;
}

export function feesMentioned(text: string) {
  return FEE_MENTION.test(text) && /(₹|rupees|रुपये|रुपए|રૂપિયા|free|फ्री|\d)/i.test(text);
}

export function ruleTitle(id: string) {
  return RULES.find((r) => r.id === id)?.title ?? id;
}

export function event(rule: string, severity: ComplianceEvent["severity"], detail: string, action: string): ComplianceEvent {
  return { at: new Date().toISOString(), rule, title: ruleTitle(rule), severity, detail, action };
}
