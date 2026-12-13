// Self-correcting compliance. After a call, every rule still marked as missed triggers a fix the bank
// can make on its own: send what should have been said, correct a wrong statement, pause anything
// started without proper disclosure, apologise where it is owed, and open a human review. Everything
// is logged on the call, so the audit trail shows the miss, the fix and when it happened.
// (A design for a demo, not legal advice: a bank's compliance and legal teams would set the actual policy.)

import { db, type Call, type Customer } from "./store.ts";
import { event, type RuleStatus } from "./compliance.ts";
import { sendMessage } from "./messaging.ts";
import { render, type TemplateKind } from "./templates.ts";

type Fix = { template?: TemplateKind; link?: string; review: boolean; action: string; pauseApplication?: boolean };

const FIXES: Record<string, (c: { card?: string; baseUrl: string; cardId?: string }) => Fix> = {
  contact_info: () => ({ template: "closing_contact", review: false, action: "Sent customer care, nodal officer and RBI Ombudsman details" }),
  fee_disclosure: ({ baseUrl, cardId }) => ({ template: "fees_after_call", link: cardId ? `${baseUrl}/cards/${cardId}` : `${baseUrl}/help`, review: true, pauseApplication: true, action: "Sent an apology with the fees and key terms; application paused until the customer confirms" }),
  no_misleading_claims: () => ({ template: "correction_claim", review: true, action: "Sent a written correction and apology" }),
  explicit_consent_card: () => ({ template: "apology_review", review: true, pauseApplication: true, action: "Application paused; apology sent; supervisor to confirm consent with the customer" }),
};
const DEFAULT_FIX: Fix = { template: "apology_review", review: true, action: "Apology sent; supervisor to review the call" };

/** The channel we may use after the call: consented SMS or email, else the chat thread they saw. */
function channelFor(c: Customer) {
  if (c.mobile && c.profile.contact_consent) return { channel: "sms" as const, to: c.mobile };
  if (c.email && c.profile.contact_consent) return { channel: "email" as const, to: c.email };
  return { channel: "chat" as const, to: "this conversation" };
}

export async function remediate(call: Call, customer: Customer, state: Record<string, RuleStatus>, baseUrl: string) {
  const missed = Object.entries(state).filter(([, s]) => s === "alert").map(([r]) => r);
  if (!missed.length) return [];
  const apps = (await db.listApplications()).filter((a) => a.customerId === customer.id && a.callId === call.id);
  const app = apps[0];
  const { CARDS } = await import("./knowledge.ts");
  const card = CARDS.find((x) => x.name === app?.card);
  const done: string[] = [];
  const sent = new Set<string>();
  for (const rule of missed) {
    if (call.compliance.some((e) => e.rule === rule && e.severity === "remediated")) continue;
    const fix = (FIXES[rule] ?? (() => DEFAULT_FIX))({ card: card?.name, baseUrl, cardId: card?.id });
    // One apology message per call is enough, even if several rules were missed.
    if (fix.template && !sent.has(fix.template)) {
      const to = channelFor(customer);
      const body = render(fix.template, customer.language, { card: card?.name ?? "credit card" });
      await sendMessage({ customerId: customer.id, channel: to.channel, to: to.to, kind: "info", link: fix.link, body, language: customer.language, baseUrl });
      sent.add(fix.template);
    }
    if (fix.pauseApplication && app) {
      app.journey = [...(app.journey ?? []), { at: new Date().toISOString(), step: "paused", detail: `Paused after a compliance miss (${rule}) until the customer confirms` }];
      await db.saveApplication(app);
    }
    if (fix.review) {
      const reasons = Array.from(new Set([...(call.review?.reasons ?? []), rule]));
      call.review = { status: "open", reasons, openedAt: call.review?.openedAt ?? new Date().toISOString() };
    }
    call.compliance.push(event(rule, "remediated", "Fixed after the call.", fix.action));
    done.push(`${rule}: ${fix.action}`);
  }
  return done;
}
