import { NextRequest, NextResponse } from "next/server";
import { addJourney, db } from "@/lib/store";
import { staffDecision } from "@/lib/underwriting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Staff-only (passcode-protected): a credit officer decides a referred application, or operations marks
// a card as delivered.
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const action = String(form?.get("action") ?? "");
  const note = String(form?.get("note") ?? "").slice(0, 300);
  const app = await db.getApplication(id);
  const base = `${req.headers.get("x-forwarded-proto") ?? "https"}://${req.headers.get("host")}`;
  if (app) {
    if ((action === "approve" || action === "decline") && app.decision?.outcome === "referred")
      await staffDecision(app, action === "approve" ? "approved" : "declined", note || (action === "approve" ? "Approved after review" : "Declined after review"), base);
    else if (action === "delivered" && app.issue && app.issue.status === "dispatched") {
      app.issue.status = "delivered";
      app.issue.deliveredAt = new Date().toISOString();
      addJourney(app, "card_delivered", "courier confirmed (simulated)");
      await db.saveApplication(app);
    }
  }
  return NextResponse.redirect(new URL("/decisions", req.url), 303);
}
