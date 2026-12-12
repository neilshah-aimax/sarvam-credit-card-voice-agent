import { db } from "@/lib/store";
import { StaffNav, fmtDate } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

const OUT: Record<string, { label: string; cls: string }> = {
  approved: { label: "Approved", cls: "good" },
  referred: { label: "With credit officer", cls: "warn" },
  counter_offer: { label: "Offered another card", cls: "warn" },
  declined: { label: "Declined", cls: "bad" },
};
const inr = (n?: number) => (n === undefined ? "–" : `₹${n.toLocaleString("en-IN")}`);

export default async function Decisions() {
  const [apps, customers] = await Promise.all([db.listApplications(), db.listCustomers()]);
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? "Unknown";
  const decided = apps.filter((a) => a.decision).sort((a, b) => Date.parse(b.decision!.decidedAt) - Date.parse(a.decision!.decidedAt));
  const queue = decided.filter((a) => a.decision!.outcome === "referred");
  const waiting = apps.filter((a) => a.status === "submitted" && !a.decision);
  const issued = apps.filter((a) => a.issue);
  const count = (o: string) => decided.filter((a) => a.decision!.outcome === o).length;

  return (
    <div className="staff">
      <StaffNav active="decisions" />
      <main className="staff-main">
        <h1>Credit decisions and card issuance</h1>
        <p className="muted">
          A <b>simulated</b> version of the bank&apos;s loan origination decision and card management system: credit bureau report, policy rules, credit
          limit, and approve, refer, decline or offer another card. Referred applications wait here for a credit officer (the engine refers; a person
          decides). Nothing here contacts a real bureau or card system.
        </p>
        <div className="kpis">
          <div><span>Awaiting identity check</span><b>{waiting.length}</b></div>
          <div><span>Approved</span><b>{count("approved")}</b></div>
          <div><span>With credit officer</span><b>{count("referred")}</b></div>
          <div><span>Offered another card</span><b>{count("counter_offer")}</b></div>
          <div><span>Declined</span><b>{count("declined")}</b></div>
          <div><span>Cards activated / issued</span><b>{issued.filter((a) => a.issue!.status === "active").length} / {issued.length}</b></div>
        </div>

        <section className="panel">
          <h3>Credit officer queue</h3>
          {queue.length === 0 ? <p className="muted small">No applications waiting for review.</p> : (
            <table className="crm">
              <thead><tr><th>Application</th><th>Why it was referred</th><th>Decide</th></tr></thead>
              <tbody>
                {queue.map((a) => (
                  <tr key={a.id}>
                    <td><a href={`/crm/${a.customerId}`}><b>{name(a.customerId)}</b></a><br /><span className="small">{a.card}</span><br /><span className="muted small">{a.id}</span></td>
                    <td className="small"><ul className="plain">{a.decision!.checks.filter((c) => c.result !== "pass").map((c) => <li key={c.rule}>⚠ <b>{c.rule}:</b> {c.detail}</li>)}</ul></td>
                    <td>
                      <form method="post" action="/api/decisions" className="decide">
                        <input type="hidden" name="id" value={a.id} />
                        <input name="note" placeholder="Note (optional)" />
                        <button className="btn primary" name="action" value="approve">Approve {inr(a.decision!.limit)}</button>
                        <button className="btn" name="action" value="decline">Decline</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <h3>All decisions</h3>
          {decided.length === 0 && <p className="muted small">No decisions yet. A decision runs when a submitted application completes its identity check.</p>}
          {decided.map((a) => {
            const d = a.decision!;
            return (
              <details key={a.id} className="dec">
                <summary>
                  <span className={`badge ${OUT[d.outcome].cls}`}>{OUT[d.outcome].label}</span> <b>{name(a.customerId)}</b> · {a.card} · limit {inr(d.limit)}
                  {d.offerCard ? ` · offered ${d.offerCard}` : ""} · {d.by === "staff" ? "credit officer" : "engine"} · {fmtDate(d.decidedAt)}
                </summary>
                <div className="detail-grid">
                  <div>
                    <h4>Rules checked</h4>
                    <table className="crm small">
                      <tbody>
                        {d.checks.map((c) => (
                          <tr key={c.rule}><td>{c.result === "pass" ? "✓" : c.result === "refer" ? "⚠" : "✗"}</td><td><b>{c.rule}</b></td><td>{c.detail}</td></tr>
                        ))}
                      </tbody>
                    </table>
                    {d.reasons.length > 0 && <p className="small"><b>Told the customer:</b> {d.reasons.join(" ")}</p>}
                    {d.staffNote && <p className="small"><b>Officer note:</b> {d.staffNote}</p>}
                  </div>
                  <div>
                    <h4>Credit bureau report (simulated)</h4>
                    <div className="kv small">
                      <span>Score</span><b>{d.bureau.score ?? "No history (new to credit)"}</b>
                      <span>Enquiries, last 6 months</span><b>{d.bureau.enquiries6m}</b>
                      <span>Active cards</span><b>{d.bureau.activeCards}</b>
                      <span>Worst delinquency</span><b>{d.bureau.worstDelinquency}</b>
                      <span>Existing EMIs a month</span><b>{inr(d.bureau.obligationsMonthly)}</b>
                      <span>Consent</span><b>{(a.consents?.bureau ?? "–").replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/, (m) => fmtDate(m))}</b>
                    </div>
                  </div>
                </div>
              </details>
            );
          })}
        </section>

        <section className="panel">
          <h3>Card issuance (simulated card management system)</h3>
          <table className="crm">
            <thead><tr><th>Customer</th><th>Card</th><th>Limit</th><th>Status</th><th>Issued</th><th>Activate by</th><th></th></tr></thead>
            <tbody>
              {issued.length === 0 && <tr><td colSpan={7} className="muted">No cards issued yet.</td></tr>}
              {issued.map((a) => {
                const i = a.issue!;
                return (
                  <tr key={a.id}>
                    <td><a href={`/crm/${a.customerId}`}>{name(a.customerId)}</a></td>
                    <td>{a.card}<br /><span className="muted small">ending {i.last4}</span></td>
                    <td>{inr(i.limit)}</td>
                    <td><span className={`stage ${i.status === "active" ? "st-converted" : i.status === "closed" ? "st-not_interested" : ""}`}>{i.status}</span></td>
                    <td className="small">{fmtDate(i.issuedAt)}</td>
                    <td className="small">{i.status === "active" ? `Activated ${fmtDate(i.activatedAt)}` : i.status === "closed" ? i.closedReason : fmtDate(new Date(Date.parse(i.issuedAt) + 30 * 86400_000).toISOString())}</td>
                    <td>{i.status === "dispatched" && (
                      <form method="post" action="/api/decisions"><input type="hidden" name="id" value={a.id} /><button className="btn" name="action" value="delivered">Mark delivered</button></form>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">RBI rule: a card not activated within 30 days of issue can be activated only with the customer&apos;s OTP consent; otherwise it is closed. The customer gets reminders to activate.</p>
        </section>
      </main>
    </div>
  );
}
