// Callbacks: booked on a call, reminded at the booked time, resumed with context.
// In this demo the "callback" is a message at the booked time with a link that reopens the
// conversation with Riya, who already knows the context. In production the same record would
// trigger an outbound call from a TRAI-registered number through Sarvam's voice agent platform.

import { sendMessage } from "./messaging.ts";
import { db, type Callback } from "./store.ts";
import { render } from "./templates.ts";

export const CALL_HOURS = { start: 9, end: 20 }; // 9 AM to 8 PM India time

/** Current date and time in India, for the model to resolve "tomorrow at 6". */
export function nowInIndia(d = new Date()) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(d);
}

/** "2026-12-13T18:00" (India time) -> Date. */
export function parseIndiaLocal(s: string): Date | null {
  const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - (5 * 60 + 30) * 60000;
  const out = new Date(utc);
  return Number.isNaN(out.getTime()) ? null : out;
}

export function indiaHour(d: Date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(d));
}

export function formatIndia(d: Date | string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(d));
}

// Callback hours. Riya (AI) and human specialists follow different rules:
// - Riya: TRAI's default window for promotional calls is 10 AM to 9 PM (TCCCPR 2018). Customers can
//   choose other time bands, so a time the customer explicitly asks for outside that window is allowed
//   once they confirm it on the call; the consent is recorded with the callback. The bank's own
//   quiet-hours policy still keeps every call between 7 AM and 11 PM.
// - Specialists: the specialist team works Monday to Saturday, 10 AM to 7 PM.
export const RIYA_HOURS = { start: 10 * 60, end: 21 * 60 }; // minutes after midnight, India time
export const RIYA_CONSENT_HOURS = { start: 7 * 60, end: 23 * 60 };
export const SPECIALIST_HOURS = { start: 10 * 60, end: 19 * 60, days: [1, 2, 3, 4, 5, 6] };

export function indiaParts(d: Date) {
  const ist = new Date(d.getTime() + 330 * 60000);
  return { minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(), day: ist.getUTCDay() };
}

type SlotRule = { specialist?: boolean; outsideHoursConsent?: boolean };

function allowed(d: Date, rule: SlotRule, withConsent: boolean) {
  const { minutes, day } = indiaParts(d);
  if (rule.specialist) return SPECIALIST_HOURS.days.includes(day) && minutes >= SPECIALIST_HOURS.start && minutes <= SPECIALIST_HOURS.end - 30;
  const w = withConsent ? RIYA_CONSENT_HOURS : RIYA_HOURS;
  return minutes >= w.start && minutes <= w.end - (withConsent ? 0 : 30);
}

/** Up to three bookable slots close to the time asked for, on at least two different days. */
export function suggestSlots(asked: Date, rule: SlotRule, now = new Date()) {
  const first = Math.ceil((now.getTime() + 30 * 60000) / 1800000) * 1800000;
  const slots: Date[] = [];
  for (let t = first; t < now.getTime() + 30 * 86400000; t += 1800000) {
    const d = new Date(t);
    if (allowed(d, rule, false)) slots.push(d);
  }
  const dist = (d: Date) => Math.abs(d.getTime() - asked.getTime());
  const dayOf = (d: Date) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
  slots.sort((a, b) => dist(a) - dist(b));
  const picked: Date[] = [];
  if (slots[0]) picked.push(slots[0]);
  const otherDay = slots.find((d) => !picked.some((p) => dayOf(p) === dayOf(d)));
  if (otherDay) picked.push(otherDay);
  const spread = slots.find((d) => picked.every((p) => Math.abs(p.getTime() - d.getTime()) >= 2 * 3600000));
  if (spread) picked.push(spread);
  return picked.sort((a, b) => a.getTime() - b.getTime()).map((d) => ({ when_india: toIndiaLocal(d), label: formatIndia(d) }));
}

export function toIndiaLocal(d: Date) {
  return new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 16);
}

export type SlotCheck =
  | { ok: true; outsideDefaultHours: boolean }
  | { ok: false; error: string; needsConsent?: boolean; alternatives?: { when_india: string; label: string }[] };

/** Check a requested callback time. On failure, says why (the real rule) and offers nearby slots. */
export function checkCallbackSlot(when: Date, rule: SlotRule = {}, now = new Date()): SlotCheck {
  if (when.getTime() < now.getTime() + 60_000) return { ok: false, error: "That time has already passed or is less than a minute away. Ask the customer for a later time." };
  if (when.getTime() > now.getTime() + 30 * 86400_000) return { ok: false, error: "Callbacks can be booked up to 30 days ahead. Ask for an earlier date." };
  const alternatives = suggestSlots(when, rule, now);
  if (rule.specialist) {
    if (allowed(when, rule, false)) return { ok: true, outsideDefaultHours: false };
    return {
      ok: false,
      alternatives,
      error:
        "Specialists (human staff) work Monday to Saturday, 10 AM to 7 PM, so a specialist cannot call then. Tell the customer this in one sentence, offer these slots and let them choose (or ask for another time in that window). If their question is something you can answer, you may also offer that you (Riya) call back at the time they wanted instead. Do not book anything until they agree to one exact time.",
    };
  }
  if (allowed(when, rule, false)) return { ok: true, outsideDefaultHours: false };
  if (allowed(when, rule, true)) {
    if (rule.outsideHoursConsent) return { ok: true, outsideDefaultHours: true };
    return {
      ok: false,
      needsConsent: true,
      alternatives,
      error:
        "This time is outside the default 10 AM to 9 PM window for sales calls under TRAI's rules (TCCCPR 2018). It is allowed only because the customer asked for it: confirm once ('You'd like me to call you at <time>, outside the usual 10 AM to 9 PM window, is that right?'). After a clear yes, call schedule_callback again with outside_hours_consent true. Do not refuse or push a different time.",
    };
  }
  return {
    ok: false,
    alternatives,
    error:
      "Even with the customer's consent, Aakash Bank does not place calls between 11 PM and 7 AM (its quiet-hours policy; TRAI's default window for sales calls is 10 AM to 9 PM). Say this in one sentence, offer these slots and let the customer choose. Do not book anything until they agree to one exact time.",
  };
}

/** Can Riya place a call right now? Default window, or the customer's consented time (within 30 minutes of it). */
export function canCallNow(now = new Date(), cb?: Pick<Callback, "dueAt" | "outsideHoursConsent"> | null): { ok: boolean; reason: string } {
  const { minutes } = indiaParts(now);
  if (minutes >= RIYA_HOURS.start && minutes < RIYA_HOURS.end) return { ok: true, reason: "Within 10 AM to 9 PM (TRAI default window for sales calls)" };
  if (cb?.outsideHoursConsent && Math.abs(now.getTime() - Date.parse(cb.dueAt)) <= 30 * 60000 && minutes >= RIYA_CONSENT_HOURS.start && minutes <= RIYA_CONSENT_HOURS.end)
    return { ok: true, reason: "Outside 10 AM to 9 PM, at the time the customer asked for and confirmed" };
  return { ok: false, reason: "Outside 10 AM to 9 PM India time, and the customer has not consented to a call now. Book a time instead." };
}

/** Backwards-compatible check used by older callers: null when fine, otherwise the reason. */
export function validateCallbackTime(when: Date, now = new Date()): string | null {
  const r = checkCallbackSlot(when, {}, now);
  return r.ok ? null : r.error;
}

/** Send reminders for callbacks that are due. Safe to call often: each callback is reminded once. */
export async function dispatchDueCallbacks(baseUrl: string, now = new Date()) {
  const due = (await db.listCallbacks()).filter((c) => c.status === "scheduled" && Date.parse(c.dueAt) <= now.getTime());
  const sent: string[] = [];
  for (const cb of due) {
    await remind(cb, baseUrl);
    sent.push(cb.id);
  }
  return sent;
}

export async function remind(cb: Callback, baseUrl: string) {
  const customer = await db.getCustomer(cb.customerId);
  const link = `${baseUrl}/talk?callback=${cb.id}`;
  const name = customer?.name ?? "Customer";
  // In the customer's preferred language (chosen at the start of their last call, or on request).
  const lang = customer?.language ?? cb.language;
  const body = render(cb.specialist ? "callback_due_specialist" : "callback_due", lang, { name, topic: cb.topic });
  const common = { customerId: cb.customerId, kind: "callback" as const, link, body, ref: { type: "cb" as const, id: cb.id }, language: lang };
  if (customer?.mobile) await sendMessage({ ...common, channel: "sms", to: customer.mobile });
  if (customer?.email) await sendMessage({ ...common, channel: "email", to: customer.email });
  cb.status = "reminder_sent";
  cb.reminderSentAt = new Date().toISOString();
  await db.saveCallback(cb);
}
