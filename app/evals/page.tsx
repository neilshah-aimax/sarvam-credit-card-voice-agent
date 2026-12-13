"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { StaffNav } from "@/components/StaffNav";
import { EVAL_CASES, type CaseResult } from "@/lib/evals";

type Run = { at: string; score: number; results: CaseResult[] };

const LANG: Record<string, string> = { "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi", "gu-IN": "Gujarati" };

export default function Evals() {
  const [results, setResults] = useState<Record<string, CaseResult>>({});
  const [running, setRunning] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Run | null>(null);
  const [history, setHistory] = useState<{ at: string; score: number }[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/evals")
      .then((r) => r.json())
      .then((d) => {
        setLast(d.last);
        setHistory(d.history ?? []);
        if (d.last) setResults(Object.fromEntries((d.last.results as CaseResult[]).map((r) => [r.id, r])));
      })
      .catch(() => {});
  }, []);

  const runOne = async (id: string) => {
    setRunning((s) => new Set(s).add(id));
    try {
      const r = (await (await fetch("/api/evals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caseId: id }) })).json()) as CaseResult;
      setResults((m) => ({ ...m, [id]: r }));
      return r;
    } finally {
      setRunning((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  };

  // Runs every case, three at a time, then saves the run so the next one can be compared with it.
  const runAll = async () => {
    setBusy(true);
    const queue = [...EVAL_CASES.map((c) => c.id)];
    const done: CaseResult[] = [];
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (queue.length) {
          const id = queue.shift()!;
          const r = await runOne(id).catch(() => null);
          if (r) done.push(r);
        }
      }),
    );
    const score = Math.round(done.reduce((a, r) => a + r.score, 0) / Math.max(1, done.length));
    const run = { at: new Date().toISOString(), score, results: done };
    await fetch("/api/evals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ save: run }) }).catch(() => {});
    setHistory((h) => [{ at: run.at, score }, ...h].slice(0, 20));
    setLast(run);
    setBusy(false);
  };

  const scored = EVAL_CASES.filter((c) => results[c.id]);
  const overall = scored.length ? Math.round(scored.reduce((a, c) => a + results[c.id].score, 0) / scored.length) : null;
  const checksTotal = scored.reduce((a, c) => a + results[c.id].checks.length, 0);
  const checksPass = scored.reduce((a, c) => a + results[c.id].checks.filter((x) => x.pass).length, 0);
  const byCat = useMemo(() => {
    const m = new Map<string, { n: number; sum: number; total: number }>();
    for (const c of EVAL_CASES) {
      const e = m.get(c.category) ?? { n: 0, sum: 0, total: 0 };
      e.total++;
      if (results[c.id]) {
        e.n++;
        e.sum += results[c.id].score;
      }
      m.set(c.category, e);
    }
    return [...m.entries()];
  }, [results]);

  return (
    <div className="staff">
      <StaffNav active="evals" />
      <main className="staff-main">
        <h1>Test suite</h1>
        <p className="muted">
          {EVAL_CASES.length} scripted conversations replayed against the live agent (real Sarvam-105B, real tools). Most come from problems seen on real test
          calls; the rest cover the brief&apos;s scenarios and the compliance rules. Each case is scored by its checks: exact checks on what Riya said and did,
          and rubric checks graded by Sarvam-105B. Test customers are kept out of the CRM, funnel and analytics.
        </p>

        <div className="kpis">
          <div className="kpi"><span>Overall score</span><b>{overall ?? "–"}{overall !== null ? "%" : ""}</b><small>{scored.length} of {EVAL_CASES.length} cases run</small></div>
          <div className="kpi"><span>Checks passed</span><b>{checksPass} / {checksTotal}</b></div>
          <div className="kpi"><span>Cases fully passing</span><b>{scored.filter((c) => results[c.id].score === 100).length}</b></div>
          <div className="kpi"><span>Previous runs</span><b className="small">{history.slice(0, 5).map((h) => `${h.score}%`).join(" · ") || "–"}</b><small>{last ? `Last saved ${new Date(last.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}` : "No saved run yet"}</small></div>
        </div>

        <p>
          <button className="btn primary big" disabled={busy} onClick={() => void runAll()}>
            {busy ? `Running… ${scored.filter((c) => !running.has(c.id)).length}/${EVAL_CASES.length}` : "▶ Run all cases"}
          </button>{" "}
          <span className="muted small">About 2 to 3 minutes. Each run costs a few rupees of Sarvam usage.</span>
        </p>

        <section className="panel">
          <h3>By category</h3>
          <table className="crm">
            <thead><tr><th>Category</th><th>Cases</th><th>Average score</th></tr></thead>
            <tbody>
              {byCat.map(([cat, e]) => (
                <tr key={cat}><td>{cat}</td><td>{e.total}</td><td>{e.n ? <b className={e.sum / e.n >= 80 ? "good" : e.sum / e.n >= 50 ? "warn" : "bad"}>{Math.round(e.sum / e.n)}%</b> : <span className="muted">not run</span>}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3>Cases</h3>
          <table className="crm">
            <thead><tr><th>Case</th><th>Category</th><th>Language</th><th>Where it came from</th><th>Score</th><th></th></tr></thead>
            <tbody>
              {EVAL_CASES.map((c) => {
                const r = results[c.id];
                const isOpen = open === c.id;
                return (
                  <Fragment key={c.id}>
                    <tr>
                      <td><b>{c.title}</b></td>
                      <td className="small">{c.category}</td>
                      <td className="small">{LANG[c.language]}</td>
                      <td className="small muted">{c.source}</td>
                      <td>
                        {running.has(c.id) ? <span className="muted">running…</span> : r ? <b className={r.score === 100 ? "good" : r.score >= 50 ? "warn" : "bad"}>{r.error ? "error" : `${r.score}%`}</b> : <span className="muted">–</span>}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button className="btn tiny" disabled={running.has(c.id) || busy} onClick={() => void runOne(c.id)}>Run</button>{" "}
                        {r && <button className="btn tiny" onClick={() => setOpen(isOpen ? null : c.id)}>{isOpen ? "Hide" : "Details"}</button>}
                      </td>
                    </tr>
                    {isOpen && r && (
                      <tr>
                        <td colSpan={6}>
                          <div className="evaldetail">
                            <div>
                              <h4>Checks</h4>
                              {r.error && <p className="bad">{r.error}</p>}
                              <ul className="checks">
                                {r.checks.map((x, i) => (
                                  <li key={i} className={x.pass ? "pass" : "fail"}>{x.pass ? "✓" : "✗"} {x.label}{x.detail ? <span className="muted small"> · {x.detail}</span> : null}</li>
                                ))}
                              </ul>
                              <p className="muted small">Tools: {r.toolLog.map((t) => t.split("(")[0]).join(", ") || "none"} · {(r.ms / 1000).toFixed(1)} s</p>
                            </div>
                            <div>
                              <h4>Conversation</h4>
                              {r.transcript.map((t, i) => (
                                <p key={i} className={`small ${t.role === "riya" ? "" : "muted"}`}><b>{t.role === "riya" ? "Riya" : "Customer"}:</b> {t.text}</p>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
