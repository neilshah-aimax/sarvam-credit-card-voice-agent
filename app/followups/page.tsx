import { headers } from "next/headers";
import { db, type JourneyEvent } from "@/lib/store";
import { CADENCE, pendingItems, runDueReminders } from "@/lib/nudges";
import { formatIndia } from "@/lib/callbacks";
import { StaffNav, LANG_LABEL, maskMobile, fmtDate } from "@/components/StaffNav";
import { AutoRefresh } from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

const STATE: Record<string, string> = {
  app_unopened: "Application link not opened",
  app_incomplete: "Application opened, not submitted",
  kyc_pending: "Submitted, identity check pending",
  payment_pending: "Payment not made",
  activation_pending: "Card issued, not activated",
};
const STEP: Record<string, string> = {
  link_sent: "Link sent",
  link_opened: "Link opened",
  page_viewed: "Page viewed",
  form_started: "Started filling",
  submitted: "Submitted",
  kyc_verified: "Identity verified",
  method_selected: "Chose payment method",
  paid: "Paid",
  decision_approved: "Approved",
  decision_referred: "Referred to credit officer",
  decision_declined: "Declined",
  decision_counter_offer: "Offered another card",
  offer_accepted: "Accepted the other card",
  card_issued: "Card issued",
  card_dispatched: "Card dispatched",
  card_delivered: "Card delivered",
  card_activated: "Card activated",
  card_closed: "Card closed",
};
const label = (j: JourneyEvent) => (j.step.startsWith("reminder_") ? `Reminder ${j.step.split("_")[1]}` : STEP[j.step] ?? j.step);

export default async function FollowUps() {
  const h = headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  await runDueReminders(base).catch(() => []);
  const [items, msgs] = await Promise.all([pendingItems(), db.listMessages()]);
  const linkMsgs = msgs.filter((m) => m.trackedLink && m.channel !== "chat");
  const opened = linkMsgs.filter((m) => (m.clicks ?? 0) > 0).length;
  const chatLinks = msgs.filter((m) => m.trackedLink && m.channel === "chat");
  return (
    <div className="staff">
      <StaffNav active="followups" />
      <AutoRefresh seconds={30} />
      <main className="staff-main">
        <h1>Follow-ups and reminders</h1>
        <div className="kpis">
          <div><span>Links sent by SMS or email</span><b>{linkMsgs.length}</b></div>
          <div><span>Opened</span><b>{linkMsgs.length ? `${opened} (${Math.round((opened / linkMsgs.length) * 100)}%)` : "–"}</b></div>
          <div><span>Links shared in chat, opened</span><b>{chatLinks.filter((m) => (m.clicks ?? 0) > 0).length} / {chatLinks.length}</b></div>
          <div><span>Customers with something pending</span><b>{new Set(items.map((i) => i.customer.id)).size}</b></div>
        </div>

        <section className="panel">
          <h3>Waiting on the customer</h3>
          <table className="crm">
            <thead><tr><th>Customer</th><th>What&apos;s pending</th><th>Journey so far</th><th>Reminders</th><th>Next reminder</th><th></th></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={6} className="muted">Nothing pending. Every application and payment link sent has been completed.</td></tr>}
              {items.map((p) => (
                <tr key={p.id}>
                  <td><a href={`/crm/${p.customer.id}`}><b>{p.customer.name ?? "Unknown"}</b></a><br /><span className="muted small">{maskMobile(p.customer.mobile) || p.customer.email || "chat only"} · {LANG_LABEL[p.customer.language] ?? p.customer.language}</span></td>
                  <td>{STATE[p.kind]}<br /><span className="muted small">{p.id}{p.card ? ` · ${p.card}` : ""}</span></td>
                  <td className="small">
                    <ol className="journey">
                      {(p.entity.journey ?? []).map((j, i) => (
                        <li key={i} className={j.step.startsWith("reminder_") ? "rem" : ""}><b>{label(j)}</b> {fmtDate(j.at)}{j.detail ? <span className="muted"> · {j.detail}</span> : null}</li>
                      ))}
                    </ol>
                  </td>
                  <td>{p.remindersSent} of {p.kind === "activation_pending" ? 3 : CADENCE.length}</td>
                  <td className="small">{p.blockedReason ? <span className="muted">{p.blockedReason}</span> : p.nextDueAt ? formatIndia(new Date(p.nextDueAt)) : "–"}</td>
                  <td>
                    {!p.blockedReason && (
                      <form method="post" action="/api/followups"><input type="hidden" name="id" value={p.id} /><button className="btn">Send next reminder now</button></form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3>How reminders work</h3>
          <ul className="small">
            <li><b>When:</b> {CADENCE.map((x) => `${x} h`).join(", ")} after the customer&apos;s last progress (sending, opening, starting). Any progress restarts the clock. Only between 9 AM and 8 PM, at most one reminder per customer every 12 hours, three per item.</li>
            <li><b>What:</b> service messages about what the customer started on the call, in their preferred language, with one clear link and an opt-out link. No offers or other products, which would make them promotional under TRAI rules.</li>
            <li><b>Stops:</b> when the step is completed, the customer opts out (link or on a call), says they are not interested, or 7 days pass since their last activity.</li>
            <li><b>Then a call:</b> after the last reminder, if the customer agreed to be contacted, one assisted callback with Riya is booked in the Callback scheduler. In production this is an outbound call from the bank&apos;s 1600-series number.</li>
          </ul>
        </section>

        <section className="panel">
          <h3>Every link sent</h3>
          <table className="crm small">
            <thead><tr><th>Sent</th><th>Customer</th><th>Type</th><th>Channel</th><th>Opened</th><th>First opened</th></tr></thead>
            <tbody>
              {msgs.filter((m) => m.trackedLink).slice(0, 60).map((m) => (
                <tr key={m.id}>
                  <td>{fmtDate(m.createdAt)}</td>
                  <td><a href={`/crm/${m.customerId}`}>{m.customerId}</a></td>
                  <td>{m.kind}{m.ref ? ` · ${m.ref.id}` : ""}</td>
                  <td>{m.channel === "chat" ? "Chat" : m.channel.toUpperCase()}</td>
                  <td>{m.clicks ? `${m.clicks}×` : <span className="muted">Not yet</span>}</td>
                  <td>{m.firstClickAt ? fmtDate(m.firstClickAt) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small">SMS has no read receipts, so &quot;opened&quot; means the link was tapped. Email opens could be tracked with an invisible image, but many mail apps block or fake those, so we count link taps only.</p>
        </section>
      </main>
    </div>
  );
}
