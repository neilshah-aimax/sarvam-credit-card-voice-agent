"use client";

// Customer-facing call page. Shows only what a customer should see: the conversation, the
// application Riya is filling in, and the links sent to them. Compliance checks, timings,
// scores and tool activity go to the staff console (/console), never to this page.

import { useCallback, useEffect, useRef, useState } from "react";
import { CARDS } from "@/lib/knowledge";
import { LANGUAGES, type LangCode } from "@/lib/prompt";
import { CONTACT } from "@/lib/greetings";
import { languageOfText } from "@/lib/lang";
import { splitForSpeech } from "@/lib/text";
import { toSpeech } from "@/lib/speech";
import { ALL_FILLER_TEXT, FILLER_AFTER_MS, QUIET_RMS, STILL_THERE_MS, fillerLines, rms, type FillerKind } from "@/lib/fillers";
import type { ToolEvent } from "@/lib/tools";
import type { Application, ComplianceEvent } from "@/lib/store";
import { Logo } from "@/components/Logo";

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
/** Links Riya shares appear right in the conversation as cards the customer can open. */
function linkTurns(events: ToolEvent[]): Turn[] {
  const out: Turn[] = [];
  for (const e of events) {
    if (e.kind === "application") out.push({ role: "link", content: "Your pre-filled application form", url: e.link, note: e.channel === "chat" ? "Shared in this chat" : `Also sent by ${e.channel.toUpperCase()}` });
    if (e.kind === "payment") out.push({ role: "link", content: `Secure payment link · ₹${e.amount.toLocaleString("en-IN")}`, url: e.link, note: e.channel === "chat" ? "Shared in this chat" : `Also sent by ${e.channel.toUpperCase()}` });
    if (e.kind === "info" && e.link) out.push({ role: "link", content: `${e.card}: key facts and fees`, url: e.link, note: e.channel === "chat" ? "Shared in this chat" : `Also sent by ${e.channel.toUpperCase()}` });
    if (e.kind === "live_application" && e.status === "submitted") out.push({ role: "link", content: `Your submitted application ${e.id}`, url: `/apply/${e.id}`, note: "Complete the DigiLocker identity check here" });
  }
  return out;
}
const maskMobile = (m: string) => m.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2");

type Turn = { role: "user" | "assistant" | "link"; content: string; url?: string; note?: string };
type Status = "idle" | "loading" | "listening" | "thinking" | "speaking" | "ended" | "error";
type VadInstance = { start: () => void; pause: () => void; destroy: () => void };
type VadModule = { MicVAD: { new: (o: Record<string, unknown>) => Promise<VadInstance> }; utils: { encodeWAV: (s: Float32Array) => ArrayBuffer } };
type FollowUp = { key: string; title: string; detail?: string; link?: string; linkText?: string };
type Pending = { text: string; endAt: number; turn: number; heard: boolean; done: Promise<void> };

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

/** A soft two-note chime when the customer stops speaking, so they know Riya heard them. */
let earconCtx: AudioContext | null = null;
function earcon() {
  try {
    earconCtx ??= new AudioContext();
    const ctx = earconCtx;
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      const t = ctx.currentTime + i * 0.09;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.13);
    });
  } catch {
    /* audio not available */
  }
}

/** Share of the words in `heard` that also appear in what Riya just said: high means the mic picked up her own voice. */
function echoScore(heard: string, said: string) {
  const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 1);
  const h = words(heard);
  if (h.length < 3) return 0;
  const s = new Set(words(said));
  return h.filter((w) => s.has(w)).length / h.length;
}

const STATUS_TEXT: Record<Status, string> = {
  idle: "Ready when you are",
  loading: "Connecting…",
  listening: "Listening… speak any time",
  thinking: "One moment…",
  speaking: "Speaking… you can interrupt any time",
  ended: "Call ended",
  error: "Something went wrong",
};

const SUGGESTIONS = [
  "I shop online a lot and order food every week.",
  "Main salaried hoon, income 50,000 per month hai.",
  "मला travel साठी lounge असलेलं card हवं आहे.",
  "મારે fuel માટે card જોઈએ છે.",
  "What is the late payment fee?",
  "I'd like to apply now on this call.",
];

export default function Talk() {
  const [status, setStatus] = useState<Status>("idle");
  const [lang, setLang] = useState<LangCode>("en-IN");
  const [interestCard, setInterestCard] = useState<string | undefined>();
  const [callbackId, setCallbackId] = useState<string | undefined>();
  const [callbackNote, setCallbackNote] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [textMode, setTextMode] = useState(false);
  const [ended, setEnded] = useState(false);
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
  const bargedRef = useRef(false);
  const [hearing, setHearing] = useState(0); // utterances being transcribed
  const lastReplyRef = useRef("");
  const pendingRef = useRef<Pending | null>(null);
  const endingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Keeping the line alive: short spoken fillers instead of silence.
  const clipCacheRef = useRef<Map<string, string>>(new Map());
  const fillerRef = useRef<Promise<void> | null>(null);
  const fillerAudioRef = useRef<HTMLAudioElement | null>(null);
  const fillerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stillTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stillAskedRef = useRef(false);
  const replyStartedRef = useRef(true);
  const callbackIdRef = useRef<string | undefined>(undefined);
  const answeredRef = useRef(false);
  const startCallRef = useRef<((withMic: boolean) => Promise<boolean>) | null>(null);
  const lastRepeatAtRef = useRef(0);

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
    // Returning on this browser and no language in the link: start in the language they chose last time.
    if (!l && !q.get("callback"))
      fetch(`/api/call/prefs?visitorId=${encodeURIComponent(visitorId())}`)
        .then((r) => r.json())
        .then((d) => {
          const pl = d?.language as LangCode | null;
          if (pl && LANGUAGES.some((x) => x.code === pl) && statusRef.current === "idle") {
            setLang(pl);
            prefLangRef.current = pl;
            curLangRef.current = pl;
          }
        })
        .catch(() => {});
    const c = q.get("card");
    if (c && CARDS.some((x) => x.id === c)) setInterestCard(c);
    const cb = q.get("callback");
    if (cb && /^CB-[A-Z0-9]+$/.test(cb)) {
      setCallbackId(cb);
      callbackIdRef.current = cb;
      answeredRef.current = q.get("answer") === "1";
      fetch(`/api/callbacks/${cb}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d?.callback) return;
          setCallbackNote(`Your scheduled callback${d.callback.topic ? ` about ${d.callback.topic}` : ""}. Tap Start and Riya will pick up where you left off.`);
          const cl = d.callback.language as LangCode;
          if (LANGUAGES.some((x) => x.code === cl)) {
            setLang(cl);
            prefLangRef.current = cl;
            curLangRef.current = cl;
          }
          // Answered an incoming call: connect straight away.
          if (answeredRef.current && statusRef.current === "idle") void startCallRef.current?.(true);
        })
        .catch(() => {});
    }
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

  const chooseLang = (l: LangCode) => {
    setLang(l);
    prefLangRef.current = l;
    curLangRef.current = l;
  };

  const report = (m: Record<string, unknown>) => {
    if (!callIdRef.current) return;
    void fetch("/api/call/metrics", { method: "POST", body: JSON.stringify({ callId: callIdRef.current, m }), keepalive: true }).catch(() => {});
  };

  const stopAudio = () => {
    for (const a of audiosRef.current) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    audiosRef.current = [];
  };
  const duck = (on: boolean) => {
    for (const a of audiosRef.current) a.volume = on ? 0.2 : 1;
  };

  const fillerLang = () => {
    const l = curLangRef.current;
    return ["en-IN", "hi-IN", "mr-IN", "gu-IN"].includes(l) ? l : prefLangRef.current;
  };
  /** Fetch (once) and cache a spoken clip, so fillers play instantly. */
  const clip = async (lang: string, line: string) => {
    const key = `${lang}|${line}`;
    const hit = clipCacheRef.current.get(key);
    if (hit) return hit;
    const r = await fetch(`/api/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(line)}`);
    if (!r.ok) throw new Error("tts");
    const url = URL.createObjectURL(await r.blob());
    clipCacheRef.current.set(key, url);
    return url;
  };
  const preloadFillers = (lang: string) => {
    const l = fillerLines(lang);
    for (const line of [...l.thinking, ...l.repeat, ...l.quiet, ...l.still, ...l.trouble]) void clip(lang, line).catch(() => {});
  };
  /** Say a filler line. Only uses a cached clip for "thinking", so it is never late. */
  const sayFiller = (kind: FillerKind) => {
    const lang = fillerLang();
    const lines = fillerLines(lang)[kind];
    const line = lines[Math.floor(Math.random() * lines.length)];
    const cached = clipCacheRef.current.get(`${lang}|${line}`);
    if (kind === "thinking" && !cached) return null;
    const p = (async () => {
      try {
        const a = new Audio(cached ?? (await clip(lang, line)));
        fillerAudioRef.current = a;
        await new Promise<void>((resolve) => {
          a.addEventListener("ended", () => resolve(), { once: true });
          a.addEventListener("error", () => resolve(), { once: true });
          a.addEventListener("pause", () => resolve(), { once: true });
          a.play().catch(() => resolve());
        });
      } catch {
        /* no audio: stay silent */
      }
    })();
    fillerRef.current = p;
    void p.finally(() => {
      if (fillerRef.current === p) fillerRef.current = null;
    });
    return p;
  };
  const clearFillerTimer = () => {
    if (fillerTimerRef.current) clearTimeout(fillerTimerRef.current);
    fillerTimerRef.current = null;
  };
  const clearStillTimer = () => {
    if (stillTimerRef.current) clearTimeout(stillTimerRef.current);
    stillTimerRef.current = null;
  };
  /** After Riya finishes and the line goes quiet, check in once. */
  const armStillTimer = () => {
    clearStillTimer();
    if (!vadRef.current || stillAskedRef.current) return;
    stillTimerRef.current = setTimeout(() => {
      if (statusRef.current !== "listening" || mutedRef.current || stillAskedRef.current) return;
      stillAskedRef.current = true;
      setNotice("Riya is waiting for you. Speak any time, or type below.");
      setTimeout(() => setNotice(null), 8000);
      void sayFiller("still");
    }, STILL_THERE_MS);
  };
  /** Ask the customer to repeat (at most once every 8 seconds). */
  const askToRepeat = (kind: "repeat" | "quiet" | "trouble") => {
    if (Date.now() - lastRepeatAtRef.current < 8000) return;
    lastRepeatAtRef.current = Date.now();
    clearFillerTimer();
    setNotice(kind === "quiet" ? "Riya couldn't hear you clearly. Please speak a little closer to the microphone." : "Riya didn't catch that. Please say it again.");
    setTimeout(() => setNotice(null), 6000);
    void sayFiller(kind);
  };

  // Resolves with what happened: played, failed (voice error or blocked) or interrupted (a new turn began).
  const REVEAL_MAX_MS = 3000;
  // A clip that never starts (6 s) or stops progressing (5 s) counts as failed, so a stalled download
  // never leaves Riya "speaking" in silence; the caller retries it once, then moves on.
  const playAudio = (a: HTMLAudioElement, myTurn: number, onStart: () => void) =>
    new Promise<"played" | "failed" | "interrupted">((resolve) => {
      if (myTurn !== turnIdRef.current) return resolve("interrupted");
      let started = false;
      let settled = false;
      let lastPos = -1;
      let lastMove = Date.now();
      const finish = (r: "played" | "failed" | "interrupted") => {
        if (settled) return;
        settled = true;
        clearInterval(watch);
        resolve(r);
      };
      const t0 = Date.now();
      const watch = setInterval(() => {
        if (myTurn !== turnIdRef.current) return finish("interrupted");
        if (!started && Date.now() - t0 > 6000) {
          a.pause();
          return finish("failed");
        }
        if (started && !a.paused && !a.ended) {
          if (a.currentTime !== lastPos) {
            lastPos = a.currentTime;
            lastMove = Date.now();
          } else if (Date.now() - lastMove > 5000) {
            a.pause();
            finish("failed");
          }
        }
      }, 500);
      a.addEventListener("playing", () => { started = true; lastMove = Date.now(); onStart(); }, { once: true });
      a.addEventListener("ended", () => finish("played"), { once: true });
      a.addEventListener("error", () => finish(started ? "played" : "failed"), { once: true });
      a.addEventListener("pause", () => finish(started ? (myTurn === turnIdRef.current ? "played" : "interrupted") : "interrupted"), { once: true });
      a.play().catch(() => finish("failed"));
    });

  // The greeting's voice is requested while the call is still setting up; speak() picks it up.
  const preparedRef = useRef<{ text: string; audios: HTMLAudioElement[]; at: number } | null>(null);
  const prepareAudio = (reply: string, hint: string) => {
    const audios = splitForSpeech(toSpeech(reply, hint)).map((chunk) => {
      const a = new Audio();
      a.preload = "auto";
      a.src = `/api/tts?lang=${encodeURIComponent(hint)}&text=${encodeURIComponent(chunk)}`;
      return a;
    });
    preparedRef.current = { text: reply, audios, at: Date.now() };
    return audios;
  };

  // Riya's words appear on screen when her voice starts (or after REVEAL_MAX_MS if the voice is slow, or
  // straight away if it fails), so the text and the voice stay together.
  const speak = useCallback(async (reply: string, myTurn: number, timing?: { t0: number; stt?: number; sttServer?: number; audio?: number; llm?: number; merged?: boolean; typed?: boolean }, reveal?: () => void) => {
    const hint = curLangRef.current;
    lastReplyRef.current = reply;
    clearFillerTimer();
    clearStillTimer();
    stillAskedRef.current = false;
    let shown = false;
    // Only the current turn's reply is ever revealed: one superseded before it was heard (the customer
    // spoke again, or carried on after a pause and the two parts were joined) never appears late.
    const show = () => {
      if (shown || myTurn !== turnIdRef.current) return;
      shown = true;
      reveal?.();
    };
    const revealTimer = setTimeout(show, REVEAL_MAX_MS);
    // Numbers, phone numbers, reference IDs and abbreviations are rewritten so the voice reads them correctly.
    const prepared = preparedRef.current?.text === reply && Date.now() - preparedRef.current.at < 60_000 ? preparedRef.current : null;
    preparedRef.current = null;
    const requestedAt = prepared?.at ?? Date.now();
    let audios = prepared?.audios ?? prepareAudio(reply, hint);
    preparedRef.current = null;
    const finish = (outcome: "played" | "voice_failed" | "interrupted") => {
      clearTimeout(revealTimer);
      if (outcome !== "interrupted") show();
      if (outcome !== "played") report({ ...(timing ?? {}), lang: hint, outcome, ttsFirst: undefined, total: undefined });
    };
    // If a "one moment" line is playing, let it finish first (it is under two seconds).
    if (fillerRef.current) await fillerRef.current;
    replyStartedRef.current = true;
    if (myTurn !== turnIdRef.current) return finish("interrupted");
    audiosRef.current = audios;
    let first = true;
    for (let i = 0; i < audios.length; i++) {
      if (myTurn !== turnIdRef.current) return finish("interrupted");
      const onStart = () => {
        setS("speaking");
        if (first) {
          first = false;
          clearTimeout(revealTimer);
          show();
          if (pendingRef.current?.turn === myTurn) pendingRef.current.heard = true;
          const now = Date.now();
          report({ stt: timing?.stt, sttServer: timing?.sttServer, audio: timing?.audio, llm: timing?.llm, ttsFirst: now - requestedAt, total: timing ? now - timing.t0 : undefined, lang: hint, merged: timing?.merged, typed: timing?.typed, outcome: timing ? "played" : "greeting" });
        }
      };
      let result = await playAudio(audios[i], myTurn, onStart);
      // A voice clip that failed to load (a Sarvam hiccup) gets one more try before giving up.
      if (result === "failed" && myTurn === turnIdRef.current) {
        const retry = new Audio(`${audios[i].src}&retry=1`);
        audios = [...audios.slice(0, i), retry, ...audios.slice(i + 1)];
        audiosRef.current = audios;
        result = await playAudio(retry, myTurn, onStart);
      }
      if (result === "interrupted") return finish("interrupted");
      if (result === "failed") {
        if (first) {
          setNotice("Riya's voice didn't come through for that reply, so it's shown on screen. You can carry on speaking.");
          setTimeout(() => setNotice(null), 8000);
          finish("voice_failed");
          break;
        }
        continue; // a later sentence failed: the rest still plays
      }
    }
    clearTimeout(revealTimer);
    show();
    if (myTurn === turnIdRef.current && statusRef.current !== "ended") {
      setS(vadRef.current ? "listening" : "idle");
      armStillTimer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    clearFillerTimer();
    clearStillTimer();
    fillerAudioRef.current?.pause();
    vadRef.current?.pause();
    vadRef.current?.destroy();
    vadRef.current = null;
    setS("ended");
    setEnded(true);
    // Analytics run for staff in the background; the customer only sees a thank-you.
    void fetch("/api/call/end", { method: "POST", body: JSON.stringify({ callId: callIdRef.current }), keepalive: true }).catch(() => {});
  }, []);

  const addFollowUps = (events: ToolEvent[]) => {
    const add: FollowUp[] = [];
    for (const e of events) {
      if (e.kind === "application") add.push({ key: `app-${e.id}`, title: "Application link sent", detail: `By ${e.channel.toUpperCase()}`, link: e.link, linkText: "Open application" });
      if (e.kind === "payment") add.push({ key: `pay-${e.id}`, title: `Payment link for ₹${e.amount.toLocaleString("en-IN")}`, detail: `By ${e.channel.toUpperCase()}`, link: e.link, linkText: "Pay securely" });
      if (e.kind === "callback") add.push({ key: `cb-${e.time}`, title: "Callback booked", detail: e.time });
      if (e.kind === "info") add.push({ key: `info-${e.card}`, title: "Card details", detail: e.card, link: e.link, linkText: "Key facts" });
      if (e.kind === "live_application" && e.status === "submitted") add.push({ key: `sub-${e.id}`, title: "Application submitted", detail: `Reference ${e.id}`, link: `/apply/${e.id}`, linkText: "View" });
    }
    if (add.length) setFollowUps((f) => [...f.filter((x) => !add.some((a) => a.key === x.key)), ...add]);
  };

  const respond = useCallback(
    async (message: string, myTurn: number, timing: { t0: number; stt?: number; sttServer?: number; audio?: number; merged?: boolean; typed?: boolean; previousText?: string }) => {
      setS("thinking");
      const sentAt = Date.now();
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId: callIdRef.current, message, currentLanguage: curLangRef.current, mergeWithPrevious: !!timing.merged, previousText: timing.previousText }),
      });
      const data = await r.json().catch(() => ({ error: "Bad response" }));
      const llm = Date.now() - sentAt;
      if (myTurn !== turnIdRef.current) return;
      if (!r.ok) {
        replyStartedRef.current = true;
        setS(vadRef.current ? "listening" : "idle");
        if (vadRef.current) askToRepeat("trouble");
        else setError(data.error ?? "Riya is unavailable right now. Please try again.");
        return;
      }
      // Show the customer's words as stored (restricted numbers masked) now; Riya's words and links
      // appear when her voice starts (see speak).
      setTurns((ts) => {
        const copy = [...ts];
        for (let i = copy.length - 1; i >= 0; i--)
          if (copy[i].role === "user") {
            copy[i] = { role: "user", content: data.userText ?? copy[i].content };
            break;
          }
        return copy;
      });
      const revealReply = () => {
        setTurns((ts) => [...ts, { role: "assistant", content: data.reply }, ...linkTurns((data.events ?? []) as ToolEvent[])]);
        if (data.events?.length) addFollowUps(data.events);
      };
      if ((data.newCompliance as ComplianceEvent[] | undefined)?.some((e) => e.rule === "no_sensitive_data" && /Customer started sharing/.test(e.detail))) {
        setNotice("For your safety, we removed the number you shared from the record. Please never share PAN, Aadhaar, OTP, CVV or card numbers on a call.");
        setTimeout(() => setNotice(null), 12000);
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
      await speak(data.reply, myTurn, { ...timing, llm }, revealReply);
      if (data.ended && myTurn === turnIdRef.current) await endCall();
    },
    [speak, endCall],
  );

  const startCall = useCallback(
    async (withMic: boolean) => {
      setError(null);
      setEnded(false);
      setLiveApp(null);
      setFollowUps([]);
      setTextMode(!withMic);
      endingRef.current = false;
      setS("loading");
      try {
        const setUpMic = async () => {
          if (!withMic) return;
          const vadMod = await ensureVad();
          vadModRef.current = vadMod;
          const micVad = await vadMod.MicVAD.new({
            model: "v5",
            baseAssetPath: "/vad/",
            onnxWASMBasePath: "/vad/",
            positiveSpeechThreshold: 0.65,
            negativeSpeechThreshold: 0.4,
            minSpeechMs: 350,
            // How long a pause must last before Riya treats it as the end of your turn.
            // Long enough that a short pause mid-sentence does not cut you off.
            redemptionMs: 800,
            preSpeechPadMs: 300,
            getStream: () =>
              navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),
            onSpeechRealStart: () => {
              if (mutedRef.current) return;
              clearStillTimer();
              fillerAudioRef.current?.pause();
              // Lower Riya's voice straight away; stop it only once we know this was the customer
              // speaking and not the speakers echoing her.
              bargedRef.current = statusRef.current === "speaking";
              if (bargedRef.current) duck(true);
            },
            onSpeechEnd: (audio: Float32Array) => {
              speechEndAtRef.current = Date.now();
              void handleUtteranceRef.current?.(audio);
            },
          });
          vadRef.current = micVad;
        };
        const micReady = setUpMic();
        micReady.catch(() => {}); // handled where it is awaited below
        // Start the call on the server while voice detection and the microphone get ready.
        const started = fetch("/api/call/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visitorId: visitorId(), language: prefLangRef.current, hour: new Date().getHours(), interestCard, callbackId: callbackIdRef.current ?? callbackId, answered: answeredRef.current }),
        }).then(async (r) => ({ ok: r.ok, d: await r.json() }));
        const { ok, d } = await started;
        if (!ok) throw new Error(d.error ?? "Could not start the call");
        // Ask for the greeting's voice now, so it is ready by the time the microphone is.
        prepareAudio(d.greeting, prefLangRef.current);
        await micReady;
        callIdRef.current = d.callId;
        if (withMic) preloadFillers(prefLangRef.current);
        if (d.returningName) setWho({ name: d.returningName });
        setTurns([]);
        setCallbackNote(null);
        curLangRef.current = prefLangRef.current;
        vadRef.current?.start();
        const myTurn = ++turnIdRef.current;
        await speak(d.greeting, myTurn, undefined, () => setTurns((ts) => [{ role: "assistant", content: d.greeting }, ...ts]));
        return true;
      } catch (e) {
        setError((e as Error).name === "NotAllowedError" ? "Microphone permission was blocked. Allow it in your browser and try again, or type below." : (e as Error).message);
        setS("error");
        return false;
      }
    },
    [interestCard, callbackId, speak],
  );
  startCallRef.current = startCall;

  // Mark the page as "on a call" so the incoming-call alert stays quiet, and answer a ring on this page.
  useEffect(() => {
    (window as unknown as { __riyaLive?: boolean }).__riyaLive = !["idle", "ended", "error"].includes(status);
  }, [status]);
  useEffect(() => {
    const onAnswer = (e: Event) => {
      const id = (e as CustomEvent<{ callbackId: string }>).detail?.callbackId;
      if (!id || !["idle", "ended", "error"].includes(statusRef.current)) return;
      callbackIdRef.current = id;
      answeredRef.current = true;
      setCallbackId(id);
      void startCallRef.current?.(true);
    };
    window.addEventListener("riya-answer", onAnswer);
    return () => window.removeEventListener("riya-answer", onAnswer);
  }, []);

  // Transcription starts as soon as each utterance ends, but results are handled strictly in the
  // order they were spoken, so a sentence split by a pause is never lost or reordered.
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const handleUtterance = useCallback(
    async (audio: Float32Array) => {
      const vadMod = vadModRef.current;
      if (!vadMod || mutedRef.current || statusRef.current === "ended") return;
      const barged = bargedRef.current;
      bargedRef.current = false;
      if (audio.length < 16000 * 0.35) {
        if (barged) duck(false);
        return;
      }
      const t0 = speechEndAtRef.current || Date.now();
      const loudness = rms(audio);
      // Let the customer know they were heard, and if the reply is slow, say "one moment" instead of silence.
      if (!barged && statusRef.current === "listening") {
        earcon();
        replyStartedRef.current = false;
        clearFillerTimer();
        fillerTimerRef.current = setTimeout(() => {
          if (!replyStartedRef.current && statusRef.current !== "ended" && statusRef.current !== "speaking") void sayFiller("thinking");
        }, FILLER_AFTER_MS);
      }
      if (!barged) setHearing((n) => n + 1);
      const form = new FormData();
      form.append("audio", new Blob([vadMod.utils.encodeWAV(audio)], { type: "audio/wav" }), "utterance.wav");
      const sttStart = Date.now();
      const sttResult = fetch("/api/stt", { method: "POST", body: form })
        .then(async (r) => ({ ok: r.ok, data: await r.json(), stt: Date.now() - sttStart }))
        .catch((e) => ({ ok: false, data: { error: (e as Error).message }, stt: Date.now() - sttStart }));

      chainRef.current = chainRef.current.then(async () => {
        const { ok, data, stt } = await sttResult;
        if (!barged) setHearing((n) => Math.max(0, n - 1));
        if (statusRef.current === "ended") return;
        if (!ok) {
          if (barged) duck(false);
          replyStartedRef.current = true;
          if (!barged) askToRepeat("trouble");
          return;
        }
        const transcript = String(data.transcript ?? "").trim();
        // The microphone picked up Riya's own voice (or one of her short fillers): ignore it.
        if (transcript && ((barged && echoScore(transcript, lastReplyRef.current) >= 0.6) || echoScore(transcript, ALL_FILLER_TEXT) >= 0.6)) {
          if (barged) duck(false);
          return;
        }
        // Sound but no words: too quiet or unclear. Ask once to repeat rather than staying silent.
        if (!transcript) {
          if (barged) duck(false);
          replyStartedRef.current = true;
          if (!barged && audio.length > 16000 * 0.6) askToRepeat(loudness < QUIET_RMS ? "quiet" : "repeat");
          else armStillTimer();
          return;
        }
        // If the previous thing the customer said has not been answered aloud yet and they carried
        // on within a few seconds, treat both as one sentence (they had only paused).
        const prev = pendingRef.current;
        const merged = !!prev && !prev.heard && t0 - prev.endAt < 6000;
        const myTurn = ++turnIdRef.current;
        stopAudio();
        setS("thinking");
        setError(null);
        const detected = data.language && SUPPORTED.has(data.language) ? data.language : undefined;
        curLangRef.current = detected ?? languageOfText(transcript, prefLangRef.current);
        let done!: () => void;
        const finished = new Promise<void>((res) => (done = res));
        const text = merged ? `${prev!.text} ${transcript}` : transcript;
        pendingRef.current = { text, endAt: t0, turn: myTurn, heard: false, done: finished };
        setTurns((ts) => {
          const copy = [...ts];
          if (merged) {
            while (copy[copy.length - 1]?.role === "link") copy.pop();
            if (copy[copy.length - 1]?.role === "assistant" && copy[copy.length - 2]?.role === "user") copy.splice(copy.length - 2, 2);
            else if (copy[copy.length - 1]?.role === "user") copy.pop();
          }
          return [...copy, { role: "user", content: text }];
        });
        // Not awaited, so the next utterance can be handled (and merged) while this one is answered.
        void (async () => {
          try {
            if (merged) await prev!.done; // the earlier request must finish before the server replaces it
            if (myTurn !== turnIdRef.current) return;
            await respond(transcript, myTurn, { t0, stt, sttServer: typeof data.ms === "number" ? data.ms : undefined, audio: Math.round((audio.length / 16000) * 1000), merged, previousText: merged ? prev!.text : undefined });
          } catch (e) {
            if (myTurn === turnIdRef.current) {
              setError((e as Error).message);
              setS(vadRef.current ? "listening" : "idle");
            }
          } finally {
            done();
          }
        })();
      });
    },
    [respond],
  );
  const handleUtteranceRef = useRef(handleUtterance);
  handleUtteranceRef.current = handleUtterance;

  const sendText = async (content: string) => {
    if (statusRef.current === "ended" || !callIdRef.current || endingRef.current) {
      const ok = await startCall(false);
      if (!ok) return;
    }
    const myTurn = ++turnIdRef.current;
    stopAudio();
    setError(null);
    curLangRef.current = languageOfText(content, prefLangRef.current);
    setTurns((ts) => [...ts, { role: "user", content }]);
    pendingRef.current = null;
    await respond(content, myTurn, { t0: Date.now(), typed: true });
  };

  const toggleMute = () => {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
  };

  const live = !["idle", "error", "ended"].includes(status);
  const cardName = CARDS.find((c) => c.id === interestCard)?.name;

  return (
    <main className="wrap">
      <header className="top">
        <a className="back" href="/">← Aakash Bank home</a>
        <div className="brand"><Logo size={26} /> <span className="pill">Demo · fictional bank</span></div>
        <h1>Find the right credit card in 2 minutes</h1>
        <p className="sub">Tell Riya how you spend. She&apos;ll suggest a card that fits, explain every fee upfront, and can apply with you right on this call.</p>
        <ul className="trust">
          <li>🤖 Riya is an AI assistant, not a human</li>
          <li>🔒 Never asks for PAN, Aadhaar, OTP or CVV</li>
          <li>🎙 Calls are recorded for quality</li>
          <li>👤 Ask for a person any time</li>
        </ul>
        {cardName && <div className="interest">You came from: <b>{cardName}</b></div>}
        {callbackNote && <div className="interest">{callbackNote}</div>}
      </header>

      <section className="grid">
        <div className="panel call">
          {!live && <div className="speakin muted small">Speak in</div>}
          <div className="langs" role="radiogroup" aria-label="Call language">
            {LANGUAGES.map((l) => (
              <button key={l.code} role="radio" aria-checked={lang === l.code} className={`lang ${lang === l.code ? "on" : ""}`} onClick={() => chooseLang(l.code)} disabled={live} title={l.english}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="muted small center">{live ? "Mix languages freely: Riya follows you." : "Mix languages freely: Riya follows you."}</p>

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
              <div className="startbox">
                <button className="btn primary big" onClick={() => startCall(true)}>🎙 {status === "ended" ? "Start a new call" : "Start talking"}</button>
                <button className="link small" onClick={() => document.querySelector<HTMLInputElement>(".typebox input")?.focus()}>or type instead</button>
              </div>
            )}
          </div>
          {error && <div className="error">{error}</div>}
          {notice && <div className="flash">🔒 {notice}</div>}

          <div className="transcript" ref={scrollRef}>
            {turns.length === 0 && (
              <ol className="howto">
                <li><b>Tell Riya how you spend</b><span>Shopping, travel, fuel, bills: in your own words and language.</span></li>
                <li><b>Get one card that fits</b><span>With its benefits, fees and fee waiver explained upfront.</span></li>
                <li><b>Apply on the call</b><span>Riya fills a short form with you. Nothing to pay now.</span></li>
              </ol>
            )}
            {turns.map((t, i) =>
              t.role === "link" ? (
                <a key={i} className="linkcard" href={t.url} target="_blank" rel="noopener">
                  <span className="lc-icon">🔗</span>
                  <span>
                    <b>{t.content}</b>
                    <small>{t.note}</small>
                  </span>
                  <span className="lc-open">Open →</span>
                </a>
              ) : (
                <div key={i} className={`bubble ${t.role}`}>
                  <span className="who">{t.role === "user" ? "You" : "Riya (AI)"}</span>
                  {t.content}
                </div>
              ),
            )}
            {hearing > 0 && (
              <div className="bubble user pending" aria-live="polite">
                <span className="who">You</span>
                <span className="dots">…</span>
              </div>
            )}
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
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Prefer typing? Type your message…" />
            <button className="btn" type="submit">Send</button>
          </form>

          {ended && (
            <div className="panel summary">
              <h3>Thank you for calling Aakash Bank</h3>
              {(() => {
                const primary = liveApp && !liveApp.kycVerified && liveApp.status === "submitted"
                  ? { href: `/apply/${liveApp.id}`, text: "Complete your identity check (1 minute)" }
                  : followUps.find((f) => f.link && (f.key.startsWith("app-") || f.key.startsWith("pay-")));
                if (!primary) return null;
                const href = "href" in primary ? primary.href : primary.link!;
                const label = "text" in primary ? primary.text : primary.key.startsWith("pay-") ? "Fund your deposit securely" : "Finish your application";
                return <a className="btn primary big nextcta" href={href} target="_blank">{label} →</a>;
              })()}
              {followUps.length ? <p>Here is what happens next:</p> : <p>We hope Riya was helpful. You can call again any time.</p>}
              {followUps.length > 0 && (
                <ul className="plain">
                  {followUps.map((f) => (
                    <li key={f.key}>
                      <b>{f.title}</b>{f.detail ? ` · ${f.detail}` : ""} {f.link && <a href={f.link} target="_blank">{f.linkText ?? "Open"} →</a>}
                    </li>
                  ))}
                </ul>
              )}
              <p className="small">Riya is here 24/7. To speak to a person, call {CONTACT.phone} ({CONTACT.hours}) or see our <a href="/help">credit card FAQs</a>.</p>
            </div>
          )}
        </div>

        <aside className="side">
          {liveApp && (
            <div className={`panel liveapp ${liveApp.status}`}>
              <div className="la-head">
                <h3>Your application · {liveApp.card.replace("Aakash ", "")}</h3>
                <span className={`badge ${liveApp.status === "submitted" ? "good" : "warn"}`}>
                  {liveApp.status === "submitted" ? "Submitted" : "Riya is filling this in"}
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
              {(liveApp as Application & { decision?: { outcome: string; limit?: number; offerCard?: string } }).decision && (
                <p className="la-decision">
                  {(() => {
                    const d = (liveApp as Application & { decision: { outcome: string; limit?: number; offerCard?: string } }).decision;
                    if (d.outcome === "approved") return <>🎉 <b>Approved</b> with a credit limit of ₹{(d.limit ?? 0).toLocaleString("en-IN")}. Your card is on its way.</>;
                    if (d.outcome === "referred") return <><b>Under review</b> by our credit team. We&apos;ll message you within 2 working days.</>;
                    if (d.outcome === "counter_offer") return <>You qualify for the <b>{d.offerCard}</b> instead. <a href={`/apply/${liveApp.id}`} target="_blank">See and decide</a></>;
                    return <>We can&apos;t approve this card at present. <a href={`/apply/${liveApp.id}`} target="_blank">See the reasons</a></>;
                  })()}
                </p>
              )}
              <p className="muted small">
                Reference {liveApp.id}
                {liveApp.status === "submitted" ? " · submitted with your recorded consent." : " · just say any correction and Riya will update it."}{" "}
                <a href={`/apply/${liveApp.id}`} target="_blank">Open form</a>
              </p>
            </div>
          )}

          {followUps.length > 0 && (
            <div className="panel">
              <h3>Sent to you</h3>
              <ul className="activity">
                {followUps.map((f) => (
                  <li key={f.key}>
                    <b>{f.title}</b>{f.detail ? ` · ${f.detail}` : ""} {f.link && <a href={f.link} target="_blank">{f.linkText ?? "Open"}</a>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!liveApp && (
            <div className="panel">
              <h3>{turns.length ? "You could say" : "Not sure what to say? Try"}</h3>
              <ul className="suggest">
                {(turns.length > 2 ? ["I'd like to apply now on this call.", "What are the fees?", "Can you call me back later?"] : SUGGESTIONS.slice(0, 4)).map((x) => (
                  <li key={x}><button className="link" onClick={() => void sendText(x)}>{x}</button></li>
                ))}
              </ul>
            </div>
          )}

          <p className="muted small">
            Riya: 24/7 · <a href="/help">Credit card FAQs</a> · Customer care {CONTACT.phone} ({CONTACT.hours})
          </p>
          <p className="muted small">Demo only: Aakash Bank and its cards are fictional. Please don&apos;t share real personal details.</p>
        </aside>
      </section>
    </main>
  );
}
