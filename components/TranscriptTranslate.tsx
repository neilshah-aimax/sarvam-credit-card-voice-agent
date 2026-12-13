"use client";

import { useState } from "react";
import { TRANSLATE_LANGS } from "@/lib/translate";

type Turn = { role: string; content: string; at?: string };

/** The call transcript, with a control to read it in any supported language for QA review. */
export function TranscriptTranslate({ callId, turns, customerName, callLang }: { callId: string; turns: Turn[]; customerName: string; callLang: string }) {
  const [target, setTarget] = useState(callLang === "en-IN" ? "hi-IN" : "en-IN");
  const [shown, setShown] = useState<{ lang: string; turns: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const translate = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ callId, target }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Translation failed");
      setShown({ lang: target, turns: d.turns });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Translation failed");
    } finally {
      setBusy(false);
    }
  };

  const label = (c: string) => TRANSLATE_LANGS.find((l) => l.code === c)?.label ?? c;
  return (
    <>
      <div className="translatebar">
        <label className="small muted">
          Read in{" "}
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {TRANSLATE_LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
        <button className="btn tiny" disabled={busy} onClick={() => void translate()}>{busy ? "Translating…" : "Translate"}</button>
        {shown && <button className="btn tiny" onClick={() => setShown(null)}>Show original</button>}
        {error && <span className="small bad">{error}</span>}
      </div>
      {shown && <p className="muted small">Machine translation into {label(shown.lang)} by Sarvam, for review only. The original transcript is the record.</p>}
      <div className="transcript tall">
        {turns.map((t, i) => (
          <div key={i} className={`bubble ${t.role}`}>
            <span className="who">{t.role === "user" ? customerName : "Riya (AI)"} · {t.at ? new Date(t.at).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }) : ""}</span>
            {shown ? shown.turns[i] : t.content}
            {shown && shown.turns[i] !== t.content && <span className="orig small muted">{t.content}</span>}
          </div>
        ))}
      </div>
    </>
  );
}
