import { headers } from "next/headers";
import { db } from "@/lib/store";
import { canCallNow, dispatchDueCallbacks, formatIndia } from "@/lib/callbacks";
import { StaffNav, LANG_LABEL, maskMobile } from "@/components/StaffNav";
import { AutoRefresh } from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

const LABEL = { scheduled: "Scheduled", reminder_sent: "Reminder sent", completed: "Customer came back", cancelled: "Cancelled" } as const;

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
          Callbacks Riya booked on calls, only at a time the customer agreed to. Riya (AI) calls between 10 AM and 9 PM India time, the default window for sales
          calls under TRAI&apos;s TCCCPR 2018, or between 7 AM and 11 PM when the customer explicitly asks for and confirms a time outside it (marked below).
          Specialists call Monday to Saturday, 10 AM to 7 PM. At the booked time the customer gets a message with a link that reopens the
          conversation with Riya, who already has their context. Reminders are sent automatically about every 5 minutes. In production, the same booking would
          place an outbound call from a registered number through Sarvam&apos;s voice agent platform.
        </p>
        {searchParams.msg && <p className="filterbar">{searchParams.msg}</p>}
        <p className="muted small">At the booked time, the customer&apos;s open Aakash Bank page rings by itself (if calling is allowed then). Use Call now to ring them straight away.</p>
        <section className="panel">
          <table className="crm">
            <thead><tr><th>Due (India time)</th><th>Customer</th><th>Mobile</th><th>About</th><th>Language</th><th>With</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {sorted.length === 0 && <tr><td colSpan={8} className="muted">No callbacks yet. Ask Riya to call you back at a time that suits you.</td></tr>}
              {sorted.map((c) => {
                const p = cust(c.customerId);
                const overdue = c.status === "scheduled" && Date.parse(c.dueAt) < Date.now();
                return (
                  <tr key={c.id}>
                    <td><b>{formatIndia(c.dueAt)}</b>{c.requested ? <><br /><span className="muted small">&quot;{c.requested}&quot;</span></> : null}</td>
                    <td><a href={`/crm/${c.customerId}`}>{p?.name ?? "Unknown"}</a></td>
                    <td>{maskMobile(p?.mobile) || "–"}</td>
                    <td className="small">{c.topic}</td>
                    <td>{LANG_LABEL[c.language] ?? c.language}</td>
                    <td>{c.specialist ? "Human specialist" : "Riya"}{c.outsideHoursConsent ? <><br /><span className="muted small">Outside 10 AM–9 PM, customer consented</span></> : null}</td>
                    <td><span className={`stage ${c.status === "completed" ? "st-converted" : overdue ? "st-callback" : ""}`}>{LABEL[c.status]}</span></td>
                    <td className="small">
                      {(c.status === "scheduled" || c.status === "reminder_sent") && (
                        <form method="post" action="/api/callnow" style={{ marginBottom: 6 }}>
                          <input type="hidden" name="customerId" value={c.customerId} />
                          <input type="hidden" name="back" value="/callbacks" />
                          <button className="btn primary" disabled={!canCallNow(new Date(), c).ok} title={canCallNow(new Date(), c).reason}>📞 Call now</button>
                        </form>
                      )}
                      {(c.status === "scheduled" || c.status === "reminder_sent") && (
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
