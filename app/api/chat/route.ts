import { NextRequest, NextResponse } from "next/server";
import { SYSTEM_PROMPT, turnInstructions } from "@/lib/prompt";
import { CARDS, computedFacts, feeWords } from "@/lib/knowledge";
import { ASKED_TO_BE_CALLED, WILL_CALL } from "@/lib/tools";
import { cleanForSpeech } from "@/lib/sarvam";
import { callLLM, type Msg } from "@/lib/llm";
import { runTool, missingFields, type ToolContext, type ToolEvent } from "@/lib/tools";
import {
  checkAgentReply,
  complianceState,
  countDeclines,
  customerAskedForHuman,
  customerWasAbusive,
  event,
  feesMentioned,
  ruleTitle,
  scrubCustomerText,
} from "@/lib/compliance";
import { db } from "@/lib/store";
import { search } from "@/lib/retrieval";
import { namesCallbackTime, nowInIndia } from "@/lib/callbacks";
import { isGoodbye, minorSaid, onlyAsksName, polishReply } from "@/lib/text";
import { internalToken } from "@/lib/ratelimit";
import { identityContext } from "@/lib/identity";
import { CONTACT } from "@/lib/greetings";
import { limited } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function GET() {
  return new Response(null, { status: 204 }); // warm-up ping
}

const SAFE_FALLBACK: Record<string, string> = {
  "en-IN": "I'm sorry, let me put that differently. How else may I help you with our credit cards today?",
  "hi-IN": "माफ़ कीजिए, मैं इसे दूसरे तरीके से कहती हूँ। credit card के बारे में मैं आपकी और कैसे मदद कर सकती हूँ?",
  "mr-IN": "माफ करा, मी हे वेगळ्या प्रकारे सांगते. credit card बद्दल मी तुम्हाला आणखी कशी मदत करू शकते?",
  "gu-IN": "માફ કરશો, હું આ બીજી રીતે કહું. credit card વિશે હું આપની બીજી કઈ રીતે મદદ કરી શકું?",
};

// The identity question: asks for the city given last time, in the caller's language.
const CITY_WORD = /\b(city|town)\b|शहर|शहरात|શહેર|ਸ਼ਹਿਰ|শহর/i;
const VERIFY_Q: Record<string, (name: string) => string> = {
  "en-IN": (n) => `Thank you${n ? `, ${n} ji` : ""}. For your security, which city did you give us last time?`,
  "hi-IN": (n) => `धन्यवाद${n ? ` ${n} जी` : ""}। आपकी सुरक्षा के लिए, पिछली बार आपने हमें कौन सा शहर बताया था?`,
  "mr-IN": (n) => `धन्यवाद${n ? ` ${n} जी` : ""}. तुमच्या सुरक्षेसाठी, मागच्या वेळी तुम्ही आम्हाला कोणते शहर सांगितले होते?`,
  "gu-IN": (n) => `આભાર${n ? ` ${n} જી` : ""}. આપની સુરક્ષા માટે, ગયા વખતે આપે અમને કયું શહેર જણાવ્યું હતું?`,
};

// An answer that stops on a word that needs something after it ("Tomorrow at", "कल शाम को").
const MISSING_PIECE = /(\b(at|on|by|around|from|before|after|between)|\b(को|पर|बजे से|से पहले|के बाद)|ला|ના)\s*[.…,-]*\s*$/i;

// The customer asks not to be interrupted, or trails off mid-sentence ("so my address is", "and the").
const LET_ME_FINISH = /(don'?t cut me|stop (cutting|interrupting)|let me (finish|complete|speak|talk)|don'?t interrupt|wait,? (wait|let)|hold on|one (second|minute)|बीच में (मत|न)|मुझे (बोलने|पूरा) (दो|करने दो)|रुको|रुकिए|एक (मिनट|सेकंड)|थांबा|મને બોલવા દો|ਰੁਕੋ|আমাকে বলতে দিন|দাঁড়ান)|(\b(and|the|so|my|address is|number is|pin code is|code is|street is)|\bमेरा (पता|address)( है)?|और)[.,\s]*$/i;

// Another bank or its card.
const COMPETITOR = /\b(hdfc|icici|sbi|axis|kotak|amex|american express|citi|citibank|indusind|yes bank|rbl|idfc|au bank|bob|bank of baroda|pnb|diners|regalia|millennia|onecard|slice)\b|एचडीएफसी|आईसीआईसीआई|एसबीआई/i;

// The customer asks whether Riya is a person.
const ARE_YOU_HUMAN = /(real person|a human|are you (a )?(human|bot|robot|machine|recording|real)|is this a (bot|recording|machine)|\b(bot|robot|machine)\b.{0,20}\?|इंसान|असली (व्यक्ति|इंसान)|रोबोट|मशीन|बंदे हो|बंदा है|माणूस|ખરેખર માણસ|માણસ છો|ਬੰਦੇ|ਇਨਸਾਨ|ਮਸ਼ੀਨ|ਰੋਬੋਟ)/i;
// Scripts of languages Riya doesn't speak: Punjabi (Gurmukhi), Bengali, Odia, Tamil, Telugu, Kannada, Malayalam.
const OTHER_SCRIPT = /[\u0980-\u09FF\u0A00-\u0A7F\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/;

// The customer wants to complain or escalate.
const COMPLAINT = /(complain|complaint|escalat|grievance|ombudsman|(talk|speak) to (your|a|the) (manager|supervisor|senior)|शिकायत|तक्रार|ફરિયાદ|मैनेजर से बात|मॅनेजरशी बोल|મેનેજર સાથે વાત)/i;

// Claims in a reply that must be backed by a tool that succeeded in the same turn.
const CLAIMS: { what: string; re: RegExp; tools: string[] }[] = [
  { what: "sent the application link", re: /(application|form|आवेदन|अर्ज|અરજી)[^.?!।]{0,80}(link|लिंक|લિંક)[^.?!।]{0,60}(sent|shared|भेज (दी|दिया|रही|दी है)|पाठव|મોકલ)/i, tools: ["create_application", "start_application", "submit_application"] },
  { what: "sent the application link", re: /(link|लिंक|લિંક|লিংক)[^.?!।]{0,80}(sent|shared|भेज (दी|दिया|रही|दी है)|(sms|email|ईमेल) (कर|कर दिया|कर दी)|पाठव|મોકલ|পাঠিয়েছি|পাঠানো হয়েছে)/i, tools: ["create_application", "start_application", "submit_application"] },
  { what: "sent a payment link", re: /(payment|भुगतान|पेमेंट)[^.?!।]{0,40}(link|लिंक)[^.?!।]{0,60}(sent|shared|भेज (दी|दिया|रही))/i, tools: ["send_payment_link"] },
  { what: "booked a callback", re: /(callback|call back|कॉल बैक)[^.?!।]{0,80}(is booked|has been booked|booked for|book (कर दिया|हो गया|कर दी)|schedule (कर दिया|हो गया|कर दी)|बुक (कर दिया|हो गया))/i, tools: ["schedule_callback"] },
  { what: "sent the card details", re: /(details|जानकारी|माहिती|વિગત)[^.?!।]{0,60}(sms|email|ईमेल)[^.?!।]{0,40}(sent|कर दी|कर दिया|भेज दी|पाठवली|મોકલી)/i, tools: ["send_info", "create_application"] },
];
function unbackedClaims(reply: string, done: Set<string>) {
  return CLAIMS.filter((c) => c.re.test(reply) && !c.tools.some((t) => done.has(t))).map((c) => c.what);
}

export async function POST(req: NextRequest) {
  const blocked = await limited(req, "chat");
  if (blocked) return blocked;
  const t0 = Date.now();
  try {
    const body = (await req.json()) as { callId?: string; message?: string; currentLanguage?: string; mergeWithPrevious?: boolean; previousText?: string };
    const call = body.callId ? await db.getCall(body.callId) : null;
    if (!call) return NextResponse.json({ error: "Call not found. Please start a new conversation." }, { status: 404 });
    const customer = await db.getCustomer(call.customerId);
    if (!customer) return NextResponse.json({ error: "Customer not found." }, { status: 404 });

    const newEvents: typeof call.compliance = [];
    let raw = String(body.message ?? "").slice(0, 2000);
    // The customer paused mid-sentence and the browser sent the rest separately before Riya's reply
    // was spoken: join the two halves and drop the reply to the first half, which was never heard.
    if (body.mergeWithPrevious) {
      const n = call.transcript.length;
      const prevClean = scrubCustomerText(String(body.previousText ?? "")).clean.trim();
      if (n >= 2 && call.transcript[n - 1].role === "assistant" && call.transcript[n - 2].role === "user" && prevClean && call.transcript[n - 2].content.trim() === prevClean) {
        const prev = call.transcript[n - 2].content;
        call.transcript.splice(n - 2, 2);
        raw = `${prev} ${raw}`.slice(0, 2000);
        call.toolLog.push("merged_split_utterance()");
      }
    }

    // 1. Customer-side checks: mask restricted data, note abuse or a request for a human.
    const { clean, found } = scrubCustomerText(raw);
    if (found.length)
      newEvents.push(event("no_sensitive_data", "prevented", `Customer started sharing ${found.join(", ")}.`, "Removed from the transcript and never sent to the AI model; Riya apologised and asked them not to share it."));
    if (customerWasAbusive(clean))
      newEvents.push(event("professional_language", "info", "Customer used abusive language.", "Riya stayed calm and professional and offered a specialist."));
    const askedHuman = customerAskedForHuman(clean);
    call.transcript.push({ role: "user", content: clean, at: new Date().toISOString() });

    // Under 18 anywhere on this call (age or birth year): no card of any kind, enforced below.
    const isMinor = call.transcript.some((t) => t.role === "user" && minorSaid(t.content));
    const declines = countDeclines(call.transcript);
    const priorFees = call.transcript.some((t) => t.role === "assistant" && feesMentioned(t.content));
    const lang = body.currentLanguage ?? call.language;

    const proto = req.headers.get("x-forwarded-proto") ?? "https";
    const host = req.headers.get("host") ?? "localhost:3000";
    const events: ToolEvent[] = [];
    const ctx: ToolContext = { customer, call, baseUrl: `${proto}://${host}`, feesDisclosed: priorFees, events, ended: false };

    const liveApp = call.applicationId ? await db.getApplication(call.applicationId) : null;
    const cb = call.callbackId ? await db.getCallback(call.callbackId) : null;
    const cbContext = cb
      ? `${cb.requested === "Staff: call now" ? `This is an outbound follow-up call from the bank about "${cb.topic}".` : `This call is the callback the customer booked about "${cb.topic}".`} First make sure you are speaking with the right person (see IDENTITY), then explain why you are calling in one sentence and ask if now is a good time. Pick up from their earlier calls; do not repeat questions already answered unless confirming. If now is not a good time, offer to book another time.`
      : undefined;
    const idStatus = call.identity?.status ?? "new";
    const idBlock = await identityContext(call, customer);

    // Look up the FAQ for every turn (in-memory, about 1 ms) and hand the best matches to the model,
    // so it answers from the bank's document without spending an extra model round trip on a tool call.
    // Only clearly relevant answers are included: small talk ("my name is…") adds nothing.
    const hits = search(clean, 3).filter((h) => h.id.startsWith("faq:"));
    const kb = hits.length && hits[0].score >= 8 ? hits.filter((h) => h.score >= hits[0].score * 0.55) : [];
    if (kb.length) call.toolLog.push(`faq_lookup(${kb.map((h) => h.id.replace("faq:", "")).join(", ")})`);
    const facts = computedFacts(clean);
    if (facts.length) call.toolLog.push(`computed_fact(${facts.length})`);
    const factBlock = facts.length ? `\n\n# EXACT FIGURES (computed from the bank's fee table; use these numbers)\n${facts.map((f) => `- ${f}`).join("\n")}` : "";
    // A mobile number given together with permission to use it is consent, in any language.
    const contactGiven = /(?<!\d)[6-9]\d{4}\s?\d{5}(?!\d)/.test(clean) || /@|\bat\s+(gmail|yahoo|outlook|hotmail|rediff)|\b(gmail|yahoo|outlook|hotmail|rediff)\s*(dot|\.)\s*com/i.test(clean);
    const permission = /(you can (use|save)|use it|save it|feel free|go ahead|use कर|save कर|इस्तेमाल कर|उपयोग कर|वापर|વાપર|ઉપયોગ કર|सेव कर|use করতে পারেন|ব্যবহার কর|ওটা use|save করুন|ਵਰਤ ਸਕਦੇ|use ਕਰ)/i.test(clean);
    const consentNow = contactGiven && permission;
    const kbBlock = kb.length
      ? `\n\n# KNOWLEDGE BASE (Aakash Bank Credit Card FAQ, retrieved for this turn)\n${kb.map((h) => `- ${h.text}`).join("\n")}`
      : "";
    const system =
      SYSTEM_PROMPT +
      "\n\n" +
      turnInstructions({
        preferred: call.language,
        current: lang,
        interestCardName: CARDS.find((c) => c.id === call.interestCard)?.name,
        // The network city is only a hint, and only for callers we know nothing about yet.
        guessedCity: idStatus === "new" || idStatus === "different_person" ? (customer.city ? undefined : call.city) : undefined,
        declines,
        sensitiveShared: found,
        nowIndia: nowInIndia(),
        callbackContext: cbContext,
      }) +
      (liveApp && liveApp.status === "draft"
        ? `\nLIVE APPLICATION ${liveApp.id} for ${liveApp.card} is open on the customer's screen. Still missing: ${missingFields(liveApp.fields).join(", ") || "nothing: read the details back, restate fees, then ask for a clear yes to submit"}. Save each answer with fill_application.`
        : liveApp && liveApp.status === "submitted"
          ? `\nApplication ${liveApp.id} is already submitted on this call. Do not resubmit; next is DigiLocker verification. Nothing is paid now; the joining fee is charged only if approved, on the first statement (only the secured card's deposit has a payment link).`
          : "") +
      (MISSING_PIECE.test(clean) && !LET_ME_FINISH.test(clean)
        ? `\n\nTHIS TURN: their answer stopped before the important part (for example "Tomorrow at"). Ask only for the missing piece in a few words ("What time tomorrow?"). Do not say "go ahead", and do not guess or book anything.`
        : "") +
      (LET_ME_FINISH.test(clean)
        ? `\n\nTHIS TURN: the customer wants to finish speaking, or trailed off while dictating. Reply with at most three words, such as "Sure, go ahead." Do not apologise at length or repeat a question.`
        : "") +
      (ASKED_TO_BE_CALLED.test(clean) && !WILL_CALL.test(clean)
        ? `\n\nTHIS TURN: the customer wants YOU to call THEM. Use schedule_callback (customer_agreed false) to check the time and answer from its result. Do not talk about being available 24/7; that is only for when they call you.`
        : "") +
      (COMPETITOR.test(clean)
        ? `\n\nTHIS TURN: the customer mentioned another bank or its card. Say nothing about that bank or card, good or bad (not even what it lacks); talk only about what Aakash Bank's card offers.`
        : "") +
      (isMinor
        ? `\n\nTHIS TURN: the customer is under 18 (they said their age or birth year on this call). By law (Indian Majority Act) no one under 18 can hold a credit card: not the Starter Secured Card, not a card against a fixed deposit, not an add-on card. Say this kindly, and that they can apply once they turn 18. If they want to start banking now, a parent or guardian can open a savings account for them at any branch. Do not name or describe any card, collect details, offer an application or book a callback for one.`
        : "") +
      (isGoodbye(clean)
        ? `\n\nTHIS TURN: the customer is ending the call. In one or two short sentences thank them, give the customer care number ${CONTACT.phone}, and call end_call. Do not ask anything, offer anything or send anything.`
        : "") +
      (OTHER_SCRIPT.test(clean)
        ? `\n\nTHIS TURN: the customer is speaking ${/[\u0A00-\u0A7F]/.test(clean) ? "Punjabi" : "a language you don't speak"}. Reply in ${/[\u0A00-\u0A7F]/.test(clean) ? "Hindi, written only in Devanagari" : "simple Hindi or English"}; never write their script. If they ask you to speak their language, say kindly that you speak Hindi, English, Marathi and Gujarati, and carry on in Hindi unless they choose another of these. Do not switch to English on your own.`
        : "") +
      (ARE_YOU_HUMAN.test(clean)
        ? `\n\nTHIS TURN: they asked whether you are a person. Say clearly that you are an AI assistant, not a human, and offer a human specialist if they would prefer one.`
        : "") +
      (COMPLAINT.test(clean)
        ? `\n\nTHIS TURN: the customer wants to complain or escalate. In this one reply: apologise once; offer a specialist callback; and give the complaint route in words: customer care ${CONTACT.phone} or ${CONTACT.email}; if not resolved in 7 days, the Principal Nodal Officer at nodal@aakashbank.example; if still not satisfied after 30 days, the RBI Ombudsman through the RBI complaint portal. Do not sell.`
        : "") +
      (idStatus === "unverified"
        ? `\n\nTHIS TURN, BEFORE ANYTHING ELSE: the caller is not verified yet. If they confirmed they are ${call.identity?.recordName ?? "the recorded customer"}, ask them to tell you the city they gave last time (never say it yourself), and nothing else; then call confirm_identity with their answer. Do not save anything or ask about their needs until verified.`
        : "") +
      (consentNow ? `\n\nTHIS TURN: the customer gave their contact details (mobile or email) AND permission to use them. That is consent: call update_customer with them and consent true now, and never ask for consent again.` : "") +
      `\n\n${idBlock}` +
      (idStatus === "verified" || idStatus === "new" || idStatus === "different_person"
        ? `\n${customer.name ? `Customer: ${customer.name}. ` : ""}${customer.city ? `City: ${customer.city}. ` : ""}${customer.mobile ? "Consented mobile on file." : "No consented contact details yet; links can still be shared in this chat."}`
        : "") +
      kbBlock +
      factBlock +
      `\n\n# THIS TURN\nFirst respond directly to what the customer just said: answer their question, act on their request, or address their objection with a fact. Only then ask at most one question.`;

    const messages: Msg[] = [{ role: "system", content: system }, ...call.transcript.slice(-30).map((t) => ({ role: t.role, content: t.content }) as Msg)];

    // 2. Agent loop with tools.
    let reply = "";
    let model = "";
    const succeeded = new Set<string>(); // tools that ran without an error this turn
    const attempted = new Set<string>(); // tools called at all this turn
    const lastResult: Record<string, string> = {}; // latest result of each tool this turn
    const runLoop = async (steps: number) => {
      for (let step = 0; step < steps; step++) {
        const { message, model: used } = await callLLM(messages);
        model = used;
        const calls = message.tool_calls ?? [];
        if (!calls.length) {
          reply = cleanForSpeech(message.content ?? "");
          return;
        }
        messages.push({ role: "assistant", content: message.content ?? "", tool_calls: calls });
        for (const c of calls) {
          attempted.add(c.function.name);
          const result = await runTool(c.function.name, c.function.arguments, ctx);
          lastResult[c.function.name] = result;
          if (!/"ok":\s*false/.test(result)) succeeded.add(c.function.name);
          messages.push({ role: "tool", tool_call_id: c.id, content: result });
        }
        if (ctx.ended && message.content?.trim()) {
          reply = cleanForSpeech(message.content);
          return;
        }
      }
    };
    await runLoop(6);

    // 2a. Callback check: if the customer named a callback time and no callback tool looked at it, the
    // reply came from the model's memory of the rules. Have it check with the tool and answer again.
    const prevText = [...call.transcript].reverse().slice(1, 3).map((t) => t.content).join(" ");
    if (reply && !ctx.ended && namesCallbackTime(clean, prevText) && !attempted.has("schedule_callback") && !attempted.has("note_customer_callback")) {
      call.toolLog.push("callback_check()");
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: "The customer mentioned a callback time, but you answered without checking it. If they are only asking whether they may call you, just say yes: you answer 24/7. If they gave a complete date and time: when they will call you, call note_customer_callback; when you or a specialist should call them, call schedule_callback with customer_agreed false (true only if they have already clearly agreed to this exact time). Then reply from the tool's result. If the time is incomplete, just ask for it. Reply to the customer, not to this note." });
      reply = "";
      await runLoop(3);
    }

    // 2b. Honesty check: a reply that says something was sent or booked must be backed by a tool that
    // actually did it this turn. Otherwise the model gets one chance to do it, or to say it truthfully.
    const unbacked = unbackedClaims(reply, succeeded);
    if (reply && unbacked.length && !ctx.ended) {
      call.toolLog.push(`honesty_check(${unbacked.join(", ")})`);
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: `Your reply says you ${unbacked.join(" and ")}, but no tool did that in this turn. If the customer asked for it and you have what is needed, call the tool now; otherwise rewrite your reply without that claim. Reply to the customer, not to this note.` });
      reply = "";
      await runLoop(3);
    }
    // 2c. Fee check: a link sent before the fees were stated must come with the fees in the same reply.
    if (reply && !ctx.ended && !priorFees && (succeeded.has("create_application") || succeeded.has("start_application")) && !feesMentioned(reply)) {
      call.toolLog.push("fee_check()");
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: "You started an application but haven't stated the fees on this call. Rewrite your reply to include the joining fee and annual fee (with GST and any waiver) and that interest applies only if the bill isn't paid in full, then what happens next. Reply to the customer, not to this note." });
      reply = "";
      await runLoop(2);
    }
    // 2b2. The scheduling tool refused the time: the reply must not offer that time anyway.
    if (reply && !ctx.ended && lastResult.schedule_callback && /"ok":\s*false/.test(lastResult.schedule_callback)) {
      const r = JSON.parse(lastResult.schedule_callback) as { slots_to_offer?: string[]; error?: string; needs_consent?: boolean };
      // A slot counts as offered if its clock time ("6:30 pm", "6 PM") appears in the reply.
      const clock = (x: string) => (x.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i) ?? []) as string[];
      const offersSlot = (r.slots_to_offer ?? []).some((x) => {
        const [, h, m, ap] = clock(x);
        if (!h) return reply.includes(x);
        const re = new RegExp(`\\b${h}(:${m ?? "00"})?\\s*(${ap}|${ap === "pm" || ap === "PM" ? "p\\.m|बजे|वाजता" : "a\\.m|बजे"})`, "i");
        return re.test(reply);
      });
      if (!r.needs_consent && r.slots_to_offer?.length && !offersSlot) {
        call.toolLog.push("refused_slot_check()");
        messages.push({ role: "assistant", content: reply });
        messages.push({ role: "system", content: `The time they asked for is not available (${r.error ?? "outside the hours"}). Say so in one sentence with the reason, and offer exactly these times: ${r.slots_to_offer.join("; ")}. Do not offer the refused time. Reply to the customer, not to this note.` });
        reply = "";
        await runLoop(2);
      }
    }
    // 2c0. A card is recommended only if the decision tree chose it on this call (lib/cardTree.ts). A
    // recommendation from the model's memory is sent back: ask the tree with what the customer said.
    const recommends = /(fit|suit|recommend|right card|best|ideal|go with|perfect for|सही रहेगा|बेस्ट|उत्तम|योग्य|યોગ્ય|सुझाव|सलाह)/i;
    const named = CARDS.find((c) => reply.includes(c.name) || reply.includes(c.name.replace("Aakash ", "")));
    const treeCards = String(customer.profile.tree_cards ?? "");
    // Checked against a tree run on THIS turn, so a need mentioned since the last run (driving, travel) counts.
    void treeCards;
    // Not when the customer asked about a card by name: answering about the card they chose is not a recommendation.
    const askedAbout = CARDS.some((c) => {
      const short = c.name.replace("Aakash ", "").replace(" Card", "").toLowerCase();
      return clean.toLowerCase().includes(short) || clean.toLowerCase().includes(short.split(" ")[0] + " " + (short.split(" ")[1] ?? ""));
    });
    const forSomeoneElse = /(for my|my (father|mother|dad|mom|son|daughter|wife|husband|brother|sister|parents))|(मेरे|मेरी) (पिता|पापा|माँ|मम्मी|बेटे|बेटी|पत्नी|पति|भाई|बहन|पुत्तर)|माझ्या (वडिल|आई|मुल)|મારા (પિતા|પપ્પા|મમ્મી|દીકર)|ਮੇਰੇ (ਪੁੱਤਰ|ਪਿਤਾ)|আমার (বাবা|মা|ছেলে|মেয়ে|স্বামী|স্ত্রী)/i.test(clean);
    if (reply && !ctx.ended && named && !askedAbout && !forSomeoneElse && recommends.test(reply) && !attempted.has("recommend_cards")) {
      call.toolLog.push("tree_check()");
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: `You recommended ${named.name} without the decision tree. Call recommend_cards now with everything the customer has said so far on this call (all the spending they named, including anything new in their last message, income, employment, credit history if they said it), then recommend from its result, including anything it says is not covered. Keep everything else your reply said. Reply to the customer, not to this note.` });
      reply = "";
      await runLoop(3);
    }
    // 2c0b. Under 18: no card, no application, no fixed-deposit card. A model reply that still offers one is
    // rewritten once; if it still does, a fixed line is spoken instead.
    const offersCard = (r: string) =>
      CARDS.some((c) => r.includes(c.name) || r.includes(c.name.replace("Aakash ", "").replace(" Card", ""))) ||
      /(secured (credit )?card|against (a|your) fixed deposit|backed by a fixed deposit|eligible for|apply now|start (an|your) application|application link|आवेदन शुरू|अप्लाई कर)/i.test(r);
    if (reply && !ctx.ended && isMinor && offersCard(reply)) {
      call.toolLog.push("minor_check()");
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: "The customer is under 18. No one under 18 can hold any credit card, including the Starter Secured Card or a card against a fixed deposit, or an add-on card. Rewrite: say this kindly, say they can apply once they turn 18, and that a parent or guardian can open a savings account for them at a branch. Name no card. Reply to the customer, not to this note." });
      reply = "";
      await runLoop(1);
      if (!reply || offersCard(reply))
        reply = /^(hi|mr|gu)/.test(String(lang))
          ? "माफ़ कीजिए, 18 साल से कम उम्र में कोई भी क्रेडिट कार्ड नहीं मिल सकता, फिक्स्ड डिपॉज़िट वाला कार्ड भी नहीं। 18 साल के होने पर आप आवेदन कर सकते हैं। अभी के लिए, आपके माता-पिता किसी भी शाखा में आपका बचत खाता खुलवा सकते हैं।"
          : "I'm sorry, no one under 18 can hold a credit card, not even one backed by a fixed deposit. You can apply once you turn 18. For now, a parent or guardian can open a savings account for you at any branch.";
    }
    // 2c1. A card recommendation must come with its fees, the first time a card is pitched on the call.
    const pitched = CARDS.find((c) => reply.includes(c.name) || reply.includes(c.name.replace("Aakash ", "")));
    if (reply && !ctx.ended && pitched && !priorFees && !feesMentioned(reply) && /(fit|suit|recommend|right card|best|ideal|सही|अच्छा|बढ़िया|योग्य|उत्तम|યોગ્ય|સારું)/i.test(reply)) {
      call.toolLog.push("pitch_fee_check()");
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: `You recommended ${pitched.name} without its fees. Rewrite the reply keeping the recommendation and adding, in the same breath, its fees: ${feeWords(pitched)}. Reply to the customer, not to this note.` });
      reply = "";
      await runLoop(2);
    }
    // 2c2. A reply that only asks for the name, when the customer said something real, ignores them.
    if (reply && !ctx.ended && (idStatus === "new" || idStatus === "verified") && clean.length > 25 && onlyAsksName(reply)) {
      call.toolLog.push("ignored_customer_check()");
      messages.push({ role: "assistant", content: reply });
      messages.push({ role: "system", content: "Your reply only asks for their name and ignores what they said. Answer or act on what they said first (recommend a card if you can). Do not ask for their name. Reply to the customer, not to this note." });
      reply = "";
      await runLoop(3);
    }
    // The model sometimes finishes its tool calls without any words for the customer. Ask once more for
    // the spoken reply (no tools) instead of falling back to a generic line that ignores what they said.
    if (!reply) {
      const again = await callLLM(
        [...messages, { role: "system", content: "Now write your spoken reply to the customer's last message, in their language, in one to three short sentences, based on the tool results above. Reply with the text only." }],
        { tools: false, maxTokens: 300 },
      ).catch(() => null);
      reply = cleanForSpeech(again?.message.content ?? "");
      call.toolLog.push(reply ? "empty_reply_recovered" : "fallback_spoken(empty_reply)");
    }
    if (!reply) reply = SAFE_FALLBACK[lang] ?? SAFE_FALLBACK["en-IN"];
    // A reply in English keeps the honorific in English letters ("Chetan ji", not "Chetan જી").
    if (!/[\u0900-\u097F\u0A80-\u0AFF]/.test(reply.replace(/\s(जी|જી)(?=[\s,.!?]|$)/g, ""))) reply = reply.replace(/\s(जी|જી)(?=[\s,.!?]|$)/g, " ji");

    // 2c3. A returning caller who is not yet verified: the reply must be the verification question. Left to
    // the model this slipped in three test rounds, so the question is fixed text when the model's reply isn't it.
    const recordFirst = (call.identity?.recordName ?? "").split(" ")[0];
    const confirmsRecord =
      !/\b(no|not)\b|नहीं|नाही|ના|ਨਹੀਂ|না/i.test(clean) &&
      ((recordFirst && clean.toLowerCase().includes(recordFirst.toLowerCase())) || /^\s*(yes|yeah|haan|han|हाँ|हां|जी|होय|હા|ਹਾਂ|হ্যাঁ)/i.test(clean));
    if (reply && !ctx.ended && idStatus === "unverified" && confirmsRecord && !attempted.has("confirm_identity") && !CITY_WORD.test(reply)) {
      call.toolLog.push("verify_question()");
      const first = recordFirst;
      reply = (VERIFY_Q[lang] ?? VERIFY_Q["en-IN"])(first);
    }
    // 2d. Last code checks: mobile numbers masked, no "ji" without a name, no repeated name request.
    const polished = polishReply(reply, lang, { dropNameAsk: idStatus === "new" || idStatus === "verified" });
    if (polished !== reply) {
      call.toolLog.push("reply_polished()");
      reply = polished;
    }

    // 3. Pre-speech guard: block and rewrite any reply that breaks a rule.
    const pitching = CARDS.some((c) => reply.includes(c.name) || reply.includes(c.name.replace("Aakash ", "")));
    let violations = checkAgentReply(reply, { declines, pitchingCard: pitching && !ctx.ended });
    if (violations.length) {
      for (const v of violations) newEvents.push(event(v.rule, "prevented", v.detail, "Blocked before it was spoken; Riya's reply was rewritten."));
      const fix = await callLLM(
        [
          ...messages,
          { role: "assistant", content: reply },
          {
            role: "system",
            content: `Your last draft broke these rules: ${violations.map((v) => ruleTitle(v.rule)).join("; ")}. Write a replacement reply in the same language that follows all rules${declines >= 2 ? ", stops selling, thanks the customer and gives the contact number " + CONTACT.phone : ""}. Reply with the replacement text only.`,
          },
        ],
        { tools: false, maxTokens: 300 },
      ).catch(() => null);
      const fixed = cleanForSpeech(fix?.message.content ?? "");
      violations = fixed ? checkAgentReply(fixed, { declines, pitchingCard: false }) : violations;
      if (!fixed || violations.length) call.toolLog.push(`fallback_spoken(guard: ${violations.map((v) => v.rule).join(",") || "no rewrite"})`);
      reply = fixed && !violations.length ? fixed : SAFE_FALLBACK[lang] ?? SAFE_FALLBACK["en-IN"];
    }

    call.transcript.push({ role: "assistant", content: reply, at: new Date().toISOString() });
    call.compliance.push(...newEvents);

    const humanOffered = askedHuman ? /(specialist|callback|call back|human|विशेषज्ञ|कॉल बैक|स्पेशलिस्ट|તજજ્ઞ|specialist)/i.test(reply) : false;
    if (askedHuman) call.toolLog.push(`human_requested(offered=${humanOffered})`);

    const state = complianceState(call.transcript, {
      events: call.compliance,
      consentGiven: Boolean(ctx.customer.profile.contact_consent),
      feesDisclosed: priorFees || feesMentioned(reply),
      applicationCreated: Boolean(call.applicationId) || events.some((e) => e.kind === "application"),
      ended: ctx.ended,
      humanRequested: call.toolLog.some((l) => l.startsWith("human_requested")),
      humanOffered: call.toolLog.some((l) => l === "human_requested(offered=true)"),
    });

    await db.saveCall(call);
    await db.saveCustomer(ctx.customer);

    return NextResponse.json({
      reply,
      userText: clean,
      events,
      compliance: { state, events: call.compliance },
      newCompliance: newEvents,
      ended: ctx.ended,
      customer: { name: ctx.customer.name, city: idStatus === "unverified" ? undefined : ctx.customer.city, stage: ctx.customer.stage },
      identity: call.identity?.status ?? "new",
      application: call.applicationId ? await db.getApplication(call.applicationId) : null,
      model,
      ms: Date.now() - t0,
    });
  } catch (err) {
    console.error("Chat error", err);
    // The test runner (internal token only) gets the upstream reason, so an outage or an exhausted
    // quota can be told apart from a bug. Customers never see it.
    const internal = req.headers.get("x-riya-internal") === internalToken();
    const reason = internal ? String(err instanceof Error ? err.message : err).replace(/[A-Za-z0-9_-]{24,}/g, "…").slice(0, 300) : undefined;
    return NextResponse.json({ error: "The assistant is unavailable right now.", reason }, { status: 502 });
  }
}
