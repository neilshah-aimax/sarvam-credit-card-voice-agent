import { Fragment } from "react";
import { notFound } from "next/navigation";
import { db, STAGES } from "@/lib/store";
import { StaffNav, Score, fmtDate, LANG_LABEL, maskMobile } from "@/components/StaffNav";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: { id: string } }) {
  const c = await db.getCustomer(params.id);
  if (!c) notFound();
  const calls = (await Promise.all(c.callIds.map((id) => db.getCall(id)))).filter(Boolean);
  const langChanges = calls.flatMap((k) => k!.languageChanges ?? []);
  const [msgs, apps, pays] = await Promise.all([db.listMessages(), db.listApplications(), db.listPayments()]);
  const mine = { msgs: msgs.filter((m) => m.customerId === c.id), apps: apps.filter((a) => a.customerId === c.id), pays: pays.filter((p) => p.customerId === c.id) };

  return (
    <div className="staff">
      <StaffNav active="crm" />
      <main className="staff-main">
        <a className="back" href="/crm">← All customers</a>
        <h1>{c.name ?? "Unknown caller"} <span className={`stage st-${c.stage}`}>{STAGES.find((s) => s.id === c.stage)?.label}</span></h1>
        <div className="detail-grid">
          <section className="panel">
            <h3>Account summary</h3>
            <p>{c.accountSummary ?? "No completed calls yet."}</p>
            <div className="kv">
              <span>Mobile</span><b>{maskMobile(c.mobile) || "–"}</b>
              <span>Email</span><b>{c.email ?? "–"}</b>
              <span>City</span><b>{c.city ?? "–"}</b>
              <span>Preferred language</span><b>{LANG_LABEL[c.language] ?? c.language}{langChanges.length ? <span className="muted small"> · changed on request: {langChanges.map((x) => `${LANG_LABEL[x.from] ?? x.from} → ${LANG_LABEL[x.to] ?? x.to} (${fmtDate(x.at)})`).join("; ")}</span> : <span className="muted small"> · as chosen at the start of the call</span>}</b>
              <span>IP (last)</span><b>{c.ip ?? "–"}</b>
              <span>Avg sentiment</span><b><Score value={c.avgSentiment} /></b>
              <span>Avg willingness</span><b><Score value={c.avgWillingness} /></b>
              {Object.entries(c.profile).map(([k, v]) => (
                <Fragment key={k}><span>{k.replace(/_/g, " ")}</span><b>{/^\d{4}-\d{2}-\d{2}T/.test(String(v)) ? `Given ${fmtDate(String(v))}` : v}</b></Fragment>
              ))}
            </div>
          </section>
          {(c.flags?.length || c.nameHistory?.length) ? (
            <section className="panel">
              <h3>Identity notes</h3>
              <ul className="plain small">
                {(c.flags ?? []).map((f) => <li key={f}>⚠ {f}</li>)}
                {(c.nameHistory ?? []).map((n, i) => <li key={i}>Name given on call {n.callId}: <b>{n.name}</b> ({fmtDate(n.at)}). {n.note}.</li>)}
              </ul>
              <p className="muted small">Stored details are never shared on a call until the caller is verified. Name changes need KYC documents.</p>
            </section>
          ) : null}
          <section className="panel">
            <h3>Follow-ups</h3>
            <ul className="plain">
              {mine.apps.map((a) => (<li key={a.id}>Application <a href={`/apply/${a.id}`}>{a.id}</a> · {a.card} · <b>{a.status === "draft" ? "being filled on call" : a.status}</b>{a.submittedVia ? ` (on ${a.submittedVia === "call" ? "the call" : "the form"})` : ""}{a.status === "submitted" ? (a.kycVerified ? " · ID verified" : " · ID check pending") : ""}
                <ol className="journey small">{(a.journey ?? []).map((j, i) => <li key={i}>{j.step.replace(/_/g, " ")} · {fmtDate(j.at)}{j.detail ? ` · ${j.detail}` : ""}</li>)}</ol></li>))}
              {mine.pays.map((p) => (<li key={p.id}>Payment <a href={`/pay/${p.id}`}>{p.id}</a> · ₹{p.amount.toLocaleString("en-IN")} · <b>{p.status}</b>
                <ol className="journey small">{(p.journey ?? []).map((j, i) => <li key={i}>{j.step.replace(/_/g, " ")} · {fmtDate(j.at)}{j.detail ? ` · ${j.detail}` : ""}</li>)}</ol></li>))}
              {mine.msgs.map((m) => (<li key={m.id}>{m.channel === "chat" ? "Chat" : m.channel.toUpperCase()} · {m.kind} · {fmtDate(m.createdAt)}{m.trackedLink ? (m.clicks ? ` · opened ${m.clicks}×` : " · not opened yet") : ""}</li>))}
              {!mine.apps.length && !mine.pays.length && !mine.msgs.length && <li className="muted">None yet</li>}
            </ul>
          </section>
        </div>
        <section className="panel">
          <h3>Calls ({calls.length})</h3>
          <table className="crm">
            <thead><tr><th>When</th><th>Language</th><th>Sentiment</th><th>Willingness</th><th>Summary</th><th>Outcome</th><th>Compliance</th><th></th></tr></thead>
            <tbody>
              {calls.map((k) => (
                <tr key={k!.id}>
                  <td className="small">{fmtDate(k!.startedAt)}</td>
                  <td>{LANG_LABEL[k!.language] ?? k!.language}</td>
                  <td><Score value={k!.analytics?.sentiment} /></td>
                  <td><Score value={k!.analytics?.willingness} /></td>
                  <td className="clip">{k!.analytics?.summary ?? <span className="muted">Not analysed yet</span>}</td>
                  <td>{k!.analytics?.outcome ?? "–"}</td>
                  <td>{k!.compliance.filter((e) => e.severity !== "info").length ? `${k!.compliance.filter((e) => e.severity !== "info").length} prevented` : "Clean"}</td>
                  <td><a href={`/calls/${k!.id}`}>Transcript →</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
