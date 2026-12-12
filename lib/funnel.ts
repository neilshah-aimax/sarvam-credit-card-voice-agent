// The acquisition funnel, worked out from what actually happened (calls, links sent and opened,
// applications, identity checks, payments) rather than from a stage someone typed in.

import { STAGE_RANK, type Application, type Customer, type Payment } from "./store.ts";

export const FUNNEL = [
  { key: "lead", label: "Lead", what: "Started a call or chat" },
  { key: "engaged", label: "Engaged", what: "Talked with Riya" },
  { key: "interested", label: "Interested", what: "Got a card recommendation" },
  { key: "app_started", label: "Application started", what: "Link sent, or filled in live on the call" },
  { key: "app_opened", label: "Application opened", what: "Opened the link or filled it in with Riya" },
  { key: "app_submitted", label: "Application submitted", what: "Submitted on the call or the form" },
  { key: "kyc_verified", label: "Identity verified", what: "Completed DigiLocker" },
  { key: "pay_sent", label: "Payment link sent", what: "Joining fee or deposit link sent" },
  { key: "pay_opened", label: "Payment link opened", what: "Opened the payment page" },
  { key: "paid", label: "Paid (converted)", what: "Joining fee or deposit paid" },
] as const;
export type FunnelKey = (typeof FUNNEL)[number]["key"];

export const SIDE = [
  { key: "callback", label: "Callback booked" },
  { key: "not_interested", label: "Not interested" },
  { key: "opted_out", label: "Opted out of reminders" },
] as const;

const has = (e: { journey?: { step: string }[] }, ...steps: string[]) => (e.journey ?? []).some((j) => steps.includes(j.step));

/** Which funnel steps a customer has actually done (indexes into FUNNEL). */
export function stepsDone(c: Customer, apps: Application[], pays: Payment[]): Set<number> {
  const mine = apps.filter((a) => a.customerId === c.id);
  const myPays = pays.filter((p) => p.customerId === c.id);
  const done = new Set<number>([0]);
  if (c.stage !== "new" || c.callIds.length > 1) done.add(1);
  if ((STAGE_RANK[c.stage] >= STAGE_RANK.interested && c.stage !== "not_interested") || mine.length) done.add(2);
  if (mine.length) done.add(3);
  if (mine.some((a) => a.status === "draft" || a.status === "submitted" || has(a, "link_opened", "page_viewed", "form_started"))) done.add(4);
  if (mine.some((a) => a.status === "submitted")) done.add(5);
  if (mine.some((a) => a.kycVerified)) done.add(6);
  if (myPays.length) done.add(7);
  if (myPays.some((p) => p.status === "paid" || has(p, "link_opened", "page_viewed", "method_selected"))) done.add(8);
  if (myPays.some((p) => p.status === "paid")) done.add(9);
  for (const i of [...done]) if (i >= 1) done.add(1); // anyone who did anything also engaged
  return done;
}

/** The furthest step a customer has actually reached: where they are now. */
export function funnelIndex(c: Customer, apps: Application[], pays: Payment[]): number {
  return Math.max(...stepsDone(c, apps, pays));
}

export function sideStatus(c: Customer): string[] {
  const s: string[] = [];
  if (c.stage === "callback" || c.profile.callback) s.push("callback");
  if (c.stage === "not_interested") s.push("not_interested");
  if (c.profile.reminders_opt_out) s.push("opted_out");
  return s;
}
