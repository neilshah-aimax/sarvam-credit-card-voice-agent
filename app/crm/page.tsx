import { runMigrations } from "@/lib/migrations";
import { db, STAGES, STAGE_RANK, type Stage } from "@/lib/store";
import { StaffNav, Score, fmtDate, LANG_LABEL, maskMobile } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

export default async function CRM() {
  await runMigrations().catch(() => {});
  const [customers, calls, apps, pays] = await Promise.all([db.listCustomers(), db.listCalls(), db.listApplications(), db.listPayments()]);
  const count = (s: Stage) => customers.filter((c) => c.stage === s).length;
  // Funnel: each stage counts customers who reached it or went further.
  // Callback is a side branch (an interested customer who asked to talk later), so it is shown separately.
  const order: Stage[] = ["new", "engaged", "interested", "application_sent", "application_submitted", "converted"];
  const reached = (s: Stage) => customers.filter((c) => c.stage !== "not_interested" && (c.stage === "callback" ? STAGE_RANK.interested : STAGE_RANK[c.stage]) >= STAGE_RANK[s]).length;
  const top = Math.max(1, customers.filter((c) => c.stage !== "not_interested").length);
  const analysed = calls.filter((c) => c.analytics);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined);

  return (
    <div className="staff">
      <StaffNav active="crm" />
      <main className="staff-main">
        <h1>CRM database · customers</h1>
        <div className="kpis">
          <div><span>Customers</span><b>{customers.length}</b></div>
          <div><span>Calls</span><b>{calls.length}</b></div>
          <div><span>Avg sentiment</span><b>{avg(analysed.map((c) => c.analytics!.sentiment)) ?? "–"}</b></div>
          <div><span>Avg willingness</span><b>{avg(analysed.map((c) => c.analytics!.willingness)) ?? "–"}</b></div>
          <div><span>Applications sent / submitted</span><b>{apps.length} / {apps.filter((a) => a.status === "submitted").length}</b></div>
          <div><span>Fees paid</span><b>{pays.filter((p) => p.status === "paid").length}</b></div>
        </div>

        <section className="panel">
          <h3>Sales funnel</h3>
          <div className="funnel">
            {order.map((s) => (
              <div key={s} className="frow">
                <span className="flabel">{STAGES.find((x) => x.id === s)!.label}</span>
                <span className="fbar"><i style={{ width: `${(reached(s) / top) * 100}%` }} /></span>
                <b>{reached(s)}</b>
              </div>
            ))}
            <div className="frow lost">
              <span className="flabel">Callback scheduled</span>
              <span className="fbar"><i style={{ width: `${(count("callback") / Math.max(1, customers.length)) * 100}%` }} /></span>
              <b>{count("callback")}</b>
            </div>
            <div className="frow lost">
              <span className="flabel">Not interested</span>
              <span className="fbar"><i style={{ width: `${(count("not_interested") / Math.max(1, customers.length)) * 100}%` }} /></span>
              <b>{count("not_interested")}</b>
            </div>
          </div>
          <p className="muted small">The first six bars count customers who reached that stage or went further. Callback and not interested are current status.</p>
        </section>

        <section className="panel">
          <div className="table-wrap">
            <table className="crm">
              <thead>
                <tr>
                  <th>Customer</th><th>Mobile / IP</th><th>Language</th><th>Avg sentiment</th><th>Avg willingness</th><th>Latest call summary</th><th>Account summary</th><th>Stage</th><th>Calls</th><th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 && (
                  <tr><td colSpan={10} className="muted">No customers yet. Start a call on the <a href="/talk">Talk to Riya</a> page.</td></tr>
                )}
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td><a href={`/crm/${c.id}`}><b>{c.name ?? "Unknown caller"}</b></a><br /><span className="muted small">{c.city ?? ""}</span>{c.flags?.length ? <><br /><span className="flagnote" title={c.flags.join("\n")}>⚠ {c.flags.length} identity note{c.flags.length > 1 ? "s" : ""}</span></> : null}</td>
                    <td>{maskMobile(c.mobile) || <span className="muted small">{c.ip ?? "–"}</span>}</td>
                    <td>{LANG_LABEL[c.language] ?? c.language}</td>
                    <td><Score value={c.avgSentiment} /></td>
                    <td><Score value={c.avgWillingness} /></td>
                    <td className="clip">{c.latestCallSummary ?? <span className="muted">–</span>}</td>
                    <td className="clip">{c.accountSummary ?? <span className="muted">–</span>}</td>
                    <td><span className={`stage st-${c.stage}`}>{STAGES.find((s) => s.id === c.stage)?.label}</span></td>
                    <td>{c.callIds.length}</td>
                    <td className="small">{fmtDate(c.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <p className="muted small">Returning customers are matched by mobile number first, then by the same browser. City is approximate from the network and confirmed on the call.</p>
      </main>
    </div>
  );
}
