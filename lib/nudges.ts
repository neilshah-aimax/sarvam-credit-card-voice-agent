// Reminders after the call, like an e-commerce "you left something in your cart" flow, but with the
// limits a bank in India has to respect:
//
// - They are SERVICE messages about something the customer started (an application or a payment),
//   never promotional: no offers or other products in them, or TRAI treats the message as promotional.
// - Only within 7 days of the customer's last interaction (the consent window for an ongoing transaction).
// - Only between 9 AM and 8 PM India time, at most one reminder per customer every 12 hours,
//   at most 3 per item, and never after the customer opts out or says they are not interested.
// - In the customer's preferred language, with an opt-out link in every message.
// - After the last reminder, if the customer consented to be contacted, one assisted callback with Riya
//   is booked. In production that is an outbound call from the bank's 1600-series number.
//
// Timing can be sped up for demos with NUDGE_TIME_SCALE (for example 60 turns hours into minutes).

import { db, addJourney, newId, type Application, type Customer, type Payment, type Callback } from "./store.ts";
import { sendMessage } from "./messaging.ts";
import { render, type TemplateKind } from "./templates.ts";
import { indiaHour, CALL_HOURS, formatIndia } from "./callbacks.ts";
import { CARDS } from "./knowledge.ts";

const H = 3600_000;
const scale = () => Math.max(1, Number(process.env.NUDGE_TIME_SCALE ?? 1) || 1);
/** Hours after the last progress at which reminders 1, 2 and 3 (the last one) go out. */
export const CADENCE = [2, 24, 72];
const WINDOW_DAYS = 7;
const MIN_GAP_H = 12;

export type PendingKind = "app_unopened" | "app_incomplete" | "kyc_pending" | "payment_pending" | "activation_pending";

/** Activation reminders follow the card's own 30-day rule rather than the 7-day sales window. */
const ACTIVATION_CADENCE = [24, 96, 240];
export type Pending = {
  kind: PendingKind;
  type: "app" | "pay";
  id: string;
  customer: Customer;
  entity: Application | Payment;
  card?: string;
  lastProgressAt: number;
  remindersSent: number;
  nextDueAt?: number;
  blockedReason?: string;
};

const isReminder = (step: string) => step.startsWith("reminder_");
const lastProgress = (e: { journey?: { step: string; at: string }[]; createdAt: string }) =>
  Math.max(Date.parse(e.createdAt), ...(e.journey ?? []).filter((j) => !isReminder(j.step)).map((j) => Date.parse(j.at)));
const remindersSince = (e: { journey?: { step: string; at: string }[] }, since: number) =>
  (e.journey ?? []).filter((j) => isReminder(j.step) && Date.parse(j.at) >= since).length;

/** Everything the customer has started but not finished, with when the next reminder is due. */
export async function pendingItems(now = Date.now()): Promise<Pending[]> {
  const [apps, pays, customers, msgs] = await Promise.all([db.listApplications(), db.listPayments(), db.listCustomers(), db.listMessages()]);
  const byId = new Map(customers.map((c) => [c.id, c]));
  const lastReminderAt = (cid: string) =>
    Math.max(0, ...msgs.filter((m) => m.customerId === cid && m.kind === "reminder" && m.channel !== "chat").map((m) => Date.parse(m.createdAt)));
  const out: Pending[] = [];
  const push = (p: Omit<Pending, "remindersSent" | "nextDueAt" | "blockedReason">) => {
    const activation = p.kind === "activation_pending";
    const cadence = activation ? ACTIVATION_CADENCE : CADENCE;
    const windowDays = activation ? 30 : WINDOW_DAYS;
    const sent = remindersSince(p.entity, p.lastProgressAt);
    const item: Pending = { ...p, remindersSent: sent };
    const c = p.customer;
    if (c.profile.reminders_opt_out) item.blockedReason = "Customer opted out of reminders";
    else if (c.stage === "not_interested") item.blockedReason = "Customer said they are not interested";
    else if (!c.mobile && !c.email) item.blockedReason = "No consented mobile or email (link was shared in chat only)";
    else if (sent >= cadence.length) item.blockedReason = "All reminders sent";
    else if ((p.entity.journey ?? []).filter((j) => isReminder(j.step)).length >= 4) item.blockedReason = "Reminder limit for this item reached";
    else if (now - p.lastProgressAt > windowDays * 24 * H) item.blockedReason = `More than ${windowDays} days since the customer's last activity`;
    else {
      const due = p.lastProgressAt + (cadence[sent] * H) / scale();
      const gapOk = lastReminderAt(c.id) + (MIN_GAP_H * H) / scale();
      item.nextDueAt = intoSendWindow(Math.max(due, gapOk));
    }
    out.push(item);
  };
  for (const a of apps) {
    const c = byId.get(a.customerId);
    if (!c) continue;
    const steps = new Set((a.journey ?? []).map((j) => j.step));
    if (a.issue && (a.issue.status === "dispatched" || a.issue.status === "delivered")) {
      push({ kind: "activation_pending", type: "app", id: a.id, customer: c, entity: a, card: a.card, lastProgressAt: Date.parse(a.issue.deliveredAt ?? a.issue.dispatchedAt ?? a.issue.issuedAt) });
    } else if (a.status === "submitted") {
      if (!a.kycVerified) push({ kind: "kyc_pending", type: "app", id: a.id, customer: c, entity: a, card: a.card, lastProgressAt: lastProgress(a) });
    } else if (a.status === "sent") {
      const opened = steps.has("link_opened") || steps.has("page_viewed");
      push({ kind: opened ? "app_incomplete" : "app_unopened", type: "app", id: a.id, customer: c, entity: a, card: a.card, lastProgressAt: lastProgress(a) });
    } else if (a.status === "draft" && a.callId) {
      // Started live on a call but not submitted: only remind once the call is over.
      const call = await db.getCall(a.callId);
      if (call?.endedAt) push({ kind: "app_incomplete", type: "app", id: a.id, customer: c, entity: a, card: a.card, lastProgressAt: Math.max(lastProgress(a), Date.parse(call.endedAt)) });
    }
  }
  for (const p of pays) {
    const c = byId.get(p.customerId);
    if (!c || p.status === "paid") continue;
    push({ kind: "payment_pending", type: "pay", id: p.id, customer: c, entity: p, card: p.card, lastProgressAt: lastProgress(p) });
  }
  return out.sort((x, y) => (x.nextDueAt ?? Infinity) - (y.nextDueAt ?? Infinity));
}

const TEMPLATE: Record<PendingKind, TemplateKind> = {
  app_unopened: "nudge_app_unopened",
  app_incomplete: "nudge_app_incomplete",
  kyc_pending: "nudge_kyc",
  payment_pending: "nudge_payment",
  activation_pending: "nudge_activate",
};

/** Send one reminder for an item. `force` skips the timing rules (staff "send now"), not the opt-out rules. */
export async function sendReminder(p: Pending, baseUrl: string, force = false) {
  if (p.blockedReason) return { sent: false, reason: p.blockedReason };
  const now = Date.now();
  if (!force && (p.nextDueAt === undefined || p.nextDueAt > now)) return { sent: false, reason: "Not due yet" };
  if (!force) {
    const h = indiaHour(new Date(now));
    if (h < CALL_HOURS.start || h >= CALL_HOURS.end) return { sent: false, reason: "Outside 9 AM to 8 PM; will send in the morning" };
  }
  const c = p.customer;
  const n = p.remindersSent + 1;
  const activation = p.kind === "activation_pending";
  const final = n === (activation ? ACTIVATION_CADENCE : CADENCE).length;
  const link = `${baseUrl}/${activation ? "activate" : p.type === "app" ? "apply" : "pay"}/${p.id}`;
  const card = CARDS.find((x) => x.name === p.card);
  const pay = p.type === "pay" ? (p.entity as Payment) : undefined;
  const vars = {
    name: c.name ?? "Customer",
    card: p.card ?? "credit card",
    id: p.id,
    amount: pay ? `Rs ${pay.amount.toLocaleString("en-IN")}` : undefined,
    purpose: pay?.purpose,
    expiry: pay ? formatIndia(new Date(Date.parse(pay.createdAt) + 7 * 24 * H)) : undefined,
    help: `${baseUrl}/talk${card ? `?card=${card.id}` : ""}`,
    last4: (p.entity as Application).issue?.last4,
  };
  const template: TemplateKind = final && p.type === "app" && !activation ? "nudge_final" : TEMPLATE[p.kind];
  const body = render(template, c.language, vars);
  const channel = c.mobile ? "sms" : "email";
  await sendMessage({ customerId: c.id, channel, to: (c.mobile ?? c.email)!, kind: "reminder", link, body, ref: { type: p.type, id: p.id }, language: c.language });
  addJourney(p.entity, `reminder_${n}`, `${final ? "last reminder, " : ""}${p.kind.replace(/_/g, " ")}, by ${channel.toUpperCase()}`, true);
  if (p.type === "app") await db.saveApplication(p.entity as Application);
  else await db.savePayment(p.entity as Payment);

  // After the last reminder: one assisted callback, only if the customer agreed to be contacted.
  if (final && !activation && c.profile.contact_consent) {
    const existing = (await db.listCallbacks()).some((cb) => cb.customerId === c.id && cb.topic.startsWith("Help completing") && cb.status === "scheduled");
    if (!existing) {
      const due = nextCallSlot(new Date(now + (24 * H) / scale()));
      const cb: Callback = {
        id: newId("CB"),
        customerId: c.id,
        callId: (p.entity as Application).callId ?? "",
        dueAt: due.toISOString(),
        requested: "assisted callback after reminders",
        topic: `Help completing your ${p.kind === "payment_pending" ? "payment" : "application"}`,
        card: p.card,
        language: c.language,
        status: "scheduled",
        createdAt: new Date().toISOString(),
      };
      await db.saveCallback(cb);
    }
  }
  return { sent: true, reason: final ? "Last reminder sent" : `Reminder ${n} sent` };
}

/** Reminders only go out 9 AM to 8 PM India time: move a time to the next 9 AM if needed. */
function intoSendWindow(ms: number) {
  const h = indiaHour(new Date(ms));
  if (h >= CALL_HOURS.start && h < CALL_HOURS.end) return ms;
  const ist = new Date(ms + 5.5 * H);
  if (h >= CALL_HOURS.end) ist.setUTCDate(ist.getUTCDate() + 1);
  ist.setUTCHours(CALL_HOURS.start, 0, 0, 0);
  return ist.getTime() - 5.5 * H;
}

/** Move a time into the calling window (11 AM if it falls outside 9 AM to 8 PM India time). */
function nextCallSlot(d: Date) {
  const h = indiaHour(d);
  if (h >= CALL_HOURS.start && h < CALL_HOURS.end) return d;
  const ist = new Date(d.getTime() + 5.5 * H);
  if (h >= CALL_HOURS.end) ist.setUTCDate(ist.getUTCDate() + 1);
  ist.setUTCHours(11, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * H);
}

/** Send every reminder that is due. Safe to call often. */
export async function runDueReminders(baseUrl: string) {
  const sent: string[] = [];
  const seen = new Set<string>();
  for (const p of await pendingItems()) {
    if (seen.has(p.customer.id)) continue; // at most one reminder per customer per run
    const r = await sendReminder(p, baseUrl);
    if (r.sent) {
      sent.push(`${p.id}:${r.reason}`);
      seen.add(p.customer.id);
    }
  }
  return sent;
}
