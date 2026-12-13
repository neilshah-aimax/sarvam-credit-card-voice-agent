import { db, STAGES, type TurnMetrics } from "@/lib/store";
import { RULES } from "@/lib/compliance";
import { StaffNav, Score, fmtDate, LANG_LABEL } from "@/components/StaffNav";
import { applyFilter, qs, readFilter } from "@/lib/filters";
import { FUNNEL, SIDE, funnelIndex, sideStatus, stepsDone } from "@/lib/funnel";
import { Filters } from "@/components/Filters";
import { FunnelChart } from "@/components/FunnelChart";

export const dynamic = "force-dynamic";

const pct = (xs: number[], p: number) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const ms = (v?: number) => (v === undefined ? "–" : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined);

export default async function Analytics({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const [allCalls, allCustomers, apps, pays, cbs] = await Promise.all([db.listCalls(), db.listCustomers(), db.listApplications(), db.listPayments(), db.listCallbacks()]);
  const everyone = allCustomers.filter((c) => !c.flags?.includes("test"));
  const f = readFilter(searchParams);
  const customers = applyFilter(everyone, f, { apps, cbs });
  const ids = new Set(customers.map((c) => c.id));
  const calls = allCalls.filter((c) => ids.has(c.customerId));
  const done = new Map(customers.map((c) => [c.id, stepsDone(c, apps, pays)]));
  const idx = new Map(customers.map((c) => [c.id, funnelIndex(c, apps, pays)]));
  const analysed = calls.filter((c) => c.analytics);
  const recent = calls.slice(0, 40);
  const metrics: TurnMetrics[] = (await Promise.all(recent.map((c) => db.getMetrics(c.id)))).flat().filter((m) => !m.typed);
  const col = (k: keyof TurnMetrics) => metrics.map((m) => m[k] as number).filter((v) => typeof v === "number" && v > 0);
  const submitted = apps.filter((a) => a.status === "submitted" && ids.has(a.customerId));
  const byLang = Object.entries(calls.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.language]: (acc[c.language] ?? 0) + 1 }), {}));
  const byRule = RULES.map((r) => ({ r, n: calls.reduce((s, c) => s + c.compliance.filter((e) => e.rule === r.id && e.severity !== "info").length, 0) })).filter((x) => x.n > 0);
  const reached = (stage: string) => customers.filter((c) => c.stage === stage).length;

  return (
    <div className="staff">
      <StaffNav active="analytics" />
      <main className="staff-main">
        <h1>Analytics</h1>
        <Filters action="/analytics" f={f} count={customers.length} total={everyone.length} />
        <div className="kpis">
          <div><span>Calls</span><b>{calls.length}</b></div>
          <div><span>Avg customer sentiment</span><b>{avg(analysed.map((c) => c.analytics!.sentiment)) ?? "–"}</b></div>
          <div><span>Avg willingness to buy</span><b>{avg(analysed.map((c) => c.analytics!.willingness)) ?? "–"}</b></div>
          <div><span>Applications submitted</span><b>{submitted.length}</b></div>
          <div><span>Submitted on the call</span><b>{submitted.filter((a) => a.submittedVia === "call").length}</b></div>
          <div><span>Call to application rate</span><b>{calls.length ? `${Math.round((submitted.length / calls.length) * 100)}%` : "–"}</b></div>
        </div>

        <section className="panel">
          <h3>Acquisition funnel</h3>
          <p className="muted small">For the customers matching the filters. Click a stage to open those customers in the CRM.</p>
          <FunnelChart
            reached={FUNNEL.map((_, i) => customers.filter((c) => done.get(c.id)!.has(i)).length)}
            here={FUNNEL.map((_, i) => customers.filter((c) => idx.get(c.id) === i).length)}
            side={Object.fromEntries(SIDE.map((x) => [x.key, customers.filter((c) => sideStatus(c, apps, pays).includes(x.key)).length]))}
            href={(k) => `/crm${qs(f, { step: k })}`}
          />
        </section>

        <section className="panel">
          <h3>Response time (last {recent.length} calls, voice turns only)</h3>
          <p className="muted small">From the customer finishing speaking to Riya&apos;s voice starting, measured in the customer&apos;s browser.</p>
          <table className="crm">
            <thead><tr><th>Stage</th><th>Median</th><th>90th percentile</th><th>Turns measured</th></tr></thead>
            <tbody>
              <tr><td>Speech-to-text (Saaras)</td><td>{ms(pct(col("stt"), 50))}</td><td>{ms(pct(col("stt"), 90))}</td><td>{col("stt").length}</td></tr>
              <tr><td>Model, tools and compliance checks</td><td>{ms(pct(col("llm"), 50))}</td><td>{ms(pct(col("llm"), 90))}</td><td>{col("llm").length}</td></tr>
              <tr><td>First audio (Bulbul, streamed)</td><td>{ms(pct(col("ttsFirst"), 50))}</td><td>{ms(pct(col("ttsFirst"), 90))}</td><td>{col("ttsFirst").length}</td></tr>
              <tr><td><b>End to end</b></td><td><b>{ms(pct(col("total"), 50))}</b></td><td><b>{ms(pct(col("total"), 90))}</b></td><td>{col("total").length}</td></tr>
            </tbody>
          </table>
          <p className="muted small">{metrics.filter((m) => m.merged).length} turns joined a sentence the customer had paused in the middle of.</p>
        </section>

        <div className="detail-grid">
          <section className="panel">
            <h3>Customer scores by call</h3>
            <table className="crm">
              <thead><tr><th>When</th><th>Language</th><th>Sentiment</th><th>Willingness</th><th>Outcome</th><th></th></tr></thead>
              <tbody>
                {analysed.slice(0, 25).map((c) => (
                  <tr key={c.id}>
                    <td className="small">{fmtDate(c.startedAt)}</td>
                    <td>{LANG_LABEL[c.language] ?? c.language}</td>
                    <td><Score value={c.analytics!.sentiment} /></td>
                    <td><Score value={c.analytics!.willingness} /></td>
                    <td className="small">{c.analytics!.outcome || "–"}</td>
                    <td><a href={`/calls/${c.id}`}>Open</a></td>
                  </tr>
                ))}
                {!analysed.length && <tr><td colSpan={6} className="muted">No analysed calls yet.</td></tr>}
              </tbody>
            </table>
          </section>
          <section className="side">
            <div className="panel">
              <h3>Where customers are now</h3>
              <ul className="plain small">{STAGES.map((s) => <li key={s.id}>{s.label}: <b>{reached(s.id)}</b></li>)}</ul>
            </div>
            <div className="panel">
              <h3>Languages</h3>
              <ul className="plain small">{byLang.map(([l, n]) => <li key={l}>{LANG_LABEL[l] ?? l}: <b>{n}</b></li>)}</ul>
            </div>
            <div className="panel">
              <h3>Compliance issues caught before speaking</h3>
              {byRule.length ? <ul className="plain small">{byRule.map(({ r, n }) => <li key={r.id}>{r.title}: <b>{n}</b></li>)}</ul> : <p className="muted small">None so far.</p>}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
