"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { StaffNav } from "@/components/StaffNav";
import { CATEGORIES, EVAL_CASES, SUITE_VERSION, type CaseResult } from "@/lib/evals";
import { ROUND_LOG } from "@/lib/evalChangelog";

type RoundSummary = { round: number; suite: number; at: string; score: number; byCase: Record<string, number>; note?: string };

const LANG: Record<string, string> = { "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi", "gu-IN": "Gujarati" };
const cls = (n: number) => (n === 100 ? "good" : n >= 50 ? "warn" : "bad");
const fmt = (s: string) => new Date(s).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default function Evals() {
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [shown, setShown] = useState<number | null>(null);
  const [results, setResults] = useState<Record<string, CaseResult>>({});
  const [running, setRunning] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const load = async (round?: number) => {
    const d = await (await fetch(`/api/evals${round ? `?round=${round}` : ""}`)).json();
    setRounds(d.rounds ?? []);
    setShown(d.round || null);
    setResults(Object.fromEntries(((d.results ?? []) as CaseResult[]).map((r) => [r.id, r])));
  };
  useEffect(() => {
    void load().catch(() => {});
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

  // Runs every case, three at a time, and saves the run as the next round.
  const runRound = async () => {
    setBusy(true);
    setDone(0);
    setShown(null);
    setResults({});
    const queue = EVAL_CASES.map((c) => c.id);
    const out: CaseResult[] = [];
    await Promise.all(
      [0, 1].map(async () => {
        while (queue.length) {
          const id = queue.shift()!;
          // If the browser's own request fails (network blip, laptop asleep), try that case once more.
          const r = (await runOne(id).catch(() => null)) ?? (await runOne(id).catch(() => null));
          if (r) out.push(r);
          setDone((n) => n + 1);
        }
      }),
    );
    const score = Math.round(out.reduce((a, r) => a + r.score, 0) / Math.max(1, out.length));
    await fetch("/api/evals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ save: { at: new Date().toISOString(), score, results: out } }) }).catch(() => {});
    await load();
    setBusy(false);
  };

  const byCat = useMemo(
    () =>
      CATEGORIES.map((cat) => {
        const ids = EVAL_CASES.filter((c) => c.category === cat).map((c) => c.id);
        const perRound = rounds.map((r) => {
          const xs = ids.filter((id) => r.byCase[id] !== undefined).map((id) => r.byCase[id]);
          return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
        });
        return { cat, n: ids.length, perRound };
      }),
    [rounds],
  );

  const latest = rounds[rounds.length - 1];
  const liveScored = EVAL_CASES.filter((c) => results[c.id]);
  const liveScore = liveScored.length ? Math.round(liveScored.reduce((a, c) => a + results[c.id].score, 0) / liveScored.length) : null;

  return (
    <div className="staff">
      <StaffNav active="evals" />
      <main className="staff-main">
        <h1>Test suite</h1>
        <p className="muted">
          {EVAL_CASES.length} scripted conversations in {CATEGORIES.length} categories, replayed against the live agent (real Sarvam-105B, real tools). Each is scored by exact
          checks on what Riya said and did, and by rubric checks graded by Sarvam-105B. Cases run two at a time; a case whose Sarvam API call fails is run once more and marked. Every full run is saved as a round, so each fix can be traced to the scores it changed.
          Test customers are kept out of the CRM, funnel and analytics.
        </p>

        <div className="kpis">
          <div><span>Latest round</span><b>{latest ? `Round ${latest.round}: ${latest.score}%` : "–"}</b><small>{latest ? `Suite v${latest.suite}, ${Object.keys(latest.byCase).length} cases, ${fmt(latest.at)}` : "No rounds yet"}</small></div>
          <div><span>All rounds</span><b className="small">{rounds.map((r) => `R${r.round} ${r.score}%`).join(" · ") || "–"}</b></div>
          <div><span>Cases at 100% (latest)</span><b>{latest ? `${Object.values(latest.byCase).filter((x) => x === 100).length} / ${Object.keys(latest.byCase).length}` : "–"}</b></div>
          {busy && <div><span>Running round {(latest?.round ?? 0) + 1}</span><b>{done} / {EVAL_CASES.length}</b><small>{liveScore !== null ? `${liveScore}% so far` : ""}</small></div>}
        </div>

        <p>
          <button className="btn primary big" disabled={busy} onClick={() => void runRound()}>
            {busy ? `Running… ${done}/${EVAL_CASES.length}` : `▶ Run round ${(latest?.round ?? 0) + 1} (all ${EVAL_CASES.length} cases)`}
          </button>{" "}
          <span className="muted small">About 4 to 6 minutes; roughly ₹25–35 of Sarvam usage.</span>
        </p>

        <section className="panel">
          <h3>Score by category and round</h3>
          <table className="crm">
            <thead><tr><th>Category</th><th>Cases (suite v{SUITE_VERSION})</th>{rounds.map((r) => <th key={r.round}>Round {r.round}</th>)}</tr></thead>
            <tbody>
              {byCat.map((c) => (
                <tr key={c.cat}><td>{c.cat}</td><td>{c.n}</td>{c.perRound.map((x, i) => <td key={i}>{x === null ? <span className="muted">not in suite</span> : <b className={cls(x)}>{x}%</b>}</td>)}</tr>
              ))}
              <tr><td><b>Overall</b></td><td>{EVAL_CASES.length}</td>{rounds.map((r) => <td key={r.round}><b className={cls(r.score)}>{r.score}%</b></td>)}</tr>
            </tbody>
          </table>
        </section>

        <section className="panel">
          <h3>What changed between rounds</h3>
          {ROUND_LOG.map((r) => (
            <div key={r.round} className="roundlog">
              <h4>Round {r.round} · suite v{r.suite} · {r.date}{rounds.find((x) => x.round === r.round) ? ` · ${rounds.find((x) => x.round === r.round)!.score}%` : ""}</h4>
              <p className="small">{r.summary}</p>
              {r.changes.length > 0 && (
                <table className="crm small">
                  <thead><tr><th>Area</th><th>Change</th><th>Why</th><th>Cases</th></tr></thead>
                  <tbody>{r.changes.map((c, i) => <tr key={i}><td>{c.area}</td><td>{c.change}</td><td className="muted">{c.why}</td><td className="muted">{c.cases.join(", ") || "all"}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          ))}
        </section>

        <section className="panel">
          <h3>Cases {shown ? <span className="muted small">· details from round {shown}</span> : busy ? <span className="muted small">· live run</span> : null}</h3>
          <p className="small">
            Show details from:{" "}
            {rounds.map((r) => (
              <button key={r.round} className={`btn tiny ${shown === r.round ? "primary" : ""}`} disabled={busy} onClick={() => void load(r.round)}>Round {r.round}</button>
            ))}
          </p>
          <table className="crm">
            <thead><tr><th>Case</th><th>Language</th><th>Where it came from</th>{rounds.map((r) => <th key={r.round}>R{r.round}</th>)}<th></th></tr></thead>
            <tbody>
              {CATEGORIES.map((cat) => (
                <Fragment key={cat}>
                  <tr className="catrow"><td colSpan={4 + rounds.length}><b>{cat}</b></td></tr>
                  {EVAL_CASES.filter((c) => c.category === cat).map((c) => {
                    const r = results[c.id];
                    const isOpen = open === c.id;
                    return (
                      <Fragment key={c.id}>
                        <tr>
                          <td><b>{c.title}</b></td>
                          <td className="small">{LANG[c.language]}</td>
                          <td className="small muted">{c.source}</td>
                          {rounds.map((x) => <td key={x.round}>{x.byCase[c.id] === undefined ? <span className="muted">–</span> : <b className={cls(x.byCase[c.id])}>{x.byCase[c.id]}%</b>}</td>)}
                          <td style={{ whiteSpace: "nowrap" }}>
                            {running.has(c.id) ? <span className="muted small">running…</span> : <button className="btn tiny" disabled={busy} onClick={() => void runOne(c.id)}>Run</button>}{" "}
                            {r && <button className="btn tiny" onClick={() => setOpen(isOpen ? null : c.id)}>{isOpen ? "Hide" : `Details ${r.score}%`}</button>}
                          </td>
                        </tr>
                        {isOpen && r && (
                          <tr>
                            <td colSpan={4 + rounds.length}>
                              <div className="evaldetail">
                                <div>
                                  <h4>Checks</h4>
                                  {r.error && <p className="bad">{r.error}</p>}
                                  {r.retriedAfterApiError && <p className="muted small">Run twice: the first attempt hit a Sarvam API error ({r.retriedAfterApiError}), which says nothing about the agent. Scored on the second run.</p>}
                                  <ul className="checks">
                                    {r.checks.map((x, i) => <li key={i} className={x.pass ? "pass" : "fail"}>{x.pass ? "✓" : "✗"} {x.label}{x.detail ? <span className="muted small"> · {x.detail}</span> : null}</li>)}
                                  </ul>
                                  <p className="muted small">Tools: {r.toolLog.map((t) => t.split("(")[0]).join(", ") || "none"} · {(r.ms / 1000).toFixed(1)} s</p>
                                </div>
                                <div>
                                  <h4>Conversation</h4>
                                  {r.transcript.map((t, i) => <p key={i} className={`small ${t.role === "riya" ? "" : "muted"}`}><b>{t.role === "riya" ? "Riya" : "Customer"}:</b> {t.text}</p>)}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
