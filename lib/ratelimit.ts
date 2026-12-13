// The public endpoints spend money on Sarvam (speech, voice, model). Limit how much one visitor can
// use, so a shared demo link can't run up the bill or be used as a free text-to-speech service.

import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { hit } from "./store.ts";

/** A token only the server knows, so the staff test suite (which calls these endpoints itself) isn't limited. */
export function internalToken() {
  return createHash("sha256").update(`riya-internal:${process.env.SARVAM_API_KEY ?? ""}`).digest("hex").slice(0, 32);
}

const LIMITS = {
  chat: { per: 600, max: 120 }, // turns per 10 minutes per IP (a real call is ~20)
  stt: { per: 600, max: 160 },
  tts: { per: 600, max: 400 }, // a reply is split into several sentences
  start: { per: 3600, max: 40 }, // calls started per hour per IP
};

export async function limited(req: NextRequest, bucket: keyof typeof LIMITS): Promise<NextResponse | null> {
  if (req.headers.get("x-riya-internal") === internalToken()) return null;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const l = LIMITS[bucket];
  try {
    const n = await hit(`${bucket}:${ip}`, l.per);
    if (n > l.max) return NextResponse.json({ error: "Too many requests. Please wait a few minutes and try again." }, { status: 429 });
  } catch {
    /* never block a customer because the counter is unavailable */
  }
  return null;
}
