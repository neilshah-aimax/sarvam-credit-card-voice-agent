import { NextRequest, NextResponse } from "next/server";
import { dispatchDueCallbacks } from "@/lib/callbacks";
import { runDueReminders } from "@/lib/nudges";
import { closeUnactivatedCards } from "@/lib/underwriting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Called every few minutes by the scheduler (GitHub Actions) and whenever staff pages load.
// If CRON_SECRET is set, the caller must send it as a Bearer token.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const base = `${proto}://${req.headers.get("host")}`;
  const sent = await dispatchDueCallbacks(base);
  const reminders = await runDueReminders(base);
  await closeUnactivatedCards();
  return NextResponse.json({ ok: true, reminded: sent, reminders });
}
