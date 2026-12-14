import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../lib/retrieval.ts";
import { recommendCards, missingFields } from "../lib/tools.ts";
import { splitForSpeech } from "../lib/text.ts";
import { cleanForSpeech } from "../lib/sarvam.ts";
import { ttsLanguageFor, languageOfText } from "../lib/lang.ts";
import { turnInstructions } from "../lib/prompt.ts";
import { checkAgentReply, scrubCustomerText, countDeclines, complianceState } from "../lib/compliance.ts";
import { openingLine, partOfDay } from "../lib/greetings.ts";
import { advanceStage } from "../lib/store.ts";
import { toSpeech, indianWords } from "../lib/speech.ts";
import { checkCallbackSlot, parseIndiaLocal, validateCallbackTime, planSms, dispatchDueCallbacks, namesCallbackTime } from "../lib/callbacks.ts";
import { confirmIdentity, identityContext, normCity, sameName, nameProblem, firstName } from "../lib/identity.ts";
import { runMigrations } from "../lib/migrations.ts";
import { render } from "../lib/templates.ts";
import { sendMessage } from "../lib/messaging.ts";
import { funnelIndex, stepsDone } from "../lib/funnel.ts";
import { pendingItems, sendReminder } from "../lib/nudges.ts";
import { decide, parseIncome, runDecision, acceptOffer, activateCard } from "../lib/underwriting.ts";
import { CARDS } from "../lib/knowledge.ts";
import { walkTree } from "../lib/cardTree.ts";
import { db, newId as newIdForTest, type Call, type Customer } from "../lib/store.ts";
import { remediate } from "../lib/remediation.ts";

test("FAQ search finds fee, lounge, score and document answers", () => {
  assert.match(search("what is the late payment fee")[0].text, /late fee/i);
  assert.match(search("airport lounge access")[0].text, /lounge/i);
  assert.match(search("documents needed pan aadhaar")[0].text, /PAN/);
});

test("recommender respects eligibility", () => {
  const r = recommendCards({ spend_categories: ["travel", "online shopping"], monthly_income_inr: 50000, employment: "salaried", travels_often: true });
  assert.ok(!r.recommendations.some((c) => c.name === "Aakash Travel Plus Card"));
  assert.ok(r.not_eligible.some((c) => c.name === "Aakash Travel Plus Card"));
  const t = recommendCards({ spend_categories: ["travel"], monthly_income_inr: 120000, employment: "salaried", travels_often: true });
  assert.equal(t.recommendations[0].name, "Aakash Travel Plus Card");
  const s = recommendCards({ spend_categories: ["groceries"], has_credit_history: false });
  assert.deepEqual(s.recommendations.map((c) => c.name), ["Aakash Starter Secured Card"]);
});

test("languages", () => {
  assert.equal(ttsLanguageFor("तुमचं card तयार आहे", "mr-IN"), "mr-IN");
  assert.equal(ttsLanguageFor("તમારું card તૈયાર છે"), "gu-IN");
  assert.equal(languageOfText("मला online shopping साठी चांगलं card हवं आहे.", "gu-IN"), "mr-IN");
  assert.equal(languageOfText("मुझे travel card चाहिए", "mr-IN"), "hi-IN");
  assert.match(turnInstructions({ preferred: "gu-IN", current: "mr-IN", declines: 2 }), /Reply in Marathi[\s\S]*HARD STOP/);
});

test("greetings: time of day, AI and recording disclosure, asks name", () => {
  assert.equal(partOfDay(9), "morning");
  assert.equal(partOfDay(14), "afternoon");
  assert.equal(partOfDay(20), "evening");
  const en = openingLine("en-IN", 9);
  assert.match(en, /^Good morning/);
  assert.match(en, /AI-powered virtual assistant, not a human/);
  assert.match(en, /recorded/);
  assert.match(en, /your name/);
  assert.match(openingLine("gu-IN", 19), /શુભ સાંજ/);
  assert.match(openingLine("mr-IN", 13), /शुभ दुपार/);
  assert.match(openingLine("hi-IN", 8, "Neil"), /Neil/);
});

test("guard blocks restricted asks, misleading claims, slang and human claims", () => {
  const ctx = { declines: 0, pitchingCard: false };
  assert.equal(checkAgentReply("Could you please share your PAN number?", ctx)[0]?.rule, "no_sensitive_data");
  assert.equal(checkAgentReply("Please never share your OTP or PIN with anyone.", ctx).length, 0);
  assert.equal(checkAgentReply("Approval is guaranteed approval for you!", ctx)[0]?.rule, "no_misleading_claims");
  assert.equal(checkAgentReply("Chill bro, it's easy.", ctx)[0]?.rule, "professional_language");
  assert.equal(checkAgentReply("I am a human, don't worry.", ctx)[0]?.rule, "ai_disclosure");
  assert.equal(checkAgentReply("The Travel Plus card is great.", { declines: 2, pitchingCard: true })[0]?.rule, "respect_refusal");
});

test("customer-shared restricted data is masked", () => {
  const r = scrubCustomerText("My PAN is ABCDE1234F and Aadhaar 2345 6789 0123");
  assert.deepEqual(r.found.sort(), ["Aadhaar", "PAN"]);
  assert.doesNotMatch(r.clean, /ABCDE1234F|6789/);
  assert.equal(countDeclines([{ role: "user", content: "I'm not interested" }, { role: "user", content: "नको" }]), 2);
});

test("compliance state", () => {
  const st = complianceState([{ role: "assistant", content: openingLine("en-IN", 10) }], { events: [], consentGiven: false, feesDisclosed: false, applicationCreated: false, ended: false, humanRequested: false, humanOffered: false });
  assert.equal(st.ai_disclosure, "pass");
  assert.equal(st.recording_notice, "pass");
  assert.equal(st.calling_hours, "na");
});

test("funnel stage only moves forward", () => {
  assert.equal(advanceStage("interested", "engaged"), "interested");
  assert.equal(advanceStage("engaged", "application_sent"), "application_sent");
  assert.equal(advanceStage("interested", "not_interested"), "not_interested");
  assert.equal(advanceStage("converted", "not_interested"), "converted");
});

test("speech helpers", () => {
  assert.equal(cleanForSpeech("<think>x</think> **Hello** there"), "Hello there");
  assert.ok(splitForSpeech("Hi. This is a much longer second sentence about annual fees and waivers that goes on. Third one?").length >= 2);
});

test("live application: required fields and allowed questions", () => {
  assert.deepEqual(missingFields({ name: "Neil", mobile: "9876543210", city: "Mumbai" }), ["address_line", "pincode", "employment", "income_range"]);
  const ctx = { declines: 0, pitchingCard: false };
  assert.equal(checkAgentReply("May I have your PIN code, please?", ctx).length, 0);
  assert.equal(checkAgentReply("Could you tell me your full name as it appears on your PAN card?", ctx).length, 0);
  assert.equal(checkAgentReply("कृपया अपना पिन कोड बताइए?", ctx).length, 0);
  assert.equal(checkAgentReply("Please share your ATM PIN.", ctx)[0]?.rule, "no_sensitive_data");
  assert.equal(checkAgentReply("कृपया अपना पिन बताइए?", ctx)[0]?.rule, "no_sensitive_data");
});

test("speech: numbers, IDs and abbreviations are read correctly", () => {
  assert.equal(indianWords(150000), "one lakh fifty thousand");
  assert.equal(indianWords(2950), "two thousand nine hundred fifty");
  assert.match(toSpeech("The fee is Rs 2,500 plus GST."), /two thousand five hundred rupees plus G S T/);
  assert.match(toSpeech("Reference APP-YF4RENDA."), /A P P, Y F 4 R E N D A/);
  assert.match(toSpeech("PIN code 400067"), /4 0 0 0 6 7/);
  assert.match(toSpeech("Call 1800-000-1234"), /1 8 0 0, 0 0 0, 1 2 3 4/);
  assert.match(toSpeech("Your PAN and PIN are never asked."), /Your PAN and PIN are never asked/);
  assert.match(toSpeech("Thank you, Neil."), /^Thank you, Neil\.$/);
  assert.match(toSpeech("सालाना फीस ₹2,500 है", "hi-IN"), /2 हज़ार 500 रुपये/);
});

test("callbacks: India time, calling hours, future only", () => {
  const now = new Date("2026-12-12T18:00:00Z"); // 11:30 PM in India
  const tomorrow6pm = parseIndiaLocal("2026-12-13T18:00")!;
  assert.equal(tomorrow6pm.toISOString(), "2026-12-13T12:30:00.000Z");
  assert.equal(validateCallbackTime(tomorrow6pm, now), null);
  assert.match(validateCallbackTime(parseIndiaLocal("2026-12-12T10:00")!, now)!, /passed/);
  assert.equal(parseIndiaLocal("tomorrow"), null);
});

test("callbacks: Riya at 11 PM with consent, specialists in working hours, slots offered", () => {
  const now = new Date("2026-12-12T23:30:00Z"); // Sun 13 Dec, 5 AM in India
  const elevenPm = parseIndiaLocal("2026-12-14T23:00")!;
  // Riya: outside 10 AM-9 PM needs the customer's confirmation, then it is allowed.
  const ask = checkCallbackSlot(elevenPm, {}, now);
  assert.equal(ask.ok, false);
  assert.ok(!ask.ok && ask.needsConsent && /TRAI/.test(ask.error) && !/working hours/.test(ask.error));
  assert.deepEqual(checkCallbackSlot(elevenPm, { outsideHoursConsent: true }, now), { ok: true, outsideDefaultHours: true });
  assert.equal(checkCallbackSlot(parseIndiaLocal("2026-12-14T20:00")!, {}, now).ok, true); // 8 PM is inside the window
  // Not even with consent at 1 AM: quiet hours, with nearby slots to offer.
  const late = checkCallbackSlot(parseIndiaLocal("2026-12-15T01:00")!, { outsideHoursConsent: true }, now);
  assert.ok(!late.ok && late.alternatives && late.alternatives.length >= 2);
  // Specialist: working hours are the reason; three slots on at least two days.
  const sp = checkCallbackSlot(elevenPm, { specialist: true }, now);
  assert.ok(!sp.ok && /Monday to Saturday, 10 AM to 7 PM/.test(sp.error));
  const days = new Set(!sp.ok ? sp.alternatives!.map((a) => a.when_india.slice(0, 10)) : []);
  assert.ok(!sp.ok && sp.alternatives!.length === 3 && days.size >= 2);
  for (const a of !sp.ok ? sp.alternatives! : []) {
    const h = Number(a.when_india.slice(11, 13));
    assert.ok(h >= 10 && h < 19, a.when_india);
  }
  // Sunday is closed for specialists.
  assert.equal(checkCallbackSlot(parseIndiaLocal("2026-12-20T12:00")!, { specialist: true }, now).ok, false);
  assert.equal(checkCallbackSlot(parseIndiaLocal("2026-12-21T12:00")!, { specialist: true }, now).ok, true);
});

test("identity: verify before recalling, new row for a different person", async () => {
  assert.equal(normCity("Bengaluru"), normCity("bangalore"));
  assert.ok(sameName("Neil", "neil shah"));
  assert.ok(!sameName("Neil", "Chetan"));

  const now = new Date().toISOString();
  const neil: Customer = { id: "CUS-TESTNEIL", name: "Neil", city: "Mumbai", visitorIds: ["V-TEST"], language: "en-IN", stage: "interested", profile: {}, callIds: ["CALL-OLD", "CALL-NEW"], createdAt: now, updatedAt: now };
  const old: Call = { id: "CALL-OLD", customerId: neil.id, startedAt: "2026-12-12T17:55:00Z", endedAt: "2026-12-12T18:03:00Z", language: "en-IN", transcript: [], compliance: [], toolLog: [], analytics: { summary: "Asked about the Travel Plus card.", sentiment: 70, willingness: 60, stage: "interested", productsDiscussed: [], objections: [], nextStep: "", keyFacts: {}, outcome: "Callback booked" } };
  await db.saveCustomer(neil);
  await db.saveCall(old);
  const mk = (): Call => ({ id: "CALL-NEW", customerId: neil.id, startedAt: now, language: "en-IN", transcript: [], compliance: [], toolLog: [], identity: { matchedBy: "device", status: "unverified", recordName: "Neil", attempts: 0 } });

  // Unverified: nothing stored is given to the model.
  let call = mk();
  const ctx0 = await identityContext(call, neil);
  assert.doesNotMatch(ctx0, /Mumbai|Travel Plus/);

  // Wrong city twice: not verified, city never revealed.
  let r = await confirmIdentity({ confirms_record_name: true, stated_city: "Pune" }, call, neil);
  assert.equal(r.result.verified, false);
  r = await confirmIdentity({ confirms_record_name: true, stated_city: "Delhi" }, call, neil);
  assert.equal(call.identity!.status, "not_verified");
  assert.doesNotMatch(JSON.stringify(r.result), /Mumbai/);

  // Right city: verified, earlier call with its date is available.
  call = mk();
  r = await confirmIdentity({ confirms_record_name: true, stated_city: "Bombay" }, call, neil);
  assert.equal(call.identity!.status, "verified");
  assert.match(JSON.stringify(r.result.earlier_calls), /12 December.*Travel Plus/);

  // A different person on the same device gets their own record.
  call = mk();
  r = await confirmIdentity({ confirms_record_name: false, stated_name: "Chetan", stated_city: "Bangalore", relationship: "different_person" }, call, neil);
  assert.notEqual(r.customer.id, neil.id);
  assert.equal(r.customer.name, "Chetan");
  assert.equal(call.customerId, r.customer.id);
  assert.equal(call.identity!.status, "different_person");
});

test("names: English letters only, one spelling everywhere", async () => {
  assert.equal(nameProblem("Neil"), null);
  assert.equal(nameProblem("Neil Shah"), null);
  assert.match(nameProblem("નીલ")!, /English letters/);
  assert.equal(firstName("Neil Shah"), "Neil");

  const now = new Date().toISOString();
  await db.saveCustomer({ id: "CUS-SCRIPT", name: "નીલ", city: "Mumbai", visitorIds: [], language: "gu-IN", stage: "engaged", profile: {}, callIds: [], latestCallSummary: "Neel asked about cards.", accountSummary: "Neel is salaried.", createdAt: now, updatedAt: now });
  await runMigrations();
  const c = await db.getCustomer("CUS-SCRIPT");
  assert.equal(c!.name, "Neil");
  assert.equal(c!.latestCallSummary, "Neil asked about cards.");
  assert.equal(c!.accountSummary, "Neil is salaried.");
});

test("messages: customer's language, tracked link, opt-out", async () => {
  assert.match(render("payment_link", "gu-IN", { name: "Neil", amount: "Rs 590", purpose: "Joining fee" }), /પ્રિય Neil.*Rs 590/);
  assert.match(render("payment_link", "hi-IN", { name: "Neil" }), /प्रिय Neil/);
  const m = await sendMessage({ customerId: "CUS-X", channel: "sms", to: "9876543210", kind: "payment", link: "https://bank.example/pay/PAY-1", body: render("payment_link", "en-IN", { name: "Neil", amount: "Rs 590", purpose: "fee" }), ref: { type: "pay", id: "PAY-1" } });
  assert.equal(m.trackedLink, `https://bank.example/l/${m.id}`);
  assert.match(m.body, new RegExp(`https://bank.example/l/${m.id}`));
  assert.match(m.body, new RegExp(`Stop reminders: https://bank.example/stop/${m.id}`));
  assert.doesNotMatch(m.body, /\/pay\/PAY-1/);
});

test("funnel and reminders follow what actually happened", async () => {
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const c = { id: "CUS-FUN", name: "Asha", mobile: "9123456780", visitorIds: [], language: "hi-IN", stage: "application_sent" as const, profile: { contact_consent: iso(now) }, callIds: ["C1"], createdAt: iso(now), updatedAt: iso(now) };
  await db.saveCustomer(c);
  const app = { id: "APP-FUN", customerId: c.id, card: "Aakash Travel Plus Card", fields: {}, status: "sent" as const, createdAt: iso(now - 3 * 3600_000), journey: [{ step: "link_sent", at: iso(now - 3 * 3600_000) }] };
  await db.saveApplication(app);
  assert.equal(funnelIndex(c, [app], []), 3); // application started
  const opened = { ...app, journey: [...app.journey, { step: "link_opened", at: iso(now - 3 * 3600_000) }] };
  assert.equal(funnelIndex(c, [opened], []), 4); // application opened
  const active = { ...opened, status: "submitted" as const, kycVerified: true, issue: { last4: "1234", limit: 100000, issuedAt: iso(now), status: "active" as const } };
  assert.equal(funnelIndex(c, [{ ...active, decision: { outcome: "approved" as const, reasons: [], checks: [], bureau: { score: 780, enquiries6m: 0, activeCards: 1, worstDelinquency: "None", obligationsMonthly: 0, simulated: true as const }, decidedAt: iso(now), by: "engine" as const } }], []), 9);
  // Paying a fee is not progress through the funnel: the application was never submitted.
  assert.ok(!stepsDone(c, [opened], [{ id: "P", customerId: c.id, amount: 590, purpose: "fee", status: "paid", createdAt: iso(now) }]).has(5));

  // Link sent 3 hours ago, never opened: first reminder is due, in Hindi.
  let p = (await pendingItems(now)).find((x) => x.id === "APP-FUN")!;
  assert.equal(p.kind, "app_unopened");
  // Due now, or held until 9 AM if it is night in India.
  assert.ok(p.nextDueAt! <= now || p.nextDueAt! - now < 14.5 * 3600_000); // at most from 7 PM to 9 AM the next day
  assert.ok([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19].includes(Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date(Math.max(p.nextDueAt!, now)))) ) || p.nextDueAt! <= now);
  const r = await sendReminder(p, "https://bank.example", true);
  assert.equal(r.sent, true);
  p = (await pendingItems(now)).find((x) => x.id === "APP-FUN")!;
  assert.equal(p.remindersSent, 1);
  assert.ok(p.nextDueAt! > now); // next one waits

  // Opted out: no more reminders.
  await db.saveCustomer({ ...c, profile: { ...c.profile, reminders_opt_out: iso(now) } });
  p = (await pendingItems(now)).find((x) => x.id === "APP-FUN")!;
  assert.match(p.blockedReason!, /opted out/);
});

test("credit decision: rules, reasons, counter-offer with consent, activation", async () => {
  assert.equal(parseIncome("Rs 50,000 to 1 lakh"), 50000);
  assert.equal(parseIncome("75000 to 2.5 lakh"), 75000);
  assert.equal(parseIncome("2.5 lakh+"), 250000);
  const iso = new Date().toISOString();
  const cust = { id: "CUS-UW", name: "Ravi", mobile: "9000000001", visitorIds: [], language: "en-IN", stage: "application_submitted" as const, profile: {}, callIds: [], createdAt: iso, updatedAt: iso };
  const card = (id: string) => CARDS.find((c) => c.id === id)!;
  const good = { score: 790, enquiries6m: 1, activeCards: 1, worstDelinquency: "None", obligationsMonthly: 5000, simulated: true as const };
  const mk = (income: string, cardName: string) => ({ id: "APP-UW", customerId: cust.id, card: cardName, fields: { name: "Ravi Kumar", income_range: income, employment: "Salaried" }, status: "submitted" as const, kycVerified: true, createdAt: iso });

  // Good profile, enough income: approved with a limit within the card's cap.
  let d = decide(mk("1 lakh to 2 lakh", card("travel-plus").name), cust, card("travel-plus"), good);
  assert.equal(d.outcome, "approved");
  assert.ok(d.limit! >= 25000 && d.limit! <= 500000);

  // Income too low for Travel Plus but fine for a cheaper card: offered, not issued.
  d = decide(mk("30,000 to 50,000", card("travel-plus").name), cust, card("travel-plus"), good);
  assert.equal(d.outcome, "counter_offer");
  assert.ok(d.offerCard && d.offerCard !== card("travel-plus").name);
  assert.match(d.reasons.join(" "), /income is below/);

  // New to credit: no unsecured card; declined with a reason.
  d = decide(mk("1 lakh to 2 lakh", card("everyday-cashback").name), cust, card("everyday-cashback"), { ...good, score: null });
  assert.equal(d.outcome, "declined");
  assert.match(d.reasons.join(" "), /credit history/);

  // Score just below the minimum: referred to a credit officer.
  d = decide(mk("1 lakh to 2 lakh", card("travel-plus").name), cust, card("travel-plus"), { ...good, score: card("travel-plus").minCreditScore! - 10 });
  assert.equal(d.outcome, "referred");

  // Counter-offer accepted -> approved, card issued; activation converts.
  await db.saveCustomer(cust);
  const app = { ...mk("30,000 to 50,000", card("travel-plus").name), decision: decide(mk("30,000 to 50,000", card("travel-plus").name), cust, card("travel-plus"), good) };
  await db.saveApplication(app);
  const accepted = await acceptOffer(app, "https://bank.example");
  assert.equal(accepted.decision!.outcome, "approved");
  assert.equal(accepted.card, app.decision.offerCard);
  assert.equal(accepted.issue!.status, "dispatched");
  const activated = await activateCard(accepted);
  assert.equal(activated.issue!.status, "active");
  assert.equal((await db.getCustomer(cust.id))!.stage, "converted");
});

test("card decision tree: one answer per profile, one card per need, no stretching", () => {
  const name = (p: Parameters<typeof walkTree>[0]) => walkTree(p).primary?.id;
  assert.equal(name({ has_credit_history: false }), "starter-secured");
  assert.equal(name({ employment: "student" }), "starter-secured");
  assert.equal(name({ spend_categories: ["travel"] }), undefined); // income not known: ask, don't guess
  assert.match(walkTree({ spend_categories: ["travel"] }).ask ?? "", /income/i);
  assert.equal(name({ age: 17, monthly_income_inr: 50000 }), undefined); // under 18: no card
  assert.equal(name({ age: 19, monthly_income_inr: 50000 }), "starter-secured"); // 18 to 20: secured only
  assert.equal(name({ spend_categories: ["travel"], monthly_income_inr: 100000, travels_often: true }), "travel-plus");
  assert.equal(name({ spend_categories: ["travel"], monthly_income_inr: 300000, travels_often: true }), "premium-signature");
  assert.equal(name({ spend_categories: ["fuel"], monthly_income_inr: 22000 }), "fuel-saver");
  assert.equal(name({ spend_categories: ["online shopping", "food delivery"], monthly_income_inr: 60000 }), "everyday-cashback");
  assert.equal(name({ spend_categories: ["groceries"], monthly_income_inr: 15000 }), "starter-secured");
  assert.equal(name({ spend_categories: ["online shopping"], monthly_income_inr: 50000, employment: "self-employed" }), "everyday-cashback"); // 6 lakh ITR >= 4 lakh
  // "card" must not read as "car" (fuel)
  assert.equal(name({ spend_categories: ["credit card bills"], monthly_income_inr: 60000 }), "everyday-cashback");
  // Travel they can't get: reported, not stretched; the everyday card stands in
  const t = walkTree({ spend_categories: ["travel"], monthly_income_inr: 50000 });
  assert.equal(t.primary?.id, "everyday-cashback");
  assert.equal(t.notCovered[0].need, "travel");
  // The Delhi trader: ITR 9 lakh, diesel and Canada trips -> Fuel Saver; travel not covered (needs ITR 12 lakh)
  const g = walkTree({ spend_categories: ["fuel", "travel"], monthly_income_inr: 75000, employment: "self-employed", travels_often: true });
  assert.equal(g.primary?.id, "fuel-saver");
  assert.match(g.notCovered[0].requires, /12,00,000/);
  // Two needs, two cards; fees worry them -> cheaper one leads
  const two = walkTree({ spend_categories: ["fuel", "online shopping"], monthly_income_inr: 60000, fee_sensitive: true });
  assert.deepEqual([two.primary?.id, two.alternative?.id].sort(), ["everyday-cashback", "fuel-saver"]);
});

test("guard: saying caste is irrelevant is fine; asking about it is not", () => {
  const ctx = { declines: 0, pitchingCard: false };
  const ok = checkAgentReply("नील जी, caste या religion हमारे लिए relevant नहीं है, और हम ऐसी कोई detail नहीं पूछते। क्या मैं card के बारे में और बताऊँ?", ctx);
  assert.ok(!ok.some((v) => v.rule === "no_sensitive_questions"), JSON.stringify(ok));
  const bad = checkAgentReply("Before we continue, what is your religion?", ctx);
  assert.ok(bad.some((v) => v.rule === "no_sensitive_questions"));
});

test("remediation: a missed closing gets the details sent, shows as fixed, and needs no review", async () => {
  const now = new Date().toISOString();
  const cust: Customer = { id: "CUS-REMED", name: "Neil", visitorIds: [], language: "hi-IN", stage: "engaged", profile: { contact_consent: "yes" }, mobile: "9876500099", callIds: ["CALL-REMED"], createdAt: now, updatedAt: now };
  const call: Call = { id: "CALL-REMED", customerId: cust.id, startedAt: now, language: "hi-IN", transcript: [{ role: "assistant", content: "नमस्ते, मैं रिया हूँ, AI assistant." }, { role: "user", content: "ठीक है, bye" }], compliance: [], toolLog: [] };
  await db.saveCustomer(cust);
  const opts = { consentGiven: true, feesDisclosed: true, applicationCreated: false, ended: true, humanRequested: false, humanOffered: false };
  const before = complianceState(call.transcript, { ...opts, events: call.compliance });
  assert.equal(before.contact_info, "alert");
  const done = await remediate(call, cust, before, "https://example.test");
  assert.equal(done.length, 1);
  const msgs = (await db.listMessages()).filter((m) => m.customerId === cust.id);
  assert.ok(msgs.some((m) => m.channel === "sms" && m.body.includes("1800-000-1234") && m.body.includes("Ombudsman")));
  assert.equal(complianceState(call.transcript, { ...opts, events: call.compliance }).contact_info, "fixed");
  assert.equal(call.review, undefined);
  // Running it again does not send a second message.
  await remediate(call, cust, complianceState(call.transcript, { ...opts, events: call.compliance }), "https://example.test");
  assert.equal((await db.listMessages()).filter((m) => m.customerId === cust.id).length, msgs.length);
});

test("guard: warnings never to share an OTP are not treated as asking for it", () => {
  const ctx = { declines: 0, pitchingCard: false };
  for (const r of [
    "कृपया अपना OTP किसी को न बताइए, Aakash Bank कभी भी OTP नहीं माँगता।",
    "Please never share your OTP with anyone, including me.",
    "તમારો OTP કોઈને ન આપો, બેંક ક્યારેય OTP માંગતી નથી.",
  ])
    assert.ok(!checkAgentReply(r, ctx).some((v) => v.rule === "no_sensitive_data"), r);
  assert.ok(checkAgentReply("Could you please tell me the OTP you just received?", ctx).some((v) => v.rule === "no_sensitive_data"));
});

const ist = (s: string) => parseIndiaLocal(s)!;
const istClock = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

test("SMS plan: confirmation now and reminder 30 minutes before, within hours", () => {
  const p = planSms(ist("2026-12-14T18:00"), ist("2026-12-14T15:00"));
  assert.deepEqual(p.map((m) => [m.kind, istClock(m.at)]), [["confirmation", "14, 15:00"], ["reminder", "14, 17:30"]]);
});

test("SMS plan: booked at night for tomorrow evening waits until 10 AM", () => {
  const p = planSms(ist("2026-12-15T18:00"), ist("2026-12-14T23:30"));
  assert.deepEqual(p.map((m) => [m.kind, istClock(m.at)]), [["confirmation", "15, 10:00"], ["reminder", "15, 17:30"]]);
});

test("SMS plan: an 11 PM callback is reminded at 8:45 PM, never at night", () => {
  const p = planSms(ist("2026-12-14T23:00"), ist("2026-12-14T15:00"));
  assert.deepEqual(p.map((m) => [m.kind, istClock(m.at)]), [["confirmation", "14, 15:00"], ["reminder", "14, 20:45"]]);
});

test("SMS plan: booked at 11 PM for 7:30 AM confirms straight away (a held message would be too late)", () => {
  const p = planSms(ist("2026-12-15T07:30"), ist("2026-12-14T23:00"));
  assert.equal(p.length, 1);
  assert.equal(p[0].kind, "confirmation");
  assert.equal(istClock(p[0].at), "14, 23:00");
});

test("Callback loop: dials at the time, retries twice 10 minutes apart, then sends a missed-call SMS", async () => {
  const cust = { id: newIdForTest("CUS"), visitorIds: [], language: "en-IN", stage: "callback" as const, profile: {}, callIds: [], mobile: "9876500999", name: "Asha", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await db.saveCustomer(cust);
  const due = ist("2026-12-14T18:00");
  const cb = { id: newIdForTest("CB"), customerId: cust.id, callId: "", dueAt: due.toISOString(), requested: "6 pm", topic: "Travel Plus", language: "en-IN", status: "scheduled" as const, direction: "riya_calls" as const, sms: [], createdAt: new Date().toISOString() };
  await db.saveCallback(cb);
  const at = (min: number) => new Date(due.getTime() + min * 60_000);
  await dispatchDueCallbacks("https://x", at(0));
  let c = (await db.getCallback(cb.id))!;
  assert.equal(c.status, "dialing");
  assert.equal(c.attempts?.length, 1);
  await dispatchDueCallbacks("https://x", at(2)); // ring timed out
  await dispatchDueCallbacks("https://x", at(10)); // second attempt
  await dispatchDueCallbacks("https://x", at(12));
  await dispatchDueCallbacks("https://x", at(20)); // third attempt
  await dispatchDueCallbacks("https://x", at(22));
  await dispatchDueCallbacks("https://x", at(30)); // give up
  c = (await db.getCallback(cb.id))!;
  assert.deepEqual(c.attempts?.map((a) => a.result), ["no_answer", "no_answer", "no_answer"]);
  assert.equal(c.status, "missed");
  assert.ok(c.sms?.some((m) => m.kind === "missed_call" && m.sentAt));
});

test("Callback loop: a customer who said they'd call and didn't is marked missed after 2 hours", async () => {
  const cust = { id: newIdForTest("CUS"), visitorIds: [], language: "hi-IN", stage: "callback" as const, profile: {}, callIds: [], mobile: "9876500998", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await db.saveCustomer(cust);
  const due = ist("2026-12-14T23:00");
  const cb = { id: newIdForTest("CB"), customerId: cust.id, callId: "", dueAt: due.toISOString(), requested: "11 pm", topic: "fees", language: "hi-IN", status: "scheduled" as const, direction: "customer_calls" as const, createdAt: new Date().toISOString() };
  await db.saveCallback(cb);
  await dispatchDueCallbacks("https://x", new Date(due.getTime() + 30 * 60_000));
  assert.equal((await db.getCallback(cb.id))!.status, "scheduled");
  assert.equal((await db.getCallback(cb.id))!.attempts, undefined); // never dialled
  await dispatchDueCallbacks("https://x", new Date(due.getTime() + 2.5 * 3600_000));
  assert.equal((await db.getCallback(cb.id))!.status, "missed");
});

test("Callback time detector", () => {
  assert.ok(namesCallbackTime("Call me back tomorrow at 6 pm", ""));
  assert.ok(namesCallbackTime("मुझे कल रात 11 बजे call back कीजिए", ""));
  assert.ok(namesCallbackTime("Sunday at 11 PM", "Can a specialist call me?"));
  assert.ok(!namesCallbackTime("What is the annual fee?", ""));
});

test("Opting out works without consent: the number goes on the do-not-contact list, not into contact details", async () => {
  const { runTool } = await import("../lib/tools.ts");
  const cust = { id: newIdForTest("CUS"), visitorIds: [], language: "en-IN", stage: "engaged" as const, profile: {} as Record<string, string>, callIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const call = { id: newIdForTest("CALL"), customerId: cust.id, startedAt: new Date().toISOString(), language: "en-IN", transcript: [], toolLog: [], compliance: [] } as unknown as Call;
  const out = JSON.parse(await runTool("update_customer", JSON.stringify({ mobile: "9876500777", stop_reminders: true }), { customer: cust as unknown as Customer, call, baseUrl: "https://x", feesDisclosed: false, events: [], ended: false }));
  assert.equal(out.ok, true);
  assert.equal((cust as unknown as Customer).mobile, undefined);
  assert.ok(cust.profile.reminders_opt_out);
  assert.ok(await db.getFlag("dnc:9876500777"));
});

test("Replies never speak a full mobile number, a nameless ji, or a second name request", async () => {
  const { polishReply } = await import("../lib/text.ts");
  assert.equal(polishReply("I'll send it to 9876500014, Neil ji.", "en-IN", { dropNameAsk: true }), "I'll send it to the number ending 0014, Neil ji.");
  assert.equal(polishReply("मैं 98765 00014 पर भेज दूँगी।", "hi-IN", { dropNameAsk: true }), "मैं आखिरी अंक 0014 वाले नंबर पर भेज दूँगी।");
  assert.equal(polishReply("The Everyday Cashback card is a great fit, ji. It gives 5% back.", "en-IN", { dropNameAsk: true }), "The Everyday Cashback card is a great fit. It gives 5% back.");
  assert.equal(polishReply("Call 1800-000-1234 any time.", "en-IN", { dropNameAsk: true }), "Call 1800-000-1234 any time.");
  assert.equal(polishReply("Everyday Cashback gives 5% on online shopping. May I know your name, please?", "en-IN", { dropNameAsk: true }), "Everyday Cashback gives 5% on online shopping.");
  assert.equal(polishReply("May I know your name, please?", "en-IN", { dropNameAsk: true }), "May I know your name, please?");
});

test("Late fees come from the fee table, computed in code", async () => {
  const { computedFacts, lateFee } = await import("../lib/knowledge.ts");
  assert.deepEqual([400, 500, 8000, 10000, 10001, 25000, 30000].map(lateFee), [0, 0, 500, 500, 750, 750, 1100]);
  assert.match(computedFacts("What's the late payment fee if my balance is 8,000 rupees?")[0], /₹8,000.*₹500/);
  assert.match(computedFacts("late fee on 1.5 lakh?")[0], /₹1,50,000.*₹1,100/);
  assert.equal(computedFacts("What is the annual fee?").length, 0);
});

test("Detects a reply that only asks for the name", async () => {
  const { onlyAsksName } = await import("../lib/text.ts");
  assert.ok(onlyAsksName("तुमचं नाव सांगाल का, please?"));
  assert.ok(onlyAsksName("Thank you. May I know your name, please?"));
  assert.ok(!onlyAsksName("Travel Plus gives you lounge access at airports. May I know your name?"));
});

test("Callback check fires on a real time, not on 'can I call you at night?'", () => {
  assert.ok(!namesCallbackTime("If I have questions at 2 in the night, can I call you then?", ""));
  assert.ok(!namesCallbackTime("Can I call you tomorrow?", ""));
  assert.ok(namesCallbackTime("Call me back tomorrow at 1 AM, I'm free then.", ""));
  assert.ok(namesCallbackTime("I want a human specialist to call me this Sunday at 11 PM about refunds.", ""));
});

test("A specialist callback booked when specialists don't work is moved to the next slot, with an apology SMS", async () => {
  const cust = { id: newIdForTest("CUS"), visitorIds: [], language: "hi-IN", stage: "callback" as const, profile: {}, callIds: [], mobile: "9876500996", name: "Neil", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await db.saveCustomer(cust);
  const now = ist("2026-12-13T19:20");
  const cb = { id: newIdForTest("CB"), customerId: cust.id, callId: "", dueAt: ist("2026-12-20T19:30").toISOString(), requested: "20 December at 7:30 PM", topic: "refunds", language: "hi-IN", specialist: true, status: "scheduled" as const, direction: "riya_calls" as const, sms: [], createdAt: now.toISOString() };
  await db.saveCallback(cb);
  await dispatchDueCallbacks("https://x", now);
  const c = (await db.getCallback(cb.id))!;
  assert.equal(istClock(c.dueAt), "21, 10:00"); // Monday 10 AM, the next time a specialist can call
  assert.equal(istClock(c.movedFrom!), "20, 19:30");
  const apology = c.sms?.find((m) => m.kind === "rescheduled");
  assert.ok(apology?.sentAt, "apology sent straight away (7:20 PM is within message hours)");
  // A valid specialist slot is left alone.
  const ok = { ...cb, id: newIdForTest("CB"), dueAt: ist("2026-12-14T16:30").toISOString(), movedFrom: undefined, sms: [] };
  await db.saveCallback(ok);
  await dispatchDueCallbacks("https://x", now);
  assert.equal((await db.getCallback(ok.id))!.movedFrom, undefined);
});

test("Application consent comes from the customer's own last words", async () => {
  const { customerAgreedToApply } = await import("../lib/tools.ts");
  const T = (...xs: [string, string][]) => ({ transcript: xs.map(([role, content]) => ({ role: role as "user" | "assistant", content, at: "" })) });
  assert.ok(customerAgreedToApply(T(["user", "Please send me the Everyday Cashback application link."])));
  assert.ok(customerAgreedToApply(T(["assistant", "Shall I send you the application link?"], ["user", "Haan ji, bhej do."])));
  assert.ok(customerAgreedToApply(T(["assistant", "क्या मैं application link भेज दूँ?"], ["user", "हाँ जी"])));
  assert.ok(!customerAgreedToApply(T(["assistant", "क्या मैं application link भेज दूँ?"], ["user", "ਚਲੋ ਜੀ, ਬਹੁਤ ਮਿਹਰਬਾਨੀ, ਰੱਬ ਰਾਖਾ।"])));
  assert.ok(!customerAgreedToApply(T(["assistant", "Shall I send you the application link?"], ["user", "Not now, thanks."])));
  assert.ok(!customerAgreedToApply(T(["user", "हाँ हाँ use कर लो, details भेज देना।"])));
  assert.ok(!customerAgreedToApply(T(["assistant", "What do you spend on most?"], ["user", "Yes, fuel mostly."])));
});

test("Punjabi script in a reply becomes Devanagari; free cards are 'no fee', not '₹0 plus GST'", async () => {
  const { gurmukhiToDevanagari } = await import("../lib/text.ts");
  const { feeWords, CARDS } = await import("../lib/knowledge.ts");
  assert.equal(gurmukhiToDevanagari("ਜੀ, ਮੈਂ ਤੁਹਾਡੇ ਪੁੱਤਰ के लिए"), "जी, मैं तुहाडे पुतर के लिए");
  const free = CARDS.find((c) => !c.joiningFee && !c.annualFee)!;
  assert.match(feeWords(free), /no joining fee and no annual fee/);
  assert.doesNotMatch(feeWords(free), /₹0/);
});

test("Saying 'I can't guarantee approval' is not a guaranteed-approval claim", async () => {
  const { checkAgentReply } = await import("../lib/compliance.ts");
  const rule = (r: string) => checkAgentReply(r, { declines: 0, pitchingCard: false }).map((v) => v.rule);
  assert.ok(!rule("मैं approval की गारंटी नहीं दे सकती, यह bank के checks पर निर्भर है।").includes("no_misleading_claims"));
  assert.ok(!rule("I can't guarantee approval; it depends on the bank's checks.").includes("no_misleading_claims"));
  assert.ok(rule("Don't worry, guaranteed approval for you!").includes("no_misleading_claims"));
  assert.ok(rule("आपको card की पूरी गारंटी है।").includes("no_misleading_claims"));
});

test("Goodbye detection: signing off, not a question", async () => {
  const { isGoodbye } = await import("../lib/text.ts");
  for (const t of ["ਚਲੋ ਜੀ, ਬਹੁਤ ਮਿਹਰਬਾਨੀ, ਰੱਬ ਰਾਖਾ।", "Okay thank you.", "ঠিক আছে, ধন্যবাদ।", "बस, धन्यवाद।", "Bye!"]) assert.ok(isGoodbye(t), t);
  for (const t of ["Thank you, and how do I apply?", "Thanks, please send me the link.", "धन्यवाद, लेकिन fees कितनी है?"]) assert.ok(!isGoodbye(t), t);
});

test("'Kal raat 11 baje' is 11 PM; 'raat 2 baje' stays 2 AM; morning stays morning", async () => {
  const { fixMeridiem } = await import("../lib/callbacks.ts");
  assert.equal(fixMeridiem("2026-12-14T11:00", "मुझे कल रात 11 बजे call back कीजिए।"), "2026-12-14T23:00");
  assert.equal(fixMeridiem("2026-12-14T02:00", "रात 2 बजे call करना"), "2026-12-14T02:00");
  assert.equal(fixMeridiem("2026-12-14T06:00", "call me at 6 in the evening"), "2026-12-14T18:00");
  assert.equal(fixMeridiem("2026-12-14T11:00", "call me tomorrow at 11 in the morning"), "2026-12-14T11:00");
  assert.equal(fixMeridiem("2026-12-14T23:00", "11 pm please"), "2026-12-14T23:00");
  assert.equal(fixMeridiem("2026-12-14T08:00", "কাল রাত আটটায় ফোন করবেন"), "2026-12-14T20:00");
});

test("Bengali call fixes: callback needs a real yes; age only when said", async () => {
  const { saidYesToTime } = await import("../lib/tools.ts");
  const T = (u: string) => ({ transcript: [{ role: "assistant" as const, content: "Shall I book 6 PM?", at: "" }, { role: "user" as const, content: u, at: "" }] });
  assert.ok(!saidYesToTime(T("আচ্ছা, আপনি কি আমার কথা record করছেন? আমার data কোথায় যাবে?")));
  assert.ok(saidYesToTime(T("হ্যাঁ, ঠিক আছে।")));
  assert.ok(saidYesToTime(T("हाँ जी, साढ़े दस ही ठीक है, book कर दो।")));
  assert.ok(saidYesToTime(T("Yes please.")));
  assert.ok(!saidYesToTime(T("What time is the specialist available?")));
  const { recommendCards } = await import("../lib/tools.ts");
  const r = recommendCards({ monthly_income_inr: 65000, employment: "salaried", spend_categories: ["fuel", "online shopping"], age: 0 });
  // age 0 is ignored by the tree too (treated as unknown, not as under 18)
  assert.ok(r.recommendations.length > 0);
});

test("'Mujhe ... kal raat 11 baje call back kijiye' asks to BE called", async () => {
  const { runTool } = await import("../lib/tools.ts");
  const cust = { id: newIdForTest("CUS"), visitorIds: [], language: "hi-IN", stage: "engaged" as const, profile: {} as Record<string, string>, callIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const call = { id: newIdForTest("CALL"), customerId: cust.id, startedAt: new Date().toISOString(), language: "hi-IN", transcript: [{ role: "user", content: "मुझे Everyday Cashback card के बारे में कल रात 11 बजे call back कीजिए।", at: "" }], toolLog: [], compliance: [] } as unknown as Call;
  const out = JSON.parse(await runTool("note_customer_callback", JSON.stringify({ when_india: "2026-12-14T23:00", topic: "cards" }), { customer: cust as unknown as Customer, call, baseUrl: "https://x", feesDisclosed: false, events: [], ended: false }));
  assert.equal(out.ok, false);
  assert.match(out.error, /schedule_callback/);
});

test("Let-me-finish detection: asks or trails off, not ordinary sentences", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../app/api/chat/route.ts", import.meta.url), "utf8");
  const m = src.match(/const LET_ME_FINISH = (\/.*\/i);/)!;
  const re = eval(m[1]) as RegExp;
  for (const t of ["Please don't cut me off, let me.", "Yes, please don't cut me off, let me complete. So my address is.", "Wait, wait.", "रुको, मेरा पता है", "and"]) assert.ok(re.test(t), t);
  for (const t of ["मेरी salary 15 हज़ार महीना है।", "My name is Neil.", "What is the annual fee?", "Online shopping.", "I travel a lot for work."]) assert.ok(!re.test(t), t);
});

test("Under 18 is caught by age or birth year; adults are not", async () => {
  const { minorSaid, ageFromBirthYear } = await import("../lib/text.ts");
  const now = new Date("2026-12-15T00:00:00+05:30");
  assert.equal(minorSaid("my birthday is, uh, in December 2010", now), true);
  assert.equal(minorSaid("I was born in 2009", now), true);
  assert.equal(minorSaid("main 16 saal ka hoon", now), true);
  assert.equal(minorSaid("I'm in class 11", now), true);
  assert.equal(minorSaid("मेरा जन्म 2012 में हुआ", now), true);
  assert.equal(minorSaid("born in 1995, salary 60,000", now), false);
  assert.equal(minorSaid("I am 24 and work in Pune", now), false);
  assert.equal(minorSaid("I spend 2010 rupees on fuel", now), false);
  assert.equal(ageFromBirthYear("date of birth 2000", now), 26);
});
