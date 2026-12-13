import { headers } from "next/headers";
import { db } from "@/lib/store";
import { canCallNow, dispatchDueCallbacks, formatIndia } from "@/lib/callbacks";
import { StaffNav, LANG_LABEL, maskMobile } from "@/components/StaffNav";
import { AutoRefresh } from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

const LABEL = { scheduled: "Scheduled", reminder_sent: "Reminder sent", dialing: "Dialling", completed: "Done", missed: "Missed", cancelled: "Cancelled" } as const;
const SMS_LABEL = { confirmation: "Confirmation", reminder: "Reminder", missed_call: "Couldn't reach you", rescheduled: "Apology, new time" } as const;
const ATTEMPT = { ringing: "ringing…", answered: "answered", no_answer: "no answer", declined: "declined" } as const;
const time = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

export default async function Callbacks({ searchParams }: { searchParams: { msg?: string } }) {
  const h = headers();
  await dispatchDueCallbacks(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`).catch(() => []);
  const [allCbs, customers] = await Promise.all([db.listCallbacks(), db.listCustomers()]);
  const testIds = new Set(customers.filter((c) => c.flags?.includes("test")).map((c) => c.id));
  const cbs = allCbs.filter((b) => !testIds.has(b.customerId));
  const cust = (id: string) => customers.find((c) => c.id === id);
  const sorted = [...cbs].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  return (
    <div className="staff">
      <StaffNav active="callbacks" />
      <AutoRefresh seconds={30} />
      <main className="staff-main">
        <h1>Callback scheduler</h1>
        <p className="muted">
          Two kinds of callback, both run automatically. <b>Riya calls</b>: booked on a call at a time the customer agreed to; a confirmation and a reminder SMS
          go out, then at the booked time the dialer rings the customer, retrying up to 3 times, 10 minutes apart; if nobody answers, they get a
          &quot;we couldn&apos;t reach you&quot; SMS with a link to talk to Riya. <b>Customer calls</b>: the customer said they will call us; they get a confirmation
          and a reminder, and the callback closes when they call in (or is marked missed 2 hours later). Riya calls between 10 AM and 9 PM (TRAI&apos;s default
          window for sales calls), or 7 AM to 11 PM when the customer asks for and confirms a time outside it; specialists Monday to Saturday, 10 AM to 7 PM.
          Riya answers incoming calls 24/7. Messages go out only between 10 AM and 9 PM; one that falls outside waits until 10 AM.
        </p>
        {searchParams.msg && <p className="filterbar">{searchParams.msg}</p>}
        <p className="muted small">The loop runs every 5 minutes (scheduled job), whenever a staff page loads, and every 15 seconds while a customer has an Aakash Bank page open. In this demo the &quot;call&quot; rings the customer&apos;s open page; in production it is a phone call from a registered number.</p>
        <section className="panel">
          <table className="crm">
            <thead><tr><th>Due (India time)</th><th>Customer</th><th>Who calls</th><th>About</th><th>SMS</th><th>Dial attempts</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {sorted.length === 0 && <tr><td colSpan={8} className="muted">No callbacks yet. Ask Riya to call you back at a time that suits you.</td></tr>}
              {sorted.map((c) => {
                const p = cust(c.customerId);
                const overdue = c.status === "scheduled" && Date.parse(c.dueAt) < Date.now();
                const open = c.status === "scheduled" || c.status === "reminder_sent" || c.status === "dialing";
                const inbound = c.direction === "customer_calls";
                return (
                  <tr key={c.id}>
                    <td><b>{formatIndia(c.dueAt)}</b>{c.movedFrom ? <><br /><span className="small bad">Moved from {formatIndia(c.movedFrom)}</span></> : null}{c.requested ? <><br /><span className="muted small">&quot;{c.requested}&quot;</span></> : null}</td>
                    <td><a href={`/crm/${c.customerId}`}>{p?.name ?? "Unknown"}</a><br /><span className="muted small">{maskMobile(p?.mobile) || "no mobile"} · {LANG_LABEL[c.language] ?? c.language}</span></td>
                    <td>{inbound ? "Customer calls us" : c.specialist ? "Specialist calls" : "Riya calls"}{c.outsideHoursConsent ? <><br /><span className="muted small">Outside 10 AM–9 PM, customer consented</span></> : null}</td>
                    <td className="small">{c.topic}</td>
                    <td className="small">
                      {(c.sms ?? []).length === 0 ? <span className="muted">–</span> : (c.sms ?? []).map((m, i) => (
                        <div key={i} title={m.note ?? ""}>
                          {SMS_LABEL[m.kind]}: {m.sentAt ? <>sent {time(m.sentAt)}</> : m.skipped ? <span className="muted">skipped ({m.skipped})</span> : <span className="muted">due {time(m.at)}{m.note ? " ⏸" : ""}</span>}
                        </div>
                      ))}
                    </td>
                    <td className="small">
                      {inbound ? <span className="muted">n/a</span> : (c.attempts ?? []).length === 0 ? <span className="muted">{open ? "at the booked time" : "–"}</span> : (c.attempts ?? []).map((a, i) => (
                        <div key={i}>#{i + 1} {time(a.at)}: {ATTEMPT[a.result]}{a.result === "no_answer" && a.reached === false ? <span className="muted"> (no page open)</span> : null}</div>
                      ))}
                    </td>
                    <td><span className={`stage ${c.status === "completed" ? "st-converted" : overdue || c.status === "missed" ? "st-callback" : ""}`}>{c.status === "completed" && inbound ? "Customer called" : c.status === "completed" ? "Answered" : LABEL[c.status]}</span>{c.outcome ? <><br /><span className="muted small">{c.outcome}</span></> : null}</td>
                    <td className="small">
                      {(open || c.status === "missed") && (
                        <form method="post" action="/api/callnow" style={{ marginBottom: 6 }}>
                          <input type="hidden" name="customerId" value={c.customerId} />
                          <input type="hidden" name="back" value="/callbacks" />
                          <button className="btn primary" disabled={!canCallNow(new Date(), c).ok} title={canCallNow(new Date(), c).reason}>📞 Call now</button>
                        </form>
                      )}
                      {open && (
                        <form method="post" action={`/api/callbacks/${c.id}`} style={{ display: "flex", gap: 6 }}>
                          <button className="btn" name="action" value="remind">Send reminder now</button>
                          <button className="btn" name="action" value="cancel">Cancel</button>
                        </form>
                      )}
                      {c.completedCallId && <a href={`/calls/${c.completedCallId}`}>Callback call →</a>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
