import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { remind } from "@/lib/callbacks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Customer-facing: only what the talk page needs to show "your scheduled callback". No personal data.
export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const cb = await db.getCallback(params.id);
  if (!cb) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const customer = await db.getCustomer(cb.customerId);
  return NextResponse.json({ callback: { id: cb.id, topic: cb.topic, language: customer?.language ?? cb.language, dueAt: cb.dueAt, status: cb.status } });
}

// Staff actions from the callbacks page: send the reminder now, or cancel.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const cb = await db.getCallback(params.id);
  if (!cb) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const action = String(form?.get("action") ?? "");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  if (action === "remind") await remind(cb, `${proto}://${req.headers.get("host")}`);
  else if (action === "cancel") {
    cb.status = "cancelled";
    await db.saveCallback(cb);
  }
  return NextResponse.redirect(new URL("/callbacks", req.url), 303);
}
