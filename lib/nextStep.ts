// The next thing the bank should do for each customer, shown in the CRM next to a "Call now" button.

import { canCallNow, formatIndia } from "./callbacks.ts";
import { funnelIndex, sideStatus } from "./funnel.ts";
import type { Application, Callback, Customer, Payment } from "./store.ts";

export type NextStep = { label: string; when?: string; overdue?: boolean; callback?: Callback; canCall: boolean; callNote: string };

export function openCallback(c: Customer, cbs: Callback[]) {
  return cbs
    .filter((b) => b.customerId === c.id && (b.status === "scheduled" || b.status === "reminder_sent" || b.status === "dialing"))
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];
}

export function nextStep(c: Customer, apps: Application[], pays: Payment[], cbs: Callback[], now = new Date()): NextStep {
  const side = sideStatus(c, apps, pays);
  const cb = openCallback(c, cbs);
  const blocked = c.stage === "not_interested" || side.includes("opted_out");
  const window = canCallNow(now, cb);
  const canCall = !blocked && window.ok;
  const callNote = blocked ? "Customer declined or opted out: no sales calls" : window.reason;
  if (cb) {
    const due = Date.parse(cb.dueAt);
    return { label: cb.specialist ? "Specialist callback" : "Callback", when: formatIndia(cb.dueAt), overdue: due < now.getTime(), callback: cb, canCall, callNote };
  }
  if (blocked) return { label: "No action: customer said no", canCall: false, callNote };
  const i = funnelIndex(c, apps, pays);
  const mine = apps.filter((a) => a.customerId === c.id);
  if (side.includes("referred")) return { label: "Credit officer to review", canCall, callNote };
  if (side.includes("counter_offer")) return { label: "Customer to accept the other card offered", canCall, callNote };
  if (side.includes("declined")) return { label: "Declined: suggest the secured card later", canCall, callNote };
  const label = [
    "Follow up: understand needs, recommend a card",
    "Follow up: recommend a card",
    "Offer to apply on a call or send the link",
    "Remind: application link not opened yet",
    "Help them finish the application",
    "Remind: identity check (DigiLocker)",
    "Awaiting credit decision",
    "Card being issued",
    mine.some((a) => a.issue?.status === "delivered") ? "Remind to activate (closes after 30 days)" : "Card on its way: remind to activate",
    "Converted: welcome and first-spend tips",
  ][i];
  return { label, canCall, callNote };
}
