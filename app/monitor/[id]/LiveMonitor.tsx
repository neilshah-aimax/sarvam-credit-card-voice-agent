"use client";

import { useEffect, useRef, useState } from "react";
import { RULES, type RuleStatus } from "@/lib/compliance";
import type { Application, CallAnalytics, ComplianceEvent, TurnMetrics } from "@/lib/store";

type Data = {
  call: { id: string; startedAt: string; endedAt?: string; language: string; city?: string; transcript: { role: string; content: string; at?: string }[]; compliance: ComplianceEvent[]; toolLog: string[]; analytics?: CallAnalytics; callbackId?: string; identity?: { matchedBy: string; status: string; recordName?: string }; review?: { status: string; reasons: string[] } };
  customer: { id: string; name?: string; stage: string; mobile?: string } | null;
  state: Record<string, RuleStatus>;
  metrics: TurnMetrics[];
  application: Application | null;
};

const ICON: Record<RuleStatus, string> = { pass: "✓", pending: "…", na: "–", alert: "!", fixed: "↺" };
const t = (s?: string) => (s ? new Date(s).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) : "");
const ms = (v?: number) => (v === undefined ? "–" : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);
const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

export function LiveMonitor({ id }: { id: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const r = await fetch(`/api/monitor/${id}`, { cache: "no-store" });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Not found");
        if (!stop) setD(j);
      } catch (e) {
        if (!stop) setErr((e as Error).message);
      }
    };
    void load();
    const timer = setInterval(load, 2000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [id]);
  // Braces matter: newer Chrome returns a Promise from scrollIntoView, and React would treat a returned
  // value as the effect's cleanup and crash ("n is not a function") when the next message arrives.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [d?.call.transcript.length]);

  if (err && !d) return <main className="staff-main"><p className="error">{err}</p></main>;
  if (!d) return <main className="staff-main"><p className="muted">Loading…</p></main>;
  const { call, customer, state, metrics, application } = d;
  const live = !call.endedAt;
  const voice = metrics.filter((m) => !m.typed && (m.outcome ?? "played") === "played");
  const prevented = call.compliance.filter((e) => e.severity !== "info").length;

  return (
    <main className="staff-main">
      <a className="back" href="/monitor">← All calls</a>
      <h1>
        {customer?.name ?? "Unknown caller"} {live ? <span className="badge warn">● Live</span> : <span className="badge good">Ended</span>}
      </h1>
      <p className="muted">
        {call.id} · started {t(call.startedAt)} · {({ "en-IN": "English", "hi-IN": "Hindi", "mr-IN": "Marathi", "gu-IN": "Gujarati" } as Record<string, string>)[call.language] ?? call.language}
        {call.city ? ` · network city ${call.city}` : ""}
        {customer?.mobile ? ` · ${customer.mobile}` : ""} · stage {(customer?.stage ?? "").replace(/_/g, " ")}
        {call.callbackId ? ` · booked callback ${call.callbackId}` : ""} · updates every 2 seconds
      </p>
      <p>
        <span className={`badge ${call.identity?.status === "verified" ? "good" : call.identity?.status === "unverified" || call.identity?.status === "not_verified" ? "warn" : ""}`}>
          Identity: {({ new: "new customer", unverified: "record found, not yet verified", verified: "verified", different_person: "different person on a shared device", not_verified: "could not be verified" } as Record<string, string>)[call.identity?.status ?? "new"]}
        </span>{" "}
        {call.identity?.matchedBy && call.identity.matchedBy !== "none" && <span className="muted small">matched by {call.identity.matchedBy}{call.identity.recordName ? ` to "${call.identity.recordName}"` : ""}</span>}
      </p>

      <div className="detail-grid">
        <section className="panel">
          <h3>Conversation</h3>
          <div className="transcript tall">
            {call.transcript.map((x, i) => (
              <div key={i} className={`bubble ${x.role}`}>
                <span className="who">{x.role === "user" ? "Customer" : "Riya (AI)"} · {t(x.at)}</span>
                {x.content}
              </div>
            ))}
            <div ref={endRef} />
          </div>
        </section>

        <section className="side">
          <div className="panel comp">
            <div className="comp-head" style={{ cursor: "default" }}>
              <span>
                <b>Compliance monitor</b>{" "}
                <span className={`badge ${Object.values(state).includes("alert") ? "bad" : Object.values(state).includes("fixed") ? "warn" : "good"}`}>{Object.values(state).includes("alert") ? "Alert" : Object.values(state).includes("fixed") ? "Fixed after the call" : "All clear"}</span>
                {call.review?.status === "open" && <span className="badge bad">QA review open</span>}
                {prevented > 0 && <span className="badge warn">{prevented} prevented</span>}
              </span>
            </div>
            <p className="muted small">Every reply is checked before it is spoken. Hover a rule for its source.</p>
            <ul className="rules">
              {RULES.map((r) => {
                const st = state[r.id] ?? "pending";
                return (
                  <li key={r.id} className={`rule ${st}`} title={`${r.what}\nSource: ${r.source}`}>
                    <span className="ri">{ICON[st]}</span>
                    <span>{r.title}<small>{r.source}</small></span>
                  </li>
                );
              })}
            </ul>
            {call.compliance.length > 0 && (
              <>
                <h4>Events</h4>
                <ul className="cevents">
                  {call.compliance.map((e, i) => (
                    <li key={i} className={e.severity}>
                      <b>{e.severity === "prevented" ? "Prevented" : e.severity === "breach" ? "Missed" : e.severity === "remediated" ? `Fixed (${e.title})` : "Note"}:</b> {e.detail} <i>{e.action}</i>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="panel">
            <h3>Response time per turn</h3>
            <p className="muted small">From the customer finishing speaking to Riya&apos;s voice starting, measured in the customer&apos;s browser.</p>
            <div className="metrics">
              <div><span>Median, end to end</span><b>{ms(median(voice.map((m) => m.total ?? 0).filter(Boolean)))}</b></div>
              <div><span>Median speech-to-text</span><b>{ms(median(voice.map((m) => m.stt ?? 0).filter(Boolean)))}</b></div>
              <div><span>Median model + tools + checks</span><b>{ms(median(metrics.map((m) => m.llm ?? 0).filter(Boolean)))}</b></div>
              <div><span>Median first audio</span><b>{ms(median(metrics.map((m) => m.ttsFirst ?? 0).filter(Boolean)))}</b></div>
            </div>
            {metrics.length > 0 && (
              <table className="crm small" style={{ marginTop: 8 }}>
                <thead><tr><th>Turn</th><th>Speech</th><th>STT</th><th>Model</th><th>Voice</th><th>Total</th><th></th></tr></thead>
                <tbody>
                  {metrics.slice(-12).map((m, i) => (
                    <tr key={i}>
                      <td>{t(m.at)}</td><td className="muted">{m.audio ? ms(m.audio) : "–"}</td><td>{ms(m.stt)}{m.sttServer && m.stt && m.stt - m.sttServer > 1500 ? <span className="muted small"> (Sarvam {ms(m.sttServer)})</span> : null}</td><td>{ms(m.llm)}</td><td>{ms(m.ttsFirst)}</td><td><b>{ms(m.total)}</b></td>
                      <td className="muted">{[m.lang, m.outcome === "greeting" ? "greeting" : "", m.merged ? "joined a split sentence" : "", m.typed ? "typed" : ""].filter(Boolean).join(" · ")}{m.outcome === "voice_failed" ? <b className="bad"> · voice failed, shown as text</b> : m.outcome === "interrupted" ? <b className="warn"> · not spoken: interrupted</b> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {application && (
            <div className="panel">
              <h3>Application {application.id} · {application.status}</h3>
              <div className="kv small">
                {Object.entries(application.fields).filter(([, v]) => v).map(([k, v]) => (
                  <span key={k} style={{ display: "contents" }}><span>{k.replace(/_/g, " ")}</span><b>{k === "mobile" ? v.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : v}</b></span>
                ))}
                <span>identity check</span><b>{application.kycVerified ? "Verified" : "Pending"}</b>
              </div>
            </div>
          )}

          <div className="panel">
            <h3>What Riya used</h3>
            <ul className="plain small mono">{call.toolLog.map((l, i) => <li key={i}>{l}</li>)}{!call.toolLog.length && <li className="muted">Nothing yet</li>}</ul>
          </div>

          {call.analytics && (
            <div className="panel">
              <h3>After-call analysis</h3>
              <p>{call.analytics.summary}</p>
              <div className="kv small">
                <span>Sentiment</span><b>{call.analytics.sentiment}/100</b>
                <span>Willingness to buy</span><b>{call.analytics.willingness}/100</b>
                <span>Outcome</span><b>{call.analytics.outcome || "–"}</b>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
