import { NextRequest, NextResponse } from "next/server";
import { pendingItems, sendReminder } from "@/lib/nudges";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Staff: send the next reminder for one item now (timing rules skipped; opt-outs still respected).
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const item = (await pendingItems()).find((p) => p.id === id);
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  if (item) await sendReminder(item, `${proto}://${req.headers.get("host")}`, true);
  return NextResponse.redirect(new URL("/followups", req.url), 303);
}
