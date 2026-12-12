import { NextRequest, NextResponse } from "next/server";
import { addJourney, db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Journey steps reported by the application and payment pages. Only these steps are accepted.
const APP_STEPS = new Set(["page_viewed", "form_started"]);
const PAY_STEPS = new Set(["page_viewed", "method_selected"]);

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { type?: string; id?: string; step?: string; detail?: string };
  const detail = b.detail ? String(b.detail).slice(0, 40) : undefined;
  if (b.type === "app" && b.id && APP_STEPS.has(String(b.step))) {
    const app = await db.getApplication(b.id);
    if (app && addJourney(app, String(b.step), detail)) await db.saveApplication(app);
    return NextResponse.json({ ok: true });
  }
  if (b.type === "pay" && b.id && PAY_STEPS.has(String(b.step))) {
    const pay = await db.getPayment(b.id);
    if (pay && addJourney(pay, String(b.step), detail)) await db.savePayment(pay);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false }, { status: 400 });
}
