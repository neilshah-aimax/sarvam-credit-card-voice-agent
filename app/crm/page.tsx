import { runMigrations } from "@/lib/migrations";
import { db } from "@/lib/store";
import { FUNNEL, SIDE, funnelIndex, sideStatus, stepsDone } from "@/lib/funnel";
import { StaffNav, Score, fmtDate, LANG_LABEL, maskMobile } from "@/components/StaffNav";
import { applyFilter, qs, readFilter } from "@/lib/filters";
import { nextStep } from "@/lib/nextStep";
import { Filters } from "@/components/Filters";
import { FunnelChart } from "@/components/FunnelChart";

export const dynamic = "force-dynamic";

export default async function CRM({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  await runMigrations().catch(() => {});
  const [allCustomers, calls, apps, pays, cbs] = await Promise.all([db.listCustomers(), db.listCalls(), db.listApplications(), db.listPayments(), db.listCallbacks()]);
  const everyone = allCustomers.filter((c) => !c.flags?.includes("test"));
  const f = readFilter(searchParams);
  // The funnel and the table both follow the filters.
  const all = applyFilter(everyone, f, { apps, cbs });
  const idx = new Map(all.map((c) => [c.id, funnelIndex(c, apps, pays)]));
  const side = new Map(all.map((c) => [c.id, sideStatus(c, apps, pays)]));
  const done = new Map(all.map((c) => [c.id, stepsDone(c, apps, pays)]));
  const reached = (i: number) => all.filter((c) => done.get(c.id)!.has(i)).length;
  const here = (i: number) => all.filter((c) => idx.get(c.id) === i).length;
  const sideCount = (k: string) => all.filter((c) => side.get(c.id)!.includes(k)).length;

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

        <Filters action="/crm" f={f} step={step} count={all.length} total={everyone.length} />
        {searchParams.msg && <p className="filterbar">{searchParams.msg}</p>}

        <section className="panel">
          <h3>Acquisition funnel</h3>
          <p className="muted small">Each bar is the number of customers who completed that stage; the percentage is conversion from the stage before. Click a stage to list the customers who are there now.</p>
          <FunnelChart
            reached={FUNNEL.map((_, i) => reached(i))}
            here={FUNNEL.map((_, i) => here(i))}
            side={Object.fromEntries(SIDE.map((x) => [x.key, sideCount(x.key)]))}
            selected={step}
            href={(k) => `/crm${qs(f, { step: k })}`}
          />
        </section>

        {filterLabel && (
          <p className="filterbar">Showing {customers.length} customer{customers.length === 1 ? "" : "s"} at: <b>{filterLabel}</b> <a href={`/crm${qs(f)}`}>Show all stages</a></p>
        )}

        <section className="panel">
          <div className="table-wrap">
            <table className="crm">
              <thead>
                <tr>
                  <th>Customer</th><th>Stage</th><th>Next step</th><th>Willingness</th><th>Sentiment</th><th>Latest call summary</th><th>Language</th><th>Mobile / IP</th><th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {customers.length === 0 && (
                  <tr><td colSpan={9} className="muted">No customers match. Start a call on the <a href="/talk">Talk to Riya</a> page.</td></tr>
                )}
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td><a href={`/crm/${c.id}`}><b>{c.name ?? "Unknown caller"}</b></a><br /><span className="muted small">{c.city ?? ""}</span>{c.flags?.length ? <><br /><span className="flagnote" title={c.flags.join("\n")}>⚠ {c.flags.length} identity note{c.flags.length > 1 ? "s" : ""}</span></> : null}</td>
                    <td><span className={`stage ${idx.get(c.id)! >= 9 ? "st-converted" : idx.get(c.id)! >= 7 ? "st-application_submitted" : ""}`}>{FUNNEL[idx.get(c.id)!].label}</span>{side.get(c.id)!.length ? <><br /><span className="muted small">{side.get(c.id)!.map((k) => SIDE.find((x) => x.key === k)!.label).join(", ")}</span></> : null}</td>
                    <td className="nextstep">
                      {(() => {
                        const n = nextStep(c, apps, pays, cbs);
                        return (
                          <>
                            <b>{n.label}</b>
                            {n.when && <span className={`due ${n.overdue ? "late" : ""}`}>{n.overdue ? "Was due " : "Due "}{n.when}</span>}
                            <form method="post" action="/api/callnow">
                              <input type="hidden" name="customerId" value={c.id} />
                              <input type="hidden" name="back" value={`/crm${qs(f, { step })}`} />
                              <button className="btn tiny" disabled={!n.canCall} title={n.callNote}>📞 Call now</button>
                            </form>
                          </>
                        );
                      })()}
                    </td>
                    <td><Score value={c.avgWillingness} /></td>
                    <td><Score value={c.avgSentiment} /></td>
                    <td className="clip">{c.latestCallSummary ?? <span className="muted">–</span>}</td>
                    <td>{LANG_LABEL[c.language] ?? c.language}</td>
                    <td>{maskMobile(c.mobile) || <span className="muted small">{c.ip ?? "–"}</span>}</td>
                    <td className="small">{fmtDate(c.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <p className="muted small">Call now rings the customer&apos;s open Aakash Bank page (a stand-in for their phone) and is allowed only 10 AM to 9 PM India time, or at a time the customer asked for and confirmed. Returning customers are matched by mobile number first, then by the same browser. City is approximate from the network and confirmed on the call.</p>
      </main>
    </div>
  );
}
