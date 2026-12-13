import { NextRequest, NextResponse } from "next/server";
import { db, type TurnMetrics } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The browser reports each turn's timings here (fire and forget), so staff can see them in the live monitor.
export async function POST(req: NextRequest) {
  try {
    const body = JSON.parse((await req.text()) || "{}") as { callId?: string; m?: TurnMetrics };
    const call = body.callId ? await db.getCall(body.callId) : null;
    if (!call || !body.m) return NextResponse.json({ ok: false }, { status: 404 });
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 600000 ? Math.round(v) : undefined);
    const m = body.m;
    // Stored under its own key so it never races with the chat route writing the call record.
    await db.addMetrics(call.id, { at: new Date().toISOString(), stt: num(m.stt), sttServer: num(m.sttServer), audio: num(m.audio), llm: num(m.llm), ttsFirst: num(m.ttsFirst), total: num(m.total), lang: String(m.lang ?? "").slice(0, 8), merged: !!m.merged, typed: !!m.typed, outcome: (["played", "greeting", "voice_failed", "interrupted"] as const).find((o) => o === m.outcome) });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
