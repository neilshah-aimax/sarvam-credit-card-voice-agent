// Callbacks: booked on a call, confirmed and reminded by SMS, then dialled automatically at the booked time.
// In this demo the "call" rings the customer's open Aakash Bank page; in production the same dialer would
// place an outbound call from a TRAI-registered number through Sarvam's voice agent platform.

import { sendMessage } from "./messaging.ts";
import { db, type Callback, type PlannedSms } from "./store.ts";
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

// ───────────────────────── The callback loop ─────────────────────────
// Runs every few minutes (GitHub Actions), on every staff page load, and every few seconds while any
// customer page is open (the ring poll). Each run is idempotent: it only does what is due.
//
// Riya calls (riya_calls):
//   booked → confirmation SMS → reminder SMS 30 min before → at the time, the dialer rings the customer
//   → up to 3 attempts, 10 minutes apart, each ringing for 60 seconds → answered (completed) or missed
//   → "we couldn't reach you" SMS.
// Customer calls (customer_calls): the customer said they will call Riya at a time.
//   noted → confirmation SMS → reminder SMS before the time → completed when they call in, or marked
//   "didn't call" 2 hours after the time so staff can follow up. Riya answers 24/7, so any time is fine.
//
// Messages go out only between 10 AM and 9 PM India time. One that falls outside waits for 10 AM
// (the bank's courtesy rule; service messages the customer asked for are not restricted by TRAI).

export const SMS_HOURS = { start: 600, end: 1260 }; // 10 AM to 9 PM, minutes after midnight IST
export const RING_MS = 60_000;
export const RETRY_GAP_MS = 10 * 60_000;
export const MAX_ATTEMPTS = 3;
export const REMINDER_LEAD_MS = 30 * 60_000;
export const NO_SHOW_AFTER_MS = 2 * 60 * 60_000;

const IST = 330 * 60_000;
export const inSmsHours = (d: Date) => {
  const { minutes } = indiaParts(d);
  return minutes >= SMS_HOURS.start && minutes < SMS_HOURS.end;
};
/** The first moment at or after d when messages may go out (d itself if within hours, else the next 10 AM). */
export function nextSmsMoment(d: Date) {
  if (inSmsHours(d)) return d;
  const ist = new Date(d.getTime() + IST);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  let ten = day + 10 * 3600_000 - IST;
  if (ten <= d.getTime()) ten += 24 * 3600_000;
  return new Date(ten);
}
/** The last good moment before d to send a message: d itself within hours, otherwise 8:45 PM on the
 *  evening before d (the same evening for a late-night time, the previous evening for an early-morning one). */
function lastSmsMomentBefore(d: Date) {
  if (inSmsHours(d)) return d;
  const ist = new Date(d.getTime() + IST);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  let close = day + (20 * 60 + 45) * 60_000 - IST;
  if (close > d.getTime()) close -= 24 * 3600_000;
  return new Date(close);
}

/** Which SMS a new callback gets, and when. No message goes out between 9 PM and 10 AM India time. */
export function planSms(dueAt: Date, now = new Date()): PlannedSms[] {
  const plan: PlannedSms[] = [];
  const due = dueAt.getTime();
  // Reminder: 30 minutes before. If that is at night, at 8:45 PM the evening before the callback; if
  // that has already passed (booked late at night), when messages open at 10 AM, if still in time.
  let reminder: PlannedSms | null = null;
  const target = new Date(due - REMINDER_LEAD_MS);
  if (target.getTime() > now.getTime()) {
    if (inSmsHours(target)) reminder = { kind: "reminder", at: target.toISOString() };
    else {
      const evening = lastSmsMomentBefore(target);
      if (evening.getTime() > now.getTime()) reminder = { kind: "reminder", at: evening.toISOString(), note: "30 minutes before falls between 9 PM and 10 AM, so the reminder goes at 8:45 PM the evening before." };
      else {
        const open = nextSmsMoment(now);
        if (open.getTime() < due - 15 * 60_000) reminder = { kind: "reminder", at: open.toISOString(), note: "Held until messages open at 10 AM." };
      }
    }
  }
  // Confirmation: straight away within hours, otherwise at 10 AM. Dropped if the reminder goes within
  // the hour anyway, or if it could only arrive after the callback.
  const conf = nextSmsMoment(now);
  const held = conf.getTime() !== now.getTime();
  const confTooLate = conf.getTime() >= due - 15 * 60_000;
  const confRedundant = reminder && Math.abs(Date.parse(reminder.at) - conf.getTime()) < 60 * 60_000;
  if (!confTooLate && !confRedundant) plan.push({ kind: "confirmation", at: conf.toISOString(), note: held ? "Noted outside 10 AM to 9 PM, so the confirmation waits until 10 AM." : undefined });
  if (reminder) plan.push(reminder);
  // Booked at night for early the next morning: nothing could go out in time, so confirm now. The
  // customer is on the call and asked for it, so this is a reply, not an unsolicited message.
  if (!plan.length && due - now.getTime() > 15 * 60_000)
    plan.push({ kind: "confirmation", at: now.toISOString(), note: "Sent straight away: the time is before 10 AM, so a held message would arrive too late." });
  return plan;
}

const isOpen = (c: Callback) => c.status === "scheduled" || c.status === "reminder_sent" || c.status === "dialing";

async function sendPlanned(cb: Callback, item: PlannedSms, baseUrl: string) {
  const customer = await db.getCustomer(cb.customerId);
  if (!customer?.mobile && !customer?.email) {
    item.skipped = "No consented mobile or email";
    return;
  }
  const lang = customer.language ?? cb.language;
  const inbound = cb.direction === "customer_calls";
  const kind =
    item.kind === "missed_call" ? "callback_missed"
    : item.kind === "rescheduled" ? "callback_rescheduled"
    : item.kind === "confirmation" ? (inbound ? "customer_callback_booked" : "callback_booked")
    : inbound ? "customer_callback_reminder" : "callback_reminder";
  const link = `${baseUrl}/talk?callback=${cb.id}`;
  const body = render(kind, lang, { name: customer.name ?? "Customer", topic: cb.topic, when: formatIndia(cb.dueAt), old: cb.movedFrom ? formatIndia(cb.movedFrom) : "" });
  const channel = customer.mobile ? ("sms" as const) : ("email" as const);
  const msg = await sendMessage({ customerId: cb.customerId, kind: "callback", channel, to: (customer.mobile ?? customer.email)!, link, body, ref: { type: "cb", id: cb.id }, language: lang });
  item.sentAt = new Date().toISOString();
  item.messageId = msg.id;
  if (item.kind === "reminder") {
    cb.reminderSentAt = item.sentAt;
    if (cb.status === "scheduled") cb.status = "reminder_sent";
  }
}

/** The first time at or after `from` when a specialist can call (Mon to Sat, 10 AM to 7 PM), in 30-minute steps. */
export function nextSpecialistSlot(from: Date, now = new Date()) {
  let t = Math.ceil(Math.max(from.getTime(), now.getTime() + 30 * 60_000) / (30 * 60_000)) * 30 * 60_000;
  for (let i = 0; i < 14 * 48; i++, t += 30 * 60_000) if (checkCallbackSlot(new Date(t), { specialist: true }, now).ok) return new Date(t);
  return null;
}

/** A specialist callback booked when specialists don't work (a past bug, or a manual edit) is moved to the
 *  next time they do, and the customer gets an apology SMS with the new time and a link to change it. */
function moveIfSpecialistUnavailable(cb: Callback, now: Date) {
  if (!cb.specialist || (cb.direction ?? "riya_calls") !== "riya_calls" || !isOpen(cb) || cb.status === "dialing") return false;
  const due = new Date(cb.dueAt);
  if (due.getTime() <= now.getTime() || checkCallbackSlot(due, { specialist: true }, now).ok) return false;
  const next = nextSpecialistSlot(due, now);
  if (!next) return false;
  cb.movedFrom = cb.dueAt;
  cb.dueAt = next.toISOString();
  cb.status = "scheduled";
  cb.outcome = `Moved by the bank from ${formatIndia(cb.movedFrom)}: specialists call Monday to Saturday, 10 AM to 7 PM. The customer was sent an apology with the new time.`;
  const kept = (cb.sms ?? []).filter((m) => m.sentAt || m.skipped);
  const reminder = planSms(next, now).filter((m) => m.kind === "reminder");
  cb.sms = [...kept, { kind: "rescheduled", at: nextSmsMoment(now).toISOString(), note: inSmsHours(now) ? undefined : "Held until 10 AM." }, ...reminder];
  return true;
}

/** One pass of the loop. Returns what it did, for the scheduler's log. */
export async function dispatchDueCallbacks(baseUrl: string, now = new Date()) {
  const done: string[] = [];
  const t = now.getTime();
  for (const cb of await db.listCallbacks()) {
    if (!isOpen(cb) && !cb.sms?.some((m) => m.kind === "missed_call" && !m.sentAt && !m.skipped)) continue;
    let changed = false;
    cb.sms ??= [];
    // 0. A specialist booked at a time they don't work: move it and apologise.
    if (moveIfSpecialistUnavailable(cb, now)) {
      done.push(`${cb.id}: moved to ${formatIndia(cb.dueAt)} (specialist unavailable)`);
      changed = true;
    }
    // Older bookings made before the loop existed: give them a reminder plan too.
    if (!cb.sms.length && isOpen(cb) && Date.parse(cb.dueAt) > t) {
      cb.sms = planSms(new Date(cb.dueAt), now).filter((m) => m.kind === "reminder");
      changed = true;
    }

    // 1. Messages that are due.
    for (const m of cb.sms) {
      if (m.sentAt || m.skipped || Date.parse(m.at) > t) continue;
      if (m.kind !== "missed_call" && !isOpen(cb)) { m.skipped = "Callback no longer open"; changed = true; continue; }
      if (!inSmsHours(now) && m.kind !== "confirmation") { m.at = nextSmsMoment(now).toISOString(); m.note = "Held until 10 AM."; changed = true; continue; }
      await sendPlanned(cb, m, baseUrl);
      done.push(`${cb.id}: ${m.kind} SMS`);
      changed = true;
    }

    // 2. The customer said they'd call: mark a no-show two hours after the time.
    if (cb.direction === "customer_calls" && isOpen(cb) && t - Date.parse(cb.dueAt) > NO_SHOW_AFTER_MS) {
      cb.status = "missed";
      cb.outcome = "The customer didn't call at the time they gave. Staff can follow up within calling hours.";
      done.push(`${cb.id}: customer did not call`);
      changed = true;
    }

    // 3. Riya calls: the dialer.
    if ((cb.direction ?? "riya_calls") === "riya_calls" && isOpen(cb) && Date.parse(cb.dueAt) <= t) {
      cb.attempts ??= [];
      const last = cb.attempts[cb.attempts.length - 1];
      // Close a ring that has run its 60 seconds (or that the customer declined).
      if (last?.result === "ringing") {
        const off = await db.getFlag(`ringoff:${cb.id}:${cb.attempts.length}`);
        if (off === "declined") { last.result = "declined"; changed = true; }
        else if (t - Date.parse(last.at) > RING_MS + 5_000) { last.result = "no_answer"; changed = true; }
      }
      const ringing = cb.attempts[cb.attempts.length - 1]?.result === "ringing";
      const lastAt = cb.attempts.length ? Date.parse(cb.attempts[cb.attempts.length - 1].at) : 0;
      const declinedNow = cb.attempts[cb.attempts.length - 1]?.result === "declined";
      if (!ringing) {
        const window = canCallNow(now, cb);
        const giveUp = (why: string) => {
          cb.status = "missed";
          cb.outcome = why;
          cb.sms!.push({ kind: "missed_call", at: nextSmsMoment(now).toISOString(), note: inSmsHours(now) ? undefined : "Held until 10 AM." });
          done.push(`${cb.id}: missed (${why})`);
          changed = true;
        };
        if (declinedNow) giveUp("The customer declined the call.");
        else if (cb.requested === "Staff: call now" && cb.attempts.length >= 1) giveUp("No answer to the staff call.");
        else if (cb.attempts.length >= MAX_ATTEMPTS) giveUp(`No answer after ${MAX_ATTEMPTS} attempts, ${RETRY_GAP_MS / 60000} minutes apart.`);
        else if (!window.ok) giveUp(cb.attempts.length ? `No answer, and calling hours ended before the next attempt.` : `Calling wasn't allowed at the booked time: ${window.reason}`);
        else if (!lastAt || t - lastAt >= RETRY_GAP_MS) {
          cb.attempts.push({ at: now.toISOString(), result: "ringing" });
          cb.status = "dialing";
          await db.setFlag(`ring:${cb.customerId}`, JSON.stringify({ callbackId: cb.id, topic: cb.topic, at: t, attempt: cb.attempts.length }));
          done.push(`${cb.id}: dialing (attempt ${cb.attempts.length})`);
          changed = true;
        }
      }
    }
    if (changed) await db.saveCallback(cb);
  }
  return done;
}

/** Plan a new callback's messages and send any that are due now (the confirmation, within hours). */
export async function startSmsPlan(cb: Callback, baseUrl: string, now = new Date()) {
  cb.sms = planSms(new Date(cb.dueAt), now);
  for (const m of cb.sms) if (Date.parse(m.at) <= now.getTime()) await sendPlanned(cb, m, baseUrl);
  await db.saveCallback(cb);
  return cb.sms;
}

/** Throttled pass for hot paths (the ring poll): at most once every 15 seconds across the app. */
export async function tickCallbacks(baseUrl: string) {
  const last = Number((await db.getFlag("loop:last")) ?? 0);
  if (Date.now() - last < 15_000) return [];
  await db.setFlag("loop:last", String(Date.now()));
  return dispatchDueCallbacks(baseUrl);
}

/** Staff "Send reminder now". */
export async function remind(cb: Callback, baseUrl: string) {
  cb.sms ??= [];
  const item: PlannedSms = { kind: "reminder", at: new Date().toISOString(), note: "Sent by staff" };
  cb.sms.push(item);
  await sendPlanned(cb, item, baseUrl);
  await db.saveCallback(cb);
}

// A callback time in the customer's message: the tools, not the model's memory, decide what's possible.
const CALLBACK_WORDS = /(call ?back|call me|call you|ring me|कॉल ?बैक|call कर|कॉल कर|फ़ोन कर|फोन कर|call करा|फोन करा|કૉલ|call કર|ફોન કર)/i;
const TIME_WORDS = /(\b\d{1,2}(:\d{2})?\s*(am|pm|a\.m|p\.m|o'?clock)\b|\b\d{1,2}(:\d{2})?\s*(in the )?(morning|evening|night|afternoon)\b|\b(at|by|around)\s+\d{1,2}(:\d{2})?\b|\d{1,2}\s*(बजे|वाजता|વાગ્યે)|\b(noon|midnight)\b)/i;
// "Can I call you at 2 AM?" asks about availability: answer it, don't book anything.
const AVAILABILITY_Q = /(can i|could i|may i|is it ok(ay)? (to|if i)|are you (available|there)|क्या मैं|मी .{0,20} शकतो का|હું .{0,20} શકું)/i;
export function namesCallbackTime(latest: string, previous: string) {
  if (AVAILABILITY_Q.test(latest)) return false;
  return TIME_WORDS.test(latest) && (CALLBACK_WORDS.test(latest) || CALLBACK_WORDS.test(previous));
}


// "कल रात 11 बजे" is 11 PM, not 11 AM. When the customer's own words say evening or night and the hour
// the model chose is 1 to 11 AM, move it to the afternoon or evening (night with 12 to 4 stays AM:
// "रात 2 बजे" is 2 AM). Morning words, or an explicit AM, leave it alone.
const EVENING = /\b(pm|p\.m\.?|evening|tonight|night)\b|शाम|रात|ਸ਼ਾਮ|ਰਾਤ|সন্ধ্যা|রাত|সন্ধে|સાંજ|રાત|संध्याकाळ|रात्री/i;
const MORNING = /\b(am|a\.m\.?|morning)\b|सुबह|सवेरे|ਸਵੇਰ|সকাল|સવાર|सकाळ|दोपहर|ਦੁਪਹਿਰ|দুপুর|બપોર|दुपार/i;
export function fixMeridiem(whenIndia: string, said: string) {
  const m = String(whenIndia).match(/^(\d{4}-\d{2}-\d{2}[T ])(\d{1,2})(:\d{2}.*)$/);
  if (!m || !EVENING.test(said) || MORNING.test(said)) return whenIndia;
  const h = Number(m[2]);
  const night = /\b(night|tonight)\b|रात|ਰਾਤ|রাত|રાત|रात्री/i.test(said);
  const pm = night ? h >= 5 && h <= 11 : h >= 1 && h <= 11;
  return pm ? `${m[1]}${String(h + 12).padStart(2, "0")}${m[3]}` : whenIndia;
}
