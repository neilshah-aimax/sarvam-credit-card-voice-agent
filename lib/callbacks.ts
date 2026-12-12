// Callbacks: booked on a call, reminded at the booked time, resumed with context.
// In this demo the "callback" is a message at the booked time with a link that reopens the
// conversation with Riya, who already knows the context. In production the same record would
// trigger an outbound call from a TRAI-registered number through Sarvam's voice agent platform.

import { sendMessage } from "./messaging.ts";
import { db, type Callback } from "./store.ts";
import { CONTACT } from "./greetings.ts";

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

/** Check a requested time: in the future, within calling hours, within 30 days. Returns an error to read to the model, or null. */
export function validateCallbackTime(when: Date, now = new Date()): string | null {
  if (when.getTime() < now.getTime() + 60_000) return "That time has already passed or is less than a minute away. Ask the customer for a later time.";
  if (when.getTime() > now.getTime() + 30 * 86400_000) return "Callbacks can be booked up to 30 days ahead. Ask for an earlier date.";
  const h = indiaHour(when);
  if (h < CALL_HOURS.start || h >= CALL_HOURS.end) return `Callbacks are made only between ${CALL_HOURS.start} AM and ${CALL_HOURS.end - 12} PM India time. Ask the customer for a time in that window.`;
  return null;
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
  const body = cb.specialist
    ? `Aakash Bank: Dear ${name}, this is your requested callback about ${cb.topic}. A card specialist will call you shortly. You can also continue with Riya now: ${link} . Help: ${CONTACT.phone}.`
    : `Aakash Bank: Dear ${name}, it's time for your callback about ${cb.topic}. Tap to continue with Riya, who has your details ready: ${link} . Help: ${CONTACT.phone}.`;
  if (customer?.mobile) await sendMessage({ customerId: cb.customerId, channel: "sms", to: customer.mobile, kind: "callback", link, body });
  if (customer?.email) await sendMessage({ customerId: cb.customerId, channel: "email", to: customer.email, kind: "callback", link, body });
  cb.status = "reminder_sent";
  cb.reminderSentAt = new Date().toISOString();
  await db.saveCallback(cb);
}
