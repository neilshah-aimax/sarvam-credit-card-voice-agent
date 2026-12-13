import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { RING_MS, tickCallbacks } from "@/lib/callbacks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Simulated outbound call. The customer's open Aakash Bank page asks every few seconds whether the bank
// is calling. The callback loop (lib/callbacks.ts) decides when to dial: staff "Call now", or a booked
// callback that has fallen due, with retries. In production this would be a real phone call.

type Ring = { callbackId: string; topic: string; at: number; attempt?: number };

export async function GET(req: NextRequest) {
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  // Any open customer page keeps the loop turning, every 15 seconds at most.
  await tickCallbacks(`${proto}://${req.headers.get("host")}`).catch(() => []);

  const visitorId = (req.nextUrl.searchParams.get("visitorId") ?? "").slice(0, 64);
  if (!visitorId) return NextResponse.json({ ring: null });
  const customer = await db.findCustomerByVisitor(visitorId);
  if (!customer) return NextResponse.json({ ring: null });

  const flag = await db.getFlag(`ring:${customer.id}`);
  if (!flag) return NextResponse.json({ ring: null });
  const r = JSON.parse(flag) as Ring;
  const off = await db.getFlag(`ringoff:${r.callbackId}:${r.attempt ?? 0}`);
  if (Date.now() - r.at >= RING_MS || off) return NextResponse.json({ ring: null });

  // Record that this attempt actually reached the customer's page.
  const cb = await db.getCallback(r.callbackId);
  const attempt = cb?.attempts?.[(r.attempt ?? 0) - 1];
  if (cb && attempt && !attempt.reached) {
    attempt.reached = true;
    await db.saveCallback(cb);
  }
  return NextResponse.json({ ring: { callbackId: r.callbackId, topic: r.topic, attempt: r.attempt ?? 0, reason: r.attempt ? "booked" : "now" } });
}

// The customer declined, or let it ring out: stop ringing this attempt.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { visitorId?: string; callbackId?: string; action?: string; attempt?: number };
  const customer = body.visitorId ? await db.findCustomerByVisitor(body.visitorId.slice(0, 64)) : null;
  const cb = body.callbackId ? await db.getCallback(body.callbackId) : null;
  if (!customer || !cb || cb.customerId !== customer.id) return NextResponse.json({ ok: false }, { status: 404 });
  const attempt = Number(body.attempt ?? 0);
  await db.setFlag(`ringoff:${cb.id}:${attempt}`, body.action === "missed" ? "missed" : "declined");
  return NextResponse.json({ ok: true });
}
