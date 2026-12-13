"use client";

// Simulated incoming call from Aakash Bank. Any open customer page checks every few seconds whether the
// bank is calling (staff pressed "Call now", or a booked callback is due), then rings with a ringtone.
// Answering opens the call with Riya, who already has the context of the earlier conversation.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

const STAFF = ["/console", "/monitor", "/crm", "/calls", "/analytics", "/callbacks", "/followups", "/decisions", "/inbox", "/staff-login"];

type Ring = { callbackId: string; topic: string; reason: string; attempt?: number };

function visitorId() {
  try {
    return localStorage.getItem("aakash_visitor") ?? "";
  } catch {
    return "";
  }
}

/** Indian-style double ring (400 + 450 Hz), repeated until stopped. */
function startRingtone() {
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  try {
    ctx = new AudioContext();
    const c = ctx;
    const burst = (t: number) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.setValueAtTime(0.12, t + 0.38);
      g.gain.linearRampToValueAtTime(0, t + 0.4);
      g.connect(c.destination);
      for (const f of [400, 450]) {
        const o = c.createOscillator();
        o.frequency.value = f;
        o.connect(g);
        o.start(t);
        o.stop(t + 0.41);
      }
    };
    const ring = () => {
      const t = c.currentTime + 0.05;
      burst(t);
      burst(t + 0.6);
    };
    void c.resume().catch(() => {});
    ring();
    timer = setInterval(ring, 3000);
  } catch {
    /* sound not available: the visual alert still shows */
  }
  return () => {
    if (timer) clearInterval(timer);
    void ctx?.close().catch(() => {});
  };
}

export function IncomingCall() {
  const path = usePathname() ?? "/";
  const [ring, setRing] = useState<Ring | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const shownRef = useRef<string | null>(null);
  const staff = STAFF.some((p) => path.startsWith(p));

  useEffect(() => {
    if (staff) return;
    let alive = true;
    const poll = async () => {
      if (document.hidden && !ring) return;
      const v = visitorId();
      if (!v || (window as unknown as { __riyaLive?: boolean }).__riyaLive) return;
      try {
        const d = await (await fetch(`/api/ring?visitorId=${encodeURIComponent(v)}`, { cache: "no-store" })).json();
        if (!alive) return;
        const key = d.ring ? `${d.ring.callbackId}:${d.ring.attempt ?? 0}` : "";
        if (d.ring && shownRef.current !== key) {
          shownRef.current = key;
          setRing(d.ring);
        }
      } catch {
        /* try again next time */
      }
    };
    void poll();
    const t = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [staff, ring]);

  useEffect(() => {
    if (!ring) return;
    stopRef.current = startRingtone();
    const title = document.title;
    let flip = false;
    const blink = setInterval(() => {
      flip = !flip;
      document.title = flip ? "📞 Aakash Bank is calling…" : title;
    }, 1000);
    // Unanswered after 45 seconds: a missed call.
    const miss = setTimeout(() => close("missed"), 45000);
    return () => {
      stopRef.current?.();
      clearInterval(blink);
      clearTimeout(miss);
      document.title = title;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ring]);

  const close = (action: "declined" | "missed") => {
    if (ring) void fetch("/api/ring", { method: "POST", body: JSON.stringify({ visitorId: visitorId(), callbackId: ring.callbackId, attempt: ring.attempt ?? 0, action }) }).catch(() => {});
    setRing(null);
  };

  const answer = () => {
    if (!ring) return;
    const id = ring.callbackId;
    setRing(null);
    if (path === "/talk") window.dispatchEvent(new CustomEvent("riya-answer", { detail: { callbackId: id } }));
    else window.location.href = `/talk?callback=${id}&answer=1`;
  };

  if (!ring) return null;
  return (
    <div className="incoming" role="alertdialog" aria-label="Incoming call from Aakash Bank">
      <div className="incoming-card">
        <div className="incoming-avatar" aria-hidden>
          <span>R</span>
        </div>
        <div className="incoming-text">
          <b>Aakash Bank is calling</b>
          <span>Riya, AI assistant{ring.topic ? ` · about ${ring.topic}` : ""}</span>
          <small>{ring.reason === "booked" ? "The callback you booked" : "Follow-up on your enquiry"}</small>
        </div>
        <div className="incoming-actions">
          <button className="btn danger" onClick={() => close("declined")}>Decline</button>
          <button className="btn accept" onClick={answer}>Answer</button>
        </div>
      </div>
    </div>
  );
}
