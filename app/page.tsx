"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GREETING } from "@/lib/prompt";
import { splitForSpeech } from "@/lib/text";
import type { Lead, ToolEvent } from "@/lib/tools";

type Turn = { role: "user" | "assistant"; content: string };
type Status = "idle" | "loading" | "listening" | "thinking" | "speaking" | "error";
type Metrics = { stt?: number; llm?: number; ttsFirst?: number; total?: number; model?: string };

type VadModule = {
  MicVAD: { new: (opts: Record<string, unknown>) => Promise<{ start: () => void; pause: () => void; destroy: () => void }> };
  utils: { encodeWAV: (samples: Float32Array) => ArrayBuffer };
};

declare global {
  interface Window {
    vad?: VadModule;
  }
}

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

const STATUS_TEXT: Record<Status, string> = {
  idle: "Tap to start talking",
  loading: "Starting microphone…",
  listening: "Listening… speak any time",
  thinking: "Thinking…",
  speaking: "Speaking… interrupt any time",
  error: "Something went wrong",
};

const SUGGESTIONS = [
  "I shop online a lot and order food every week.",
  "Main bahut travel karta hoon, lounge access wala card chahiye.",
  "Annual fee kitni hai? That sounds expensive.",
  "I already have a card from another bank.",
  "Will applying hurt my credit score?",
  "Okay, let's start the application.",
];

export default function Home() {
  const [status, setStatus] = useState<Status>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [activity, setActivity] = useState<ToolEvent[]>([]);
  const [lead, setLead] = useState<Lead | null>(null);
  const [metrics, setMetrics] = useState<Metrics>({});
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(false);

  const vadRef = useRef<Awaited<ReturnType<VadModule["MicVAD"]["new"]>> | null>(null);
  const vadModRef = useRef<VadModule | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const turnIdRef = useRef(0);
  const historyRef = useRef<Turn[]>([]);
  const statusRef = useRef<Status>("idle");
  const mutedRef = useRef(false);
  const langRef = useRef<string | undefined>(undefined);
  const speechEndAtRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const setS = (s: Status) => {
    statusRef.current = s;
    setStatus(s);
  };

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  const addTurn = (t: Turn) => {
    historyRef.current = [...historyRef.current, t];
    setTurns(historyRef.current);
  };

  const stopAudio = () => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.src = "";
    }
    audioRef.current = null;
  };

  const playBase64 = (b64: string, mime: string, myTurn: number) =>
    new Promise<void>((resolve) => {
      if (myTurn !== turnIdRef.current) return resolve();
      const a = new Audio(`data:${mime};base64,${b64}`);
      audioRef.current = a;
      a.onended = () => resolve();
      a.onerror = () => resolve();
      a.onpause = () => resolve();
      a.play().catch(() => resolve());
    });

  const speak = useCallback(async (reply: string, myTurn: number, t0?: number) => {
    const chunks = splitForSpeech(reply);
    // Synthesize all sentences in parallel; play them in order as they arrive.
    const jobs = chunks.map((chunk) =>
      fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: chunk, languageHint: langRef.current }),
      }).then((r) => (r.ok ? r.json() : null)),
    );
    let first = true;
    for (const job of jobs) {
      const res = await job;
      if (myTurn !== turnIdRef.current) return;
      if (!res?.audio) continue;
      if (first) {
        first = false;
        setMetrics((m) => ({ ...m, ttsFirst: res.ms, total: t0 ? Date.now() - t0 : m.total }));
      }
      setS("speaking");
      await playBase64(res.audio, res.mime ?? "audio/mpeg", myTurn);
      if (myTurn !== turnIdRef.current) return;
    }
    if (myTurn === turnIdRef.current) setS(vadRef.current ? "listening" : "idle");
  }, []);

  const respond = useCallback(
    async (myTurn: number, t0: number) => {
      setS("thinking");
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history: historyRef.current }),
      });
      const data = await r.json();
      if (myTurn !== turnIdRef.current) return;
      if (!r.ok) {
        setError(data.error ?? "The assistant is unavailable.");
        setS(vadRef.current ? "listening" : "idle");
        return;
      }
      setMetrics((m) => ({ ...m, llm: data.ms, model: data.model }));
      const evs = (data.events ?? []) as ToolEvent[];
      if (evs.length) setActivity((a) => [...a, ...evs]);
      const leadEv = evs.find((e) => e.kind === "lead");
      if (leadEv && leadEv.kind === "lead") setLead(leadEv.lead);
      addTurn({ role: "assistant", content: data.reply });
      await speak(data.reply, myTurn, t0);
    },
    [speak],
  );

  const handleUserText = useCallback(
    async (content: string, t0 = Date.now()) => {
      const myTurn = ++turnIdRef.current;
      stopAudio();
      setError(null);
      addTurn({ role: "user", content });
      await respond(myTurn, t0);
    },
    [respond],
  );

  const handleUtterance = useCallback(
    async (audio: Float32Array) => {
      const vadMod = vadModRef.current;
      if (!vadMod || mutedRef.current) return;
      if (audio.length < 16000 * 0.35) return; // ignore very short blips
      const t0 = speechEndAtRef.current || Date.now();
      const myTurn = ++turnIdRef.current;
      setS("thinking");
      try {
        const wav = vadMod.utils.encodeWAV(audio);
        const form = new FormData();
        form.append("audio", new Blob([wav], { type: "audio/wav" }), "utterance.wav");
        const r = await fetch("/api/stt", { method: "POST", body: form });
        const data = await r.json();
        if (myTurn !== turnIdRef.current) return;
        if (!r.ok) throw new Error(data.error ?? "Speech-to-text failed");
        setMetrics((m) => ({ ...m, stt: data.ms }));
        if (data.language) langRef.current = data.language;
        const transcript = (data.transcript ?? "").trim();
        if (!transcript) {
          setS("listening");
          return;
        }
        stopAudio();
        setError(null);
        addTurn({ role: "user", content: transcript });
        await respond(myTurn, t0);
      } catch (e) {
        if (myTurn !== turnIdRef.current) return;
        setError((e as Error).message);
        setS("listening");
      }
    },
    [respond],
  );

  const start = async () => {
    setError(null);
    setS("loading");
    try {
      const vadMod = await ensureVad();
      vadModRef.current = vadMod;
      const micVad = await vadMod.MicVAD.new({
        model: "v5",
        baseAssetPath: "/vad/",
        onnxWASMBasePath: "/vad/",
        positiveSpeechThreshold: 0.6,
        negativeSpeechThreshold: 0.4,
        minSpeechMs: 250,
        redemptionMs: 650,
        preSpeechPadMs: 300,
        getStream: () =>
          navigator.mediaDevices.getUserMedia({
            audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          }),
        // Barge-in: as soon as real speech is confirmed, stop the agent talking.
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
          void handleUtterance(audio);
        },
      });
      vadRef.current = micVad;
      micVad.start();
      // Greeting
      historyRef.current = [];
      setTurns([]);
      setActivity([]);
      setLead(null);
      addTurn({ role: "assistant", content: GREETING });
      const myTurn = ++turnIdRef.current;
      setS("speaking");
      await speak(GREETING, myTurn);
    } catch (e) {
      setError(
        (e as Error).name === "NotAllowedError"
          ? "Microphone permission was blocked. Allow it in your browser and try again, or type below."
          : (e as Error).message,
      );
      setS("error");
    }
  };

  const stop = () => {
    turnIdRef.current++;
    stopAudio();
    vadRef.current?.pause();
    vadRef.current?.destroy();
    vadRef.current = null;
    setS("idle");
  };

  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
  };

  const live = status !== "idle" && status !== "error";

  const onSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    if (!historyRef.current.length) addTurn({ role: "assistant", content: GREETING });
    void handleUserText(t);
  };

  return (
    <main className="wrap">
      <header className="top">
        <div>
          <div className="brand">Aakash Bank <span className="pill">Demo · fictional bank</span></div>
          <h1>Credit card voice agent</h1>
          <p className="sub">
            Talk live in English, Hindi or Hinglish. Built on Sarvam AI: <b>Saaras v4</b> hears you, <b>Sarvam-105B</b> thinks and
            looks things up, <b>Bulbul v3</b> speaks.
          </p>
        </div>
      </header>

      <section className="grid">
        <div className="panel call">
          <button
            className={`orb ${status}`}
            onClick={live ? stop : start}
            aria-label={live ? "End conversation" : "Start conversation"}
          >
            <span className="orb-core" />
          </button>
          <div className="status">{STATUS_TEXT[status]}</div>
          <div className="controls">
            {live ? (
              <>
                <button className="btn" onClick={toggleMute}>{muted ? "Unmute mic" : "Mute mic"}</button>
                <button className="btn danger" onClick={stop}>End call</button>
              </>
            ) : (
              <button className="btn primary" onClick={start}>Start conversation</button>
            )}
          </div>
          {error && <div className="error">{error}</div>}

          <div className="transcript" ref={scrollRef}>
            {turns.length === 0 && <p className="muted">The conversation will appear here.</p>}
            {turns.map((t, i) => (
              <div key={i} className={`bubble ${t.role}`}>
                <span className="who">{t.role === "user" ? "You" : "Riya"}</span>
                {t.content}
              </div>
            ))}
          </div>

          <form className="typebox" onSubmit={onSubmitText}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type a message…" />
            <button className="btn" type="submit">Send</button>
          </form>
        </div>

        <aside className="side">
          {lead && (
            <div className="panel lead">
              <h3>{lead.type === "application" ? "Application started" : "Callback booked"}</h3>
              <dl>
                <dt>Lead ID</dt><dd>{lead.leadId}</dd>
                <dt>Name</dt><dd>{lead.name}</dd>
                <dt>Mobile</dt><dd>{lead.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2")}</dd>
                {lead.card && (<><dt>Card</dt><dd>{lead.card}</dd></>)}
                {lead.city && (<><dt>City</dt><dd>{lead.city}</dd></>)}
                {lead.employment && (<><dt>Employment</dt><dd>{lead.employment}</dd></>)}
                {lead.incomeRange && (<><dt>Income</dt><dd>{lead.incomeRange}</dd></>)}
                {lead.preferredTime && (<><dt>Call at</dt><dd>{lead.preferredTime}</dd></>)}
              </dl>
              {lead.notes && <p className="muted small">{lead.notes}</p>}
            </div>
          )}

          <div className="panel">
            <h3>What the agent is doing</h3>
            {activity.length === 0 && <p className="muted small">Knowledge-base searches, card recommendations and lead capture show up here.</p>}
            <ul className="activity">
              {activity.map((e, i) => (
                <li key={i}>
                  {e.kind === "faq" && (<><b>Searched FAQ:</b> “{e.query}” → {e.hits.join("; ") || "no match"}</>)}
                  {e.kind === "recommend" && (<><b>Recommended:</b> {e.cards.join(", ") || "no eligible card"}</>)}
                  {e.kind === "lead" && (<><b>Captured {e.lead.type}:</b> {e.lead.leadId}</>)}
                </li>
              ))}
            </ul>
          </div>

          <div className="panel">
            <h3>Last turn latency</h3>
            <div className="metrics">
              <div><span>Speech-to-text</span><b>{metrics.stt ? `${metrics.stt} ms` : "–"}</b></div>
              <div><span>LLM + tools</span><b>{metrics.llm ? `${metrics.llm} ms` : "–"}</b></div>
              <div><span>First audio (TTS)</span><b>{metrics.ttsFirst ? `${metrics.ttsFirst} ms` : "–"}</b></div>
              <div><span>You stop → agent speaks</span><b>{metrics.total ? `${(metrics.total / 1000).toFixed(1)} s` : "–"}</b></div>
            </div>
            {metrics.model && <p className="muted small">Model: {metrics.model}</p>}
          </div>

          <div className="panel">
            <h3>Try saying</h3>
            <ul className="suggest">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button className="link" onClick={() => { if (!historyRef.current.length) addTurn({ role: "assistant", content: GREETING }); void handleUserText(s); }}>
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <p className="muted small">
            Demo only: Aakash Bank and its cards are fictional. Please don't share real personal details. Use Chrome or Edge with headphones for the
            best barge-in experience.
          </p>
        </aside>
      </section>
    </main>
  );
}
