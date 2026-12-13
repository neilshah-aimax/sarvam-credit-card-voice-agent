import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { complianceState, feesMentioned } from "@/lib/compliance";
import { remediate } from "@/lib/remediation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Staff-only (protected by the staff passcode when set). Polled by the live monitor every 2 seconds.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const call = await db.getCall(params.id);
  if (!call) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [customer, metrics, application] = await Promise.all([
    db.getCustomer(call.customerId),
    db.getMetrics(call.id),
    call.applicationId ? db.getApplication(call.applicationId) : Promise.resolve(null),
  ]);
  const opts = {
    consentGiven: Boolean(customer?.profile.contact_consent),
    feesDisclosed: call.transcript.some((t) => t.role === "assistant" && feesMentioned(t.content)),
    applicationCreated: Boolean(call.applicationId) || call.toolLog.some((l) => l.startsWith("create_application")),
    ended: Boolean(call.endedAt),
    humanRequested: call.toolLog.some((l) => l.startsWith("human_requested")),
    humanOffered: call.toolLog.some((l) => l === "human_requested(offered=true)"),
  };
  let state = complianceState(call.transcript, { events: call.compliance, ...opts });
  // A finished call with a miss not yet put right (for example, one that ended before fixes existed): fix it now, once.
  if (call.endedAt && customer && Object.values(state).includes("alert") && call.transcript.some((t) => t.role === "user")) {
    const done = await remediate(call, customer, state, req.nextUrl.origin).catch(() => []);
    if (done.length) {
      await db.saveCall(call);
      state = complianceState(call.transcript, { events: call.compliance, ...opts });
    }
  }
  return NextResponse.json({
    call: { id: call.id, startedAt: call.startedAt, endedAt: call.endedAt, language: call.language, city: call.city, transcript: call.transcript, compliance: call.compliance, toolLog: call.toolLog, analytics: call.analytics, callbackId: call.callbackId, identity: call.identity, review: call.review },
    customer: customer ? { id: customer.id, name: customer.name, stage: customer.stage, mobile: customer.mobile ? customer.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : undefined } : null,
    state,
    metrics,
    application,
  });
}
