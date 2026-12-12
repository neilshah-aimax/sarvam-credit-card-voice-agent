import { runMigrations } from "@/lib/migrations";
import { db } from "@/lib/store";
import { FUNNEL, SIDE, funnelIndex, sideStatus, stepsDone } from "@/lib/funnel";
import { StaffNav, Score, fmtDate, LANG_LABEL, maskMobile } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

export default async function CRM({ searchParams }: { searchParams: { step?: string } }) {
  await runMigrations().catch(() => {});
  const [all, calls, apps, pays] = await Promise.all([db.listCustomers(), db.listCalls(), db.listApplications(), db.listPayments()]);
  const idx = new Map(all.map((c) => [c.id, funnelIndex(c, apps, pays)]));
  const side = new Map(all.map((c) => [c.id, sideStatus(c, apps, pays)]));
  const done = new Map(all.map((c) => [c.id, stepsDone(c, apps, pays)]));
  const reached = (i: number) => all.filter((c) => done.get(c.id)!.has(i)).length;
  const here = (i: number) => all.filter((c) => idx.get(c.id) === i).length;
  const sideCount = (k: string) => all.filter((c) => side.get(c.id)!.includes(k)).length;
  const top = Math.max(1, all.length);

  // Clicking a stage shows only the customers who are at that stage now.
  const step = searchParams.step;
  const fi = FUNNEL.findIndex((f) => f.key === step);
  const customers = fi >= 0 ? all.filter((c) => idx.get(c.id) === fi) : SIDE.some((x) => x.key === step) ? all.filter((c) => side.get(c.id)!.includes(step!)) : all;
  const filterLabel = fi >= 0 ? FUNNEL[fi].label : SIDE.find((x) => x.key === step)?.label;
  const analysed = calls.filter((c) => c.analytics);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined);

  return (
    <div className="staff">
      <StaffNav active="crm" />
      <main className="staff-main">
        <h1>CRM database · customers</h1>
        <div className="kpis">
          <div><span>Customers</span><b>{all.length}</b></div>
          <div><span>Calls</span><b>{calls.length}</b></div>
          <div><span>Avg sentiment</span><b>{avg(analysed.map((c) => c.analytics!.sentiment)) ?? "–"}</b></div>
          <div><span>Avg willingness</span><b>{avg(analysed.map((c) => c.analytics!.willingness)) ?? "–"}</b></div>
          <div><span>Applications submitted</span><b>{apps.filter((a) => a.status === "submitted").length}</b></div>
          <div><span>Cards activated</span><b>{apps.filter((a) => a.issue?.status === "active").length}</b></div>
        </div>

        <section className="panel">
          <h3>Acquisition funnel</h3>
          <p className="muted small">Bars show how many customers actually completed each stage. Click a stage to see the customers who are there now.</p>
          <div className="funnel">
            {FUNNEL.map((f, i) => (
              <a key={f.key} href={`/crm?step=${f.key}`} className={`frow link ${step === f.key ? "sel" : ""}`} title={f.what}>
                <span className="flabel">{i + 1}. {f.label}</span>
                <span className="fbar"><i style={{ width: `${(reached(i) / top) * 100}%` }} /></span>
                <b>{reached(i)}</b>
                <span className="fhere">{here(i)} here now →</span>
              </a>
            ))}
            {SIDE.map((x) => (
              <a key={x.key} href={`/crm?step=${x.key}`} className={`frow lost link ${step === x.key ? "sel" : ""}`}>
                <span className="flabel">{x.label}</span>
                <span className="fbar"><i style={{ width: `${(sideCount(x.key) / top) * 100}%` }} /></span>
                <b>{sideCount(x.key)}</b>
                <span className="fhere">view →</span>
              </a>
            ))}
          </div>
        </section>

        {filterLabel && (
          <p className="filterbar">Showing {customers.length} customer{customers.length === 1 ? "" : "s"} at: <b>{filterLabel}</b> <a href="/crm">Show all</a></p>
        )}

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
                    <td><span className={`stage ${idx.get(c.id)! >= 9 ? "st-converted" : idx.get(c.id)! >= 7 ? "st-application_submitted" : ""}`}>{FUNNEL[idx.get(c.id)!].label}</span>{side.get(c.id)!.length ? <><br /><span className="muted small">{side.get(c.id)!.map((k) => SIDE.find((x) => x.key === k)!.label).join(", ")}</span></> : null}</td>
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
