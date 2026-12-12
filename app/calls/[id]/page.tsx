import { Fragment } from "react";
import { notFound } from "next/navigation";
import { db, STAGES } from "@/lib/store";
import { StaffNav, Score, fmtDate, LANG_LABEL } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

export default async function CallPage({ params }: { params: { id: string } }) {
  const k = await db.getCall(params.id);
  if (!k) notFound();
  const c = await db.getCustomer(k.customerId);
  const a = k.analytics;
  const mins = k.endedAt ? Math.max(1, Math.round((Date.parse(k.endedAt) - Date.parse(k.startedAt)) / 60000)) : null;
  return (
    <div className="staff">
      <StaffNav active="calls" />
      <main className="staff-main">
        <a className="back" href="/calls">← All calls</a>
        <h1>Call with <a href={`/crm/${k.customerId}`}>{c?.name ?? "Unknown caller"}</a></h1>
        <p className="muted">{fmtDate(k.startedAt)} · {LANG_LABEL[k.language] ?? k.language}{mins ? ` · about ${mins} min` : " · in progress"}{k.city ? ` · network city: ${k.city}` : ""}</p>
        <div className="detail-grid">
          <section className="panel">
            <h3>Transcript</h3>
            <div className="transcript tall">
              {k.transcript.map((t, i) => (
                <div key={i} className={`bubble ${t.role}`}>
                  <span className="who">{t.role === "user" ? c?.name ?? "Customer" : "Riya (AI)"} · {t.at ? new Date(t.at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) : ""}</span>
                  {t.content}
                </div>
              ))}
            </div>
          </section>
          <section className="side">
            <div className="panel">
              <h3>Call analytics</h3>
              {a ? (
                <>
                  <p>{a.summary}</p>
                  <div className="kv">
                    <span>Customer sentiment</span><b><Score value={a.sentiment} /></b>
                    <span>Willingness to buy</span><b><Score value={a.willingness} /></b>
                    <span>Stage after call</span><b>{STAGES.find((s) => s.id === a.stage)?.label}</b>
                    <span>Outcome</span><b>{a.outcome || "–"}</b>
                    <span>Products discussed</span><b>{a.productsDiscussed.join(", ") || "–"}</b>
                    <span>Objections</span><b>{a.objections.join("; ") || "–"}</b>
                    <span>Next step</span><b>{a.nextStep || "–"}</b>
                    {Object.entries(a.keyFacts).map(([kk, v]) => (<Fragment key={kk}><span>{kk.replace(/_/g, " ")}</span><b>{v}</b></Fragment>))}
                  </div>
                </>
              ) : (
                <p className="muted">Analytics appear when the call ends.</p>
              )}
            </div>
            <div className="panel">
              <h3>Compliance log</h3>
              {k.compliance.length === 0 ? <p className="muted small">No issues. All replies passed the pre-speech checks.</p> : (
                <ul className="cevents">
                  {k.compliance.map((e, i) => (<li key={i} className={e.severity}><b>{e.title}</b>: {e.detail} <i>{e.action}</i></li>))}
                </ul>
              )}
            </div>
            <div className="panel">
              <h3>Tool calls</h3>
              <ul className="plain small mono">{k.toolLog.map((t, i) => <li key={i}>{t}</li>)}{!k.toolLog.length && <li className="muted">None</li>}</ul>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
