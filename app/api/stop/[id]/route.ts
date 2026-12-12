import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Opt out of reminders, from the link at the end of every message. Takes effect immediately.
export async function POST(_: NextRequest, { params }: { params: { id: string } }) {
  const msg = await db.getMessage(params.id);
  const c = msg ? await db.getCustomer(msg.customerId) : null;
  if (!c) return NextResponse.json({ error: "Not found" }, { status: 404 });
  c.profile.reminders_opt_out = new Date().toISOString();
  c.flags = Array.from(new Set([...(c.flags ?? []), "Opted out of reminders"]));
  await db.saveCustomer(c);
  return NextResponse.json({ ok: true });
}
