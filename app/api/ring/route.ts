import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { canCallNow } from "@/lib/callbacks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Simulated outbound call. The customer's open Aakash Bank page asks every few seconds whether the bank
// is calling. It rings when staff press "Call now", or when a booked callback falls due (and calling
// is allowed at that moment). In production this would be a real phone call from a 1600-series number.

type Ring = { callbackId: string; topic: string; at: number };

export async function GET(req: NextRequest) {
  const visitorId = (req.nextUrl.searchParams.get("visitorId") ?? "").slice(0, 64);
  if (!visitorId) return NextResponse.json({ ring: null });
  const customer = await db.findCustomerByVisitor(visitorId);
  if (!customer) return NextResponse.json({ ring: null });
  const now = Date.now();

  const flag = await db.getFlag(`ring:${customer.id}`);
  if (flag) {
    const r = JSON.parse(flag) as Ring;
    if (now - r.at < 60_000 && !(await db.getFlag(`ringoff:${r.callbackId}`)))
      return NextResponse.json({ ring: { callbackId: r.callbackId, topic: r.topic, reason: "now" } });
  }
  // A booked callback that is due now (up to 20 minutes late), if calling is allowed at this moment.
  const due = (await db.listCallbacks()).find(
    (b) =>
      b.customerId === customer.id &&
      (b.status === "scheduled" || b.status === "reminder_sent") &&
      Date.parse(b.dueAt) <= now &&
      now - Date.parse(b.dueAt) < 20 * 60_000,
  );
  if (due && canCallNow(new Date(now), due).ok && !(await db.getFlag(`ringoff:${due.id}`)))
    return NextResponse.json({ ring: { callbackId: due.id, topic: due.topic, reason: "booked" } });
  return NextResponse.json({ ring: null });
}

// The customer declined or missed the call: stop ringing.
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { visitorId?: string; callbackId?: string; action?: string };
  const customer = body.visitorId ? await db.findCustomerByVisitor(body.visitorId.slice(0, 64)) : null;
  const cb = body.callbackId ? await db.getCallback(body.callbackId) : null;
  if (!customer || !cb || cb.customerId !== customer.id) return NextResponse.json({ ok: false }, { status: 404 });
  await db.setFlag(`ringoff:${cb.id}`, body.action === "missed" ? "missed" : "declined");
  return NextResponse.json({ ok: true });
}
