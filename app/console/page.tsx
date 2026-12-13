import { runMigrations } from "@/lib/migrations";
import { StaffNav, SYSTEMS } from "@/components/StaffNav";
import { db, storageMode } from "@/lib/store";
import { FAQ } from "@/lib/knowledge";
import { dispatchDueCallbacks } from "@/lib/callbacks";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

// The systems Riya touches during a call, in the order a call uses them.
const STACK = [
  { name: "Saaras v4 (Sarvam AI)", role: "Speech-to-text", detail: "Hears the customer in English, Hindi, Marathi, Gujarati or a mix", kind: "model" },
  { name: "Sarvam-105B (Sarvam AI)", role: "Reasoning and tool use", detail: "Decides what to say and which system to use next", kind: "model" },
  { name: "Bulbul v3 (Sarvam AI)", role: "Text-to-speech", detail: "Riya's voice, streamed sentence by sentence", kind: "model" },
  { name: "Compliance engine", role: "Checks every reply before it is spoken", detail: "Masks PAN/Aadhaar/OTP the customer says; blocks restricted asks, misleading claims and pushy selling", kind: "guard" },
  { name: "Knowledge base", role: "Product answers", detail: `${FAQ.length} FAQs plus the card catalogue, looked up on every turn`, kind: "data", href: "/help" },
  { name: "CRM database", role: "Customer records", detail: "Matched by mobile number or browser; stage, profile and history", kind: "data", href: "/crm" },
  { name: "Applications", role: "Live application form", detail: "Filled in on the call; identity checked by the customer via DigiLocker", kind: "data", href: "/crm" },
  { name: "Payments", role: "Payment links", detail: "Joining fee or fixed deposit, simulated gateway", kind: "data" },
  { name: "Credit decision engine (simulated)", role: "Underwriting", detail: "Bureau report, policy rules, credit limit; refers borderline cases to a credit officer", kind: "data", href: "/decisions" },
  { name: "Card management system (simulated)", role: "Issue and activate", detail: "Card issued, dispatched, activated with OTP; closed if not activated in 30 days", kind: "data", href: "/decisions" },
  { name: "Messaging gateway", role: "SMS and email", detail: "Application, payment, callback and card-detail messages", kind: "data", href: "/inbox" },
  { name: "Callback scheduler", role: "Booked callbacks", detail: "Reminder at the booked time the customer agreed to", kind: "data", href: "/callbacks" },
  { name: "Call records and analytics", role: "After the call", detail: "Transcript, summary, sentiment and willingness to buy", kind: "data", href: "/analytics" },
];

export default async function Console() {
  await runMigrations().catch(() => {});
  const h = headers();
  await dispatchDueCallbacks(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`).catch(() => []);
  const [customers, calls, msgs, cbs] = await Promise.all([db.listCustomers(), db.listCalls(), db.listMessages(), db.listCallbacks()]);
  const live = calls.filter((c) => !c.endedAt && Date.now() - Date.parse(c.startedAt) < 30 * 60000).length;
  const counts: Record<string, string> = {
    monitor: `${live} live now`,
    crm: `${customers.length} customers`,
    calls: `${calls.length} calls`,
    analytics: `${calls.filter((c) => c.analytics).length} analysed`,
    callbacks: `${cbs.filter((c) => c.status === "scheduled").length} upcoming`,
    inbox: `${msgs.length} messages`,
    followups: "links and reminders",
    decisions: "credit decisions",
  };
  return (
    <div className="staff">
      <StaffNav active="console" />
      <main className="staff-main">
        <h1>Riya Ops: the systems behind Riya</h1>
        <p className="muted">
          Everything Riya uses during a customer call. Customers only ever see the bank website, the call page and their own links; these pages are for
          bank staff. Storage: {storageMode === "redis" ? "Upstash Redis (persistent)" : "temporary memory"}.
        </p>

        <section className="panel tradeoffs">
          <h3>Before you test: deliberate trade-offs</h3>
          <p className="small muted">These are choices, not oversights. The full table, with what production would do, is in the README on GitHub.</p>
          <ul className="small">
            <li><b>Four conversation languages</b> (English, Hindi, Marathi, Gujarati). Punjabi or Bengali callers are understood, but Riya replies in Hindi or English, because a language counts as supported only when its compliance wording, SMS templates and test cases exist.</li>
            <li><b>About 1.5 to 2 seconds a turn.</b> Speech-to-text runs per sentence; streaming was left out on purpose (it needs an always-on relay so the API key never reaches a browser).</li>
            <li><b>Rules are enforced in code</b>, not just in instructions: consent to apply or to a callback time is checked against the customer&apos;s own words; every card suggestion must come from the decision tree; numbers are masked. Occasionally that makes Riya cautious; that is preferred to a compliance miss.</li>
            <li><b>One card per need.</b> If a customer doesn&apos;t qualify for the card their need calls for, Riya says so and what it needs, rather than stretching another card.</li>
            <li><b>Test scores move a few points run to run</b>: the grader is a language model too. Every round, fix and corrected test is logged on the Test suite page.</li>
            <li><b>Simulated by design:</b> the phone line (a browser page), SMS, payments, KYC and the credit decision. Each is labelled where it happens.</li>
          </ul>
        </section>

        <section className="panel">
          <h3>How a call flows</h3>
          <ol className="stack">
            {STACK.map((s) => (
              <li key={s.name} className={s.kind}>
                <b>{s.href ? <a href={s.href}>{s.name}</a> : s.name}</b>
                <span>{s.role}</span>
                <small>{s.detail}</small>
              </li>
            ))}
          </ol>
        </section>

        <div className="sys-grid">
          {SYSTEMS.filter((s) => s.id !== "console").map((s) => (
            <a key={s.id} className="panel sys" href={s.href}>
              <b>{s.label}</b>
              <span className="muted small">{s.what}</span>
              <em>{counts[s.id]}</em>
            </a>
          ))}
          <a className="panel sys" href="/help">
            <b>Knowledge base</b>
            <span className="muted small">The public FAQ page Riya answers from</span>
            <em>{FAQ.length} FAQs</em>
          </a>
        </div>
      </main>
    </div>
  );
}
