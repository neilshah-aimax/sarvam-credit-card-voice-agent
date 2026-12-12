"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CARDS } from "@/lib/knowledge";
import { LANGUAGES, type LangCode } from "@/lib/prompt";
import { RULES, type RuleStatus } from "@/lib/compliance";
import { CONTACT } from "@/lib/greetings";
import { languageOfText } from "@/lib/lang";
import { splitForSpeech } from "@/lib/text";
import type { ToolEvent } from "@/lib/tools";
import type { Application, CallAnalytics, ComplianceEvent } from "@/lib/store";

// The live application form shown while Riya fills it in on the call.
const APP_FIELDS: { key: string; label: string; required: boolean }[] = [
  { key: "name", label: "Full name (as on PAN)", required: true },
  { key: "mobile", label: "Mobile", required: true },
  { key: "email", label: "Email", required: false },
  { key: "address_line", label: "Address", required: true },
  { key: "city", label: "City", required: true },
  { key: "pincode", label: "PIN code", required: true },
  { key: "employment", label: "Employment", required: true },
  { key: "employer", label: "Employer / business", required: false },
  { key: "income_range", label: "Monthly income", required: true },
];
const maskMobile = (m: string) => m.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2");

type Turn = { role: "user" | "assistant"; content: string };
type Status = "idle" | "loading" | "listening" | "thinking" | "speaking" | "ended" | "error";
type Metrics = { stt?: number; llm?: number; ttsFirst?: number; total?: number; model?: string };
type VadInstance = { start: () => void; pause: () => void; destroy: () => void };
type VadModule = { MicVAD: { new: (o: Record<string, unknown>) => Promise<VadInstance> }; utils: { encodeWAV: (s: Float32Array) => ArrayBuffer } };

declare global {
  interface Window {
    vad?: VadModule;
  }
}

const SUPPORTED = new Set(["en-IN", "hi-IN", "mr-IN", "gu-IN", "bn-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "pa-IN", "od-IN"]);

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}
async function ensureVad(): Promise<VadModule> {
  if (window.vad) return window.vad;
  await loadScript("/vad/ort.wasm.min.js");
  await loadScript("/vad/vad.bundle.min.js");
  if (!window.vad) throw new Error("Voice detection failed to load");
  return window.vad;
}
function visitorId() {
  try {
    let v = localStorage.getItem("aakash_visitor");
    if (!v) {
      v = "V-" + Math.random().toString(36).slice(2, 10).toUpperCase();
      localStorage.setItem("aakash_visitor", v);
    }
    return v;
  } catch {
    return "";
  }
}

const STATUS_TEXT: Record<Status, string> = {
  idle: "Choose a language, then tap to start",
  loading: "Connecting…",
  listening: "Listening… speak any time",
  thinking: "Thinking…",
  speaking: "Speaking… interrupt any time",
  ended: "Call ended",
  error: "Something went wrong",
};

const ICON: Record<RuleStatus, string> = { pass: "✓", pending: "…", na: "–", alert: "!" };

const SUGGESTIONS = [
  "My name is Asha. Yes, I'm calling from Mumbai.",
  "I shop online a lot and order food every week.",
  "Main salaried hoon, income 50,000 per month hai.",
  "मला travel साठी lounge असलेलं card हवं आहे.",
  "મારે fuel માટે card જોઈએ છે.",
  "The annual fee sounds expensive.",
  "My PAN is ABCDE1234F, do you need it?",
  "Yes, I'd like to apply. Please send me the link.",
  "Please send me the payment link for the joining fee.",
  "I'm not interested.",
];

export default function Talk() {
  const [status, setStatus] = useState<Status>("idle");
  const [lang, setLang] = useState<LangCode>("en-IN");
  const [interestCard, setInterestCard] = useState<string | undefined>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [activity, setActivity] = useState<ToolEvent[]>([]);
  const [compState, setCompState] = useState<Record<string, RuleStatus>>({});
  const [compEvents, setCompEvents] = useState<ComplianceEvent[]>([]);
  const [compOpen, setCompOpen] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [textMode, setTextMode] = useState(false);
  const [summary, setSummary] = useState<CallAnalytics | null>(null);
  const [summarising, setSummarising] = useState(false);
  const [metrics, setMetrics] = useState<Metrics>({});
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(false);
  const [who, setWho] = useState<{ name?: string; city?: string }>({});
  const [liveApp, setLiveApp] = useState<Application | null>(null);
  const [justFilled, setJustFilled] = useState<string[]>([]);

  const vadRef = useRef<VadInstance | null>(null);
  const vadModRef = useRef<VadModule | null>(null);
  const audiosRef = useRef<HTMLAudioElement[]>([]);
  const turnIdRef = useRef(0);
  const callIdRef = useRef<string | null>(null);
  const statusRef = useRef<Status>("idle");
  const mutedRef = useRef(false);
  const prefLangRef = useRef<LangCode>("en-IN");
  const curLangRef = useRef<string>("en-IN");
  const speechEndAtRef = useRef(0);
  const endingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const setS = (s: Status) => {
    statusRef.current = s;
    setStatus(s);
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const l = q.get("lang") as LangCode | null;
    if (l && LANGUAGES.some((x) => x.code === l)) {
      setLang(l);
      prefLangRef.current = l;
      curLangRef.current = l;
    }
    const c = q.get("card");
    if (c && CARDS.some((x) => x.id === c)) setInterestCard(c);
    try {
      if (localStorage.getItem("aakash_comp_open") === "0") setCompOpen(false);
    } catch {}
    void fetch("/api/chat").catch(() => {});
    void fetch("/api/stt").catch(() => {});
    void fetch("/api/tts?warm=1").catch(() => {});
    const onHide = () => {
      if (callIdRef.current && !endingRef.current) navigator.sendBeacon("/api/call/end", JSON.stringify({ callId: callIdRef.current }));
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  const toggleComp = () => {
    setCompOpen((o) => {
      try {
        localStorage.setItem("aakash_comp_open", o ? "0" : "1");
      } catch {}
      return !o;
    });
  };

  const chooseLang = (l: LangCode) => {
    setLang(l);
    prefLangRef.current = l;
    curLangRef.current = l;
  };

  const addTurn = (t: Turn) => setTurns((ts) => [...ts, t]);

  const stopAudio = () => {
    for (const a of audiosRef.current) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    audiosRef.current = [];
  };

  const playAudio = (a: HTMLAudioElement, myTurn: number, onStart: () => void) =>
    new Promise<void>((resolve) => {
      if (myTurn !== turnIdRef.current) return resolve();
      const done = () => resolve();
      a.addEventListener("playing", onStart, { once: true });
      a.addEventListener("ended", done, { once: true });
      a.addEventListener("error", done, { once: true });
      a.addEventListener("pause", done, { once: true });
      a.play().catch(done);
    });

  const speak = useCallback(async (reply: string, myTurn: number, t0?: number) => {
    const chunks = splitForSpeech(reply);
    const hint = curLangRef.current;
    const requestedAt = Date.now();
    const audios = chunks.map((chunk) => {
      const a = new Audio();
      a.preload = "auto";
      a.src = `/api/tts?lang=${encodeURIComponent(hint)}&text=${encodeURIComponent(chunk)}`;
      return a;
    });
    audiosRef.current = audios;
    let first = true;
    for (const a of audios) {
      if (myTurn !== turnIdRef.current) return;
      await playAudio(a, myTurn, () => {
        setS("speaking");
        if (first) {
          first = false;
          const now = Date.now();
          setMetrics((m) => ({ ...m, ttsFirst: now - requestedAt, total: t0 ? now - t0 : m.total }));
        }
      });
    }
    if (myTurn === turnIdRef.current && statusRef.current !== "ended") setS(vadRef.current ? "listening" : "idle");
  }, []);

  const verifyKyc = useCallback(async (id: string) => {
    const r = await fetch(`/api/apply/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "kyc" }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.application) setLiveApp(d.application);
  }, []);

  const endCall = useCallback(async () => {
    if (endingRef.current || !callIdRef.current) return;
    endingRef.current = true;
    setTextMode(false);
    turnIdRef.current++;
    stopAudio();
    vadRef.current?.pause();
    vadRef.current?.destroy();
    vadRef.current = null;
    setS("ended");
    setSummarising(true);
    try {
      const r = await fetch("/api/call/end", { method: "POST", body: JSON.stringify({ callId: callIdRef.current }) });
      const d = await r.json();
      if (d.analytics) setSummary(d.analytics);
    } catch {}
    setSummarising(false);
  }, []);

  const respond = useCallback(
    async (message: string, myTurn: number, t0: number) => {
      setS("thinking");
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId: callIdRef.current, message, currentLanguage: curLangRef.current }),
      });
      const data = await r.json().catch(() => ({ error: "Bad response" }));
      if (myTurn !== turnIdRef.current) return;
      if (!r.ok) {
        setError(data.error ?? "The assistant is unavailable.");
        setS(vadRef.current ? "listening" : "idle");
        return;
      }
      // Show the customer's words as stored (restricted data masked).
      setTurns((ts) => {
        const copy = [...ts];
        for (let i = copy.length - 1; i >= 0; i--)
          if (copy[i].role === "user") {
            copy[i] = { role: "user", content: data.userText ?? copy[i].content };
            break;
          }
        return [...copy, { role: "assistant", content: data.reply }];
      });
      setMetrics((m) => ({ ...m, llm: data.ms, model: data.model }));
      if (data.events?.length) setActivity((a) => [...a, ...data.events]);
      if (data.compliance) {
        setCompState(data.compliance.state);
        setCompEvents(data.compliance.events);
      }
      if (data.newCompliance?.length) {
        const titles = Array.from(new Set(data.newCompliance.map((e: ComplianceEvent) => e.title)));
        setFlash(`${titles.join("; ")}. Caught and handled; details in the compliance monitor.`);
        setTimeout(() => setFlash(null), 9000);
      }
      if (data.customer) setWho({ name: data.customer.name, city: data.customer.city });
      if (data.application && data.application.status !== "sent") {
        setLiveApp((prev) => {
          const changed = APP_FIELDS.map((f) => f.key).filter((k) => (data.application.fields[k] ?? "") !== (prev?.fields[k] ?? "") && data.application.fields[k]);
          if (changed.length) {
            setJustFilled(changed);
            setTimeout(() => setJustFilled([]), 4000);
          }
          return data.application;
        });
      }
      await speak(data.reply, myTurn, t0);
      if (data.ended && myTurn === turnIdRef.current) await endCall();
    },
    [speak, endCall],
  );

  const startCall = useCallback(
    async (withMic: boolean) => {
      setError(null);
      setSummary(null);
      setLiveApp(null);
      setTextMode(!withMic);
      endingRef.current = false;
      setS("loading");
      try {
        if (withMic) {
          const vadMod = await ensureVad();
          vadModRef.current = vadMod;
          const micVad = await vadMod.MicVAD.new({
            model: "v5",
            baseAssetPath: "/vad/",
            onnxWASMBasePath: "/vad/",
            positiveSpeechThreshold: 0.6,
            negativeSpeechThreshold: 0.4,
            minSpeechMs: 250,
            redemptionMs: 550,
            preSpeechPadMs: 300,
            getStream: () =>
              navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),
            onSpeechRealStart: () => {
              if (mutedRef.current) return;
              if (statusRef.current === "speaking") {
                turnIdRef.current++;
                stopAudio();
                setS("listening");
              }
            },
            onSpeechEnd: (audio: Float32Array) => {
              speechEndAtRef.current = Date.now();
              void handleUtteranceRef.current?.(audio);
            },
          });
          vadRef.current = micVad;
        }
        const r = await fetch("/api/call/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId: visitorId(), language: prefLangRef.current, hour: new Date().getHours(), interestCard }),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not start the call");
        callIdRef.current = d.callId;
        if (d.returningName) setWho({ name: d.returningName });
        setTurns([{ role: "assistant", content: d.greeting }]);
        setActivity([]);
        setCompEvents([]);
        setCompState({ ai_disclosure: "pass", recording_notice: "pass", calling_hours: "na" });
        curLangRef.current = prefLangRef.current;
        vadRef.current?.start();
        const myTurn = ++turnIdRef.current;
        await speak(d.greeting, myTurn);
        return true;
      } catch (e) {
        setError((e as Error).name === "NotAllowedError" ? "Microphone permission was blocked. Allow it in your browser and try again, or type below." : (e as Error).message);
        setS("error");
        return false;
      }
    },
    [interestCard, speak],
  );

  const handleUtterance = useCallback(
    async (audio: Float32Array) => {
      const vadMod = vadModRef.current;
      if (!vadMod || mutedRef.current || statusRef.current === "ended") return;
      if (audio.length < 16000 * 0.35) return;
      const t0 = speechEndAtRef.current || Date.now();
      const myTurn = ++turnIdRef.current;
      setS("thinking");
      try {
        const form = new FormData();
        form.append("audio", new Blob([vadMod.utils.encodeWAV(audio)], { type: "audio/wav" }), "utterance.wav");
        const r = await fetch("/api/stt", { method: "POST", body: form });
        const data = await r.json();
        if (myTurn !== turnIdRef.current) return;
        if (!r.ok) throw new Error(data.error ?? "Speech-to-text failed");
        setMetrics((m) => ({ ...m, stt: data.ms }));
        const transcript = (data.transcript ?? "").trim();
        if (!transcript) {
          setS("listening");
          return;
        }
        const detected = data.language && SUPPORTED.has(data.language) ? data.language : undefined;
        curLangRef.current = detected ?? languageOfText(transcript, prefLangRef.current);
        stopAudio();
        setError(null);
        addTurn({ role: "user", content: transcript });
        await respond(transcript, myTurn, t0);
      } catch (e) {
        if (myTurn !== turnIdRef.current) return;
        setError((e as Error).message);
        setS("listening");
      }
    },
    [respond],
  );
  const handleUtteranceRef = useRef(handleUtterance);
  handleUtteranceRef.current = handleUtterance;

  const sendText = async (content: string) => {
    if (statusRef.current === "ended" || !callIdRef.current) {
      const ok = await startCall(false);
      if (!ok) return;
    }
    const myTurn = ++turnIdRef.current;
    stopAudio();
    setError(null);
    curLangRef.current = languageOfText(content, prefLangRef.current);
    addTurn({ role: "user", content });
    await respond(content, myTurn, Date.now());
  };

  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
  };

  const live = !["idle", "error", "ended"].includes(status);
  const cardName = CARDS.find((c) => c.id === interestCard)?.name;
  const alerts = RULES.filter((r) => compState[r.id] === "alert").length;
  const prevented = compEvents.filter((e) => e.severity !== "info").length;

  return (
    <main className="wrap">
      <header className="top">
        <a className="back" href="/">← Aakash Bank home</a>
        <div className="brand">Aakash Bank <span className="pill">Demo · fictional bank</span></div>
        <h1>Talk to Riya, our AI credit card assistant</h1>
        <p className="sub">
          Riya is an AI assistant, not a human. Calls are recorded and transcribed for quality and compliance. Speak in English, Hindi, Marathi or Gujarati,
          or mix them.
        </p>
        {cardName && <div className="interest">You came from: <b>{cardName}</b></div>}
      </header>

      <section className="grid">
        <div className="panel call">
          <div className="langs" role="radiogroup" aria-label="Call language">
            {LANGUAGES.map((l) => (
              <button key={l.code} role="radio" aria-checked={lang === l.code} className={`lang ${lang === l.code ? "on" : ""}`} onClick={() => chooseLang(l.code)} disabled={live} title={l.english}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="muted small center">{live ? "Riya follows your language if you switch or mix during the call." : "Riya starts in this language and adapts if you switch."}</p>

          <button className={`orb ${status}`} onClick={live ? endCall : () => startCall(true)} aria-label={live ? "End conversation" : "Start conversation"}>
            <span className="orb-core" />
          </button>
          <div className="status">{textMode && status === "idle" ? "Text chat in progress" : STATUS_TEXT[status]}{who.name ? ` · ${who.name}${who.city ? ", " + who.city : ""}` : ""}</div>
          <div className="controls">
            {textMode && !live && status !== "ended" ? (
              <button className="btn danger" onClick={endCall}>End chat</button>
            ) : live ? (
              <>
                <button className="btn" onClick={toggleMute}>{muted ? "Unmute mic" : "Mute mic"}</button>
                <button className="btn danger" onClick={endCall}>End call</button>
              </>
            ) : (
              <button className="btn primary" onClick={() => startCall(true)}>{status === "ended" ? "Start a new call" : "Start conversation"}</button>
            )}
          </div>
          {error && <div className="error">{error}</div>}
          {flash && <div className="flash">⚠ Compliance check: {flash}</div>}

          <div className="transcript" ref={scrollRef}>
            {turns.length === 0 && <p className="muted">The conversation will appear here.</p>}
            {turns.map((t, i) => (
              <div key={i} className={`bubble ${t.role}`}>
                <span className="who">{t.role === "user" ? "You" : "Riya (AI)"}</span>
                {t.content}
              </div>
            ))}
          </div>

          <form
            className="typebox"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (!t) return;
              setText("");
              void sendText(t);
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type a message…" />
            <button className="btn" type="submit">Send</button>
          </form>

          {(summarising || summary) && (
            <div className="panel summary">
              <h3>Call summary</h3>
              {summarising && <p className="muted small">Analysing the call…</p>}
              {summary && (
                <>
                  <p>{summary.summary}</p>
                  <div className="scores">
                    <div><span>Sentiment</span><b>{summary.sentiment}/100</b><i style={{ width: `${summary.sentiment}%` }} /></div>
                    <div><span>Willingness to buy</span><b>{summary.willingness}/100</b><i style={{ width: `${summary.willingness}%` }} /></div>
                  </div>
                  {summary.nextStep && <p className="small"><b>Next step:</b> {summary.nextStep}</p>}
                  <p className="small"><a href="/crm">Open the CRM</a> · <a href="/calls">All transcripts</a> · <a href="/inbox">Messages sent</a></p>
                </>
              )}
            </div>
          )}
        </div>

        <aside className="side">
          {liveApp && (
            <div className={`panel liveapp ${liveApp.status}`}>
              <div className="la-head">
                <h3>Live application · {liveApp.card.replace("Aakash ", "")}</h3>
                <span className={`badge ${liveApp.status === "submitted" ? "good" : "warn"}`}>
                  {liveApp.status === "submitted" ? "Submitted on call" : "Riya is filling this in"}
                </span>
              </div>
              {liveApp.status === "draft" && (
                <div className="la-progress">
                  <i style={{ width: `${(APP_FIELDS.filter((f) => f.required && liveApp.fields[f.key]).length / APP_FIELDS.filter((f) => f.required).length) * 100}%` }} />
                </div>
              )}
              <dl className="la-fields">
                {APP_FIELDS.map((f) => {
                  const v = liveApp.fields[f.key];
                  return (
                    <div key={f.key} className={`${v ? "filled" : "empty"} ${justFilled.includes(f.key) ? "flash-in" : ""}`}>
                      <dt>{f.label}{f.required ? "" : " (optional)"}</dt>
                      <dd>{v ? (f.key === "mobile" ? maskMobile(v) : v) : <span className="muted">{liveApp.status === "draft" ? "waiting…" : "–"}</span>}</dd>
                    </div>
                  );
                })}
              </dl>
              <div className="la-kyc">
                <div>
                  <b>Identity check</b>
                  <p className="muted small">PAN and Aadhaar are never taken on the call. You verify them yourself through DigiLocker.</p>
                </div>
                <button className={`btn ${liveApp.kycVerified ? "" : "primary"}`} onClick={() => verifyKyc(liveApp.id)} disabled={liveApp.kycVerified}>
                  {liveApp.kycVerified ? "✓ Verified" : "Verify with DigiLocker (simulated)"}
                </button>
              </div>
              <p className="muted small">
                Reference {liveApp.id}
                {liveApp.status === "submitted" ? " · submitted with your recorded yes after the details and fees were read back." : " · say any correction and Riya will update it."}{" "}
                <a href={`/apply/${liveApp.id}`} target="_blank">Open form</a>
              </p>
            </div>
          )}
          <div className={`panel comp ${alerts ? "has-alert" : ""}`}>
            <button className="comp-head" onClick={toggleComp} aria-expanded={compOpen}>
              <span>
                <b>Compliance monitor</b>{" "}
                <span className={`badge ${alerts ? "bad" : "good"}`}>{alerts ? `${alerts} alert${alerts > 1 ? "s" : ""}` : "All clear"}</span>
                {prevented > 0 && <span className="badge warn">{prevented} prevented</span>}
              </span>
              <span>{compOpen ? "▾" : "▸"}</span>
            </button>
            {compOpen && (
              <>
                <p className="muted small">Live checks against Indian rules on every turn. Replies are checked before they are spoken.</p>
                <ul className="rules">
                  {RULES.map((r) => {
                    const st = compState[r.id] ?? (live ? "pending" : "pending");
                    return (
                      <li key={r.id} className={`rule ${st}`} title={`${r.what}\nSource: ${r.source}`}>
                        <span className="ri">{ICON[st]}</span>
                        <span>
                          {r.title}
                          <small>{r.source}</small>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {compEvents.length > 0 && (
                  <>
                    <h4>Events</h4>
                    <ul className="cevents">
                      {compEvents.map((e, i) => (
                        <li key={i} className={e.severity}>
                          <b>{e.severity === "prevented" ? "Prevented" : e.severity === "breach" ? "Breach" : "Note"}:</b> {e.detail} <i>{e.action}</i>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="muted small">Simplified demo checks, not legal advice.</p>
              </>
            )}
          </div>

          <div className="panel">
            <h3>Follow-ups and agent activity</h3>
            {activity.length === 0 && <p className="muted small">Card recommendations, knowledge-base searches, applications, payment links and callbacks show up here.</p>}
            <ul className="activity">
              {activity.map((e, i) => (
                <li key={i}>
                  {e.kind === "faq" && (<><b>Searched FAQ:</b> “{e.query}”</>)}
                  {e.kind === "recommend" && (<><b>Recommended:</b> {e.cards.join(", ") || "no eligible card"}</>)}
                  {e.kind === "profile" && (<><b>Saved:</b> {Object.keys(e.fields).filter((k) => k !== "contact_consent").join(", ") || "consent"}</>)}
                  {e.kind === "application" && (<><b>Application sent</b> by {e.channel.toUpperCase()} · <a href={e.link} target="_blank">open form</a></>)}
                  {e.kind === "payment" && (<><b>Payment link sent</b> (₹{e.amount.toLocaleString("en-IN")}) · <a href={e.link} target="_blank">open</a></>)}
                  {e.kind === "callback" && (<><b>Callback booked:</b> {e.time}</>)}
                  {e.kind === "info" && (<><b>Card details sent:</b> {e.card}</>)}
                  {e.kind === "end" && (<><b>Call closed</b></>)}
                  {e.kind === "live_application" && (<><b>{e.status === "submitted" ? "Application submitted on call" : e.changed.length ? `Application: filled ${e.changed.join(", ").replace(/_/g, " ")}` : "Live application opened"}</b></>)}
                </li>
              ))}
            </ul>
            {activity.some((e) => ["application", "payment", "callback", "info"].includes(e.kind) || (e.kind === "live_application" && e.status === "submitted")) && (
              <p className="small"><a href="/inbox" target="_blank">See the SMS/email in the demo inbox →</a></p>
            )}
          </div>

          <div className="panel">
            <h3>Last turn latency</h3>
            <div className="metrics">
              <div><span>Speech-to-text</span><b>{metrics.stt ? `${metrics.stt} ms` : "–"}</b></div>
              <div><span>LLM + tools + checks</span><b>{metrics.llm ? `${metrics.llm} ms` : "–"}</b></div>
              <div><span>First audio (streamed)</span><b>{metrics.ttsFirst ? `${metrics.ttsFirst} ms` : "–"}</b></div>
              <div><span>You stop → agent speaks</span><b>{metrics.total ? `${(metrics.total / 1000).toFixed(1)} s` : "–"}</b></div>
            </div>
            {metrics.model && <p className="muted small">Model: {metrics.model}</p>}
          </div>

          <div className="panel">
            <h3>Try saying</h3>
            <ul className="suggest">
              {SUGGESTIONS.map((s) => (
                <li key={s}><button className="link" onClick={() => void sendText(s)}>{s}</button></li>
              ))}
            </ul>
          </div>

          <p className="muted small">
            Customer care: {CONTACT.phone} ({CONTACT.hours}) · {CONTACT.email}. Demo only: Aakash Bank and its cards are fictional; please don&apos;t share real personal
            details. Staff view: <a href="/crm">CRM</a>.
          </p>
        </aside>
      </section>
    </main>
  );
}
