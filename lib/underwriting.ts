// SIMULATED credit decision and card issuance, to show where a bank's loan origination system (LOS)
// and card management system plug in. Nothing here contacts a real credit bureau, NSDL or a card system.
//
// Order, as in an Indian bank's card LOS:
//  1. Pre-checks: PAN verified (via DigiLocker in this demo), duplicate/identity flags.
//  2. Credit bureau report (CIBIL / Experian / Equifax / CRIF in real life), with the customer's consent.
//  3. Policy rules: age band (assumed met), minimum income, minimum score, enquiries, delinquencies,
//     obligations to income (FOIR).
//  4. Outcome: approve with a credit limit, refer to a credit officer, decline with reasons, or offer a card
//     the customer does qualify for (only issued if the customer accepts).
//  5. On approval: card issued in the card management system, dispatched, delivered, activated by the
//     customer with an OTP. RBI rule: a card not activated within 30 days needs the customer's OTP consent
//     to activate, otherwise it is closed; this demo closes it after 30 days.

import { CARDS, type Card } from "./knowledge.ts";
import { addJourney, advanceStage, db, type Application, type Customer, type Decision } from "./store.ts";
import { sendMessage } from "./messaging.ts";
import { render } from "./templates.ts";

const CAP: Record<string, number> = { "everyday-cashback": 200000, "fuel-saver": 150000, "travel-plus": 500000, "premium-signature": 1500000, "starter-secured": 0 };

/** Deterministic pseudo-random number from a string, so the same applicant always gets the same simulated report. */
function hash(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return Math.abs(h);
}

/** "Rs 50,000 to 1 lakh" -> 50000 (the lower end of the range, to be conservative). */
export function parseIncome(range?: string): number | null {
  if (!range) return null;
  const m = range.toLowerCase().replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(lakh|lac|l\b|k|thousand)?/);
  if (!m) return null;
  let n = Number(m[1]);
  if (m[2]?.startsWith("la") || m[2] === "l") n *= 100000;
  else if (m[2] === "k" || m[2] === "thousand") n *= 1000;
  return n >= 1000 ? n : null;
}

/** Simulated credit bureau report. A customer who said they have no card or loan is "new to credit". */
export function simulatedBureau(app: Application, customer: Customer): Decision["bureau"] {
  const ntc = /\b(no|none|never|first|nahi|nahin)\b/i.test(customer.profile.existing_card ?? "") || customer.profile.has_credit_history === "false";
  const h = hash(`${app.fields.name ?? ""}|${customer.mobile ?? customer.id}`);
  if (ntc) return { score: null, enquiries6m: h % 2, activeCards: 0, worstDelinquency: "None (no credit history)", obligationsMonthly: 0, simulated: true };
  const score = 660 + (h % 160); // 660-819
  return {
    score,
    enquiries6m: h % 5,
    activeCards: 1 + (h % 3),
    worstDelinquency: score < 690 ? "30 days past due, 14 months ago" : "None",
    obligationsMonthly: ((h >> 3) % 6) * 5000,
    simulated: true,
  };
}

function check(checks: Decision["checks"], rule: string, ok: boolean | "refer", detail: string) {
  checks.push({ rule, result: ok === "refer" ? "refer" : ok ? "pass" : "fail", detail });
  return ok;
}

const inr = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;

/** Run the decision for one card. Pure: returns the decision without saving anything. */
export function decide(app: Application, customer: Customer, card: Card, bureau = simulatedBureau(app, customer)): Decision {
  const checks: Decision["checks"] = [];
  const reasons: string[] = [];
  let refer = false;
  let fail = false;
  const now = new Date().toISOString();

  check(checks, "PAN verified", !!app.kycVerified, app.kycVerified ? "Verified through DigiLocker (simulated)" : "Identity check not done");
  if (!app.kycVerified) return { outcome: "referred", reasons: ["Identity verification is pending."], checks, bureau, decidedAt: now, by: "engine" };
  const flags = customer.flags ?? [];
  if (check(checks, "Duplicate and identity flags", flags.length ? "refer" : true, flags.length ? flags.join("; ") : "No duplicate records or name mismatches") === "refer") refer = true;

  if (card.minCreditScore === null) {
    // Secured card: backed by a fixed deposit, no bureau history needed.
    check(checks, "Secured by fixed deposit", true, "Limit is 90% of the fixed deposit");
    return { outcome: refer ? "referred" : "approved", reasons: refer ? ["Our team needs to confirm a few details."] : [], checks, bureau, limit: 9000, decidedAt: now, by: "engine" };
  }

  const income = parseIncome(app.fields.income_range ?? customer.profile.income_range);
  const selfEmployed = /self/i.test(app.fields.employment ?? "");
  const minIncome = selfEmployed ? card.minAnnualIncomeSelfEmployed / 12 : card.minMonthlyIncomeSalaried;
  if (income === null) {
    check(checks, "Income", "refer", "Income range not given; needs documents");
    refer = true;
  } else if (!check(checks, "Minimum income", income >= minIncome, `${inr(income)} a month (lower end of range) vs minimum ${inr(Math.round(minIncome))}`)) {
    fail = true;
    reasons.push(`Your income is below this card's minimum of ${inr(Math.round(minIncome))} a month.`);
  }

  if (bureau.score === null) {
    check(checks, "Credit history", false, "New to credit: no bureau record");
    fail = true;
    reasons.push("We could not find a credit history, which this card needs.");
  } else {
    const minScore = card.minCreditScore;
    if (bureau.score < minScore - 20) {
      check(checks, "Credit score", false, `${bureau.score} vs minimum ${minScore}`);
      fail = true;
      reasons.push("Your credit score is below what this card needs.");
    } else if (bureau.score < minScore) {
      check(checks, "Credit score", "refer", `${bureau.score} is just below ${minScore}: credit officer to review`);
      refer = true;
    } else check(checks, "Credit score", true, `${bureau.score} vs minimum ${minScore}`);
    if (!check(checks, "Recent credit enquiries", bureau.enquiries6m <= 3, `${bureau.enquiries6m} in the last 6 months (limit 3)`)) {
      refer = true;
    }
    check(checks, "Past delinquencies", bureau.worstDelinquency === "None" ? true : "refer", bureau.worstDelinquency);
    if (bureau.worstDelinquency !== "None") refer = true;
  }

  let limit: number | undefined;
  if (income !== null) {
    const foir = (bureau.obligationsMonthly + income * 0.05) / income; // existing EMIs + 5% of the new limit, roughly
    if (!check(checks, "Obligations to income (FOIR)", foir <= 0.5, `${Math.round(foir * 100)}% (limit 50%)`)) {
      fail = true;
      reasons.push("Your existing loan repayments are high compared to your income.");
    }
    const mult = (bureau.score ?? 0) >= 780 ? 3 : (bureau.score ?? 0) >= 740 ? 2.5 : 2;
    limit = Math.max(25000, Math.min(CAP[card.id] ?? 200000, Math.floor((income * mult) / 5000) * 5000));
    check(checks, "Credit limit", true, `${mult}x monthly income, capped for this card: ${inr(limit)}`);
  }

  if (fail) {
    // Is there a card they do qualify for? Offer it, never issue it without their consent.
    const cheaper = CARDS.filter((c) => c.id !== card.id && c.minCreditScore !== null && c.joiningFee < card.joiningFee)
      .sort((a, b) => b.joiningFee - a.joiningFee)
      .find((c) => {
        const d = decide(app, customer, c, bureau);
        return d.outcome === "approved";
      });
    if (cheaper) {
      const d = decide(app, customer, cheaper, bureau);
      return { outcome: "counter_offer", reasons, checks, bureau, limit: d.limit, offerCard: cheaper.name, decidedAt: now, by: "engine" };
    }
    return { outcome: "declined", reasons, checks, bureau, decidedAt: now, by: "engine" };
  }
  if (refer) return { outcome: "referred", reasons: ["A credit officer will review your application within 2 working days."], checks, bureau, limit, decidedAt: now, by: "engine" };
  return { outcome: "approved", reasons: [], checks, bureau, limit, decidedAt: now, by: "engine" };
}

/** Decide (if not decided yet), save, issue the card on approval, and tell the customer. */
export async function runDecision(app: Application, baseUrl: string) {
  if (app.decision && app.decision.outcome !== "referred") return app;
  const customer = await db.getCustomer(app.customerId);
  const card = CARDS.find((c) => c.name === app.card);
  if (!customer || !card || app.status !== "submitted" || !app.kycVerified) return app;
  app.decision = decide(app, customer, card);
  addJourney(app, `decision_${app.decision.outcome}`, app.decision.limit ? `limit ${inr(app.decision.limit)}` : undefined);
  await notifyDecision(app, customer, baseUrl);
  if (app.decision.outcome === "approved") await issueCard(app, customer, baseUrl);
  await db.saveApplication(app);
  return app;
}

/** Staff decision on a referred application (maker-checker: the engine refers, a person decides). */
export async function staffDecision(app: Application, outcome: "approved" | "declined", note: string, baseUrl: string) {
  const customer = await db.getCustomer(app.customerId);
  if (!customer || !app.decision) return app;
  app.decision = { ...app.decision, outcome, by: "staff", staffNote: note, decidedAt: new Date().toISOString(), reasons: outcome === "declined" ? ["After review, we are unable to approve this card at present."] : [] };
  addJourney(app, `decision_${outcome}`, "by credit officer");
  await notifyDecision(app, customer, baseUrl);
  if (outcome === "approved") await issueCard(app, customer, baseUrl);
  await db.saveApplication(app);
  return app;
}

/** The customer accepts a counter-offer (a different card they qualify for). */
export async function acceptOffer(app: Application, baseUrl: string) {
  const customer = await db.getCustomer(app.customerId);
  if (!customer || app.decision?.outcome !== "counter_offer" || !app.decision.offerCard) return app;
  addJourney(app, "offer_accepted", `${app.card} -> ${app.decision.offerCard}`);
  app.card = app.decision.offerCard;
  app.decision = { ...app.decision, outcome: "approved", decidedAt: new Date().toISOString(), staffNote: "Customer accepted the alternative card" };
  addJourney(app, "decision_approved", `limit ${inr(app.decision.limit ?? 0)}`);
  await issueCard(app, customer, baseUrl);
  await db.saveApplication(app);
  return app;
}

async function issueCard(app: Application, customer: Customer, baseUrl: string) {
  if (app.issue) return;
  const now = new Date().toISOString();
  app.issue = { last4: String(1000 + (hash(app.id) % 9000)), limit: app.decision?.limit ?? 0, issuedAt: now, status: "dispatched", dispatchedAt: now };
  addJourney(app, "card_issued", `ending ${app.issue.last4}`);
  addJourney(app, "card_dispatched", "by courier (simulated)");
  customer.stage = advanceStage(customer.stage, "application_submitted");
  await db.saveCustomer(customer);
  await notify(customer, "card_dispatched", { card: app.card, last4: app.issue.last4, limit: inr(app.issue.limit) }, `${baseUrl}/activate/${app.id}`, app.id);
}

async function notifyDecision(app: Application, customer: Customer, baseUrl: string) {
  const d = app.decision!;
  const link = `${baseUrl}/apply/${app.id}`;
  if (d.outcome === "approved") await notify(customer, "decision_approved", { card: app.card, limit: inr(d.limit ?? 0) }, link, app.id);
  else if (d.outcome === "referred") await notify(customer, "decision_referred", { card: app.card, id: app.id }, link, app.id);
  else if (d.outcome === "counter_offer") await notify(customer, "decision_counter", { card: app.card, offer: d.offerCard }, link, app.id);
  else await notify(customer, "decision_declined", { card: app.card, reasons: d.reasons.join(" ") }, link, app.id);
}

async function notify(customer: Customer, template: Parameters<typeof render>[0], vars: Record<string, string | undefined>, link: string, appId: string) {
  const body = render(template, customer.language, { name: customer.name ?? "Customer", ...vars });
  const to = customer.mobile ?? customer.email;
  if (!to) return;
  await sendMessage({ customerId: customer.id, channel: customer.mobile ? "sms" : "email", to, kind: "application", link, body, ref: { type: "app", id: appId }, language: customer.language });
}

/** Customer activates the card (OTP consent, simulated). */
export async function activateCard(app: Application) {
  if (!app.issue || app.issue.status === "active" || app.issue.status === "closed") return app;
  const now = new Date().toISOString();
  if (!app.issue.deliveredAt) {
    app.issue.deliveredAt = now;
    addJourney(app, "card_delivered", "confirmed at activation");
  }
  app.issue.status = "active";
  app.issue.activatedAt = now;
  addJourney(app, "card_activated", "with OTP consent (simulated)");
  const customer = await db.getCustomer(app.customerId);
  if (customer) {
    customer.stage = advanceStage(customer.stage, "converted");
    customer.accountSummary = `${customer.accountSummary ?? ""} ${app.card} activated, limit ${inr(app.issue.limit)}.`.trim();
    await db.saveCustomer(customer);
  }
  await db.saveApplication(app);
  return app;
}

/** RBI rule: cards not activated within 30 days of issue are closed (after seeking consent). */
export async function closeUnactivatedCards(now = Date.now()) {
  for (const app of await db.listApplications()) {
    const i = app.issue;
    if (!i || i.status === "active" || i.status === "closed") continue;
    if (now - Date.parse(i.issuedAt) > 30 * 86400_000) {
      i.status = "closed";
      i.closedAt = new Date(now).toISOString();
      i.closedReason = "Not activated within 30 days of issue";
      addJourney(app, "card_closed", i.closedReason);
      await db.saveApplication(app);
    }
  }
}
