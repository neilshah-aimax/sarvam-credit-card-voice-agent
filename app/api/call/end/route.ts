import { NextRequest, NextResponse } from "next/server";
import { analyseCall } from "@/lib/analytics";
import { complianceState, event } from "@/lib/compliance";
import { advanceStage, db } from "@/lib/store";
import { remediate } from "@/lib/remediation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

// Called when a call ends (End call button, Riya closing the call, or the tab closing).
export async function POST(req: NextRequest) {
  try {
    const text = await req.text(); // also accepts navigator.sendBeacon payloads
    const { callId } = JSON.parse(text || "{}") as { callId?: string };
    const call = callId ? await db.getCall(callId) : null;
    if (!call) return NextResponse.json({ error: "Call not found" }, { status: 404 });
    if (call.endedAt && call.analytics) return NextResponse.json({ analytics: call.analytics });
    const customer = await db.getCustomer(call.customerId);
    if (!customer) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

    call.endedAt = new Date().toISOString();
    const appCreated = call.toolLog.some((l) => /^(start_application|create_application|submit_application)\(/.test(l));
    const human = call.toolLog.filter((l) => l.startsWith("human_requested("));
    const state = complianceState(call.transcript, {
      events: call.compliance,
      // Consent to save details is pending (not missed) if nothing was saved; fees are judged from what Riya said.
      consentGiven: Boolean(customer.profile.contact_consent) || !customer.mobile,
      feesDisclosed: false,
      applicationCreated: appCreated,
      ended: true,
      humanRequested: human.length > 0,
      humanOffered: human.some((l) => l.includes("offered=true")),
    });
    const userSpoke = call.transcript.some((t) => t.role === "user");
    if (userSpoke && state.contact_info === "alert")
      call.compliance.push(event("contact_info", "breach", "Call ended before contact and grievance details were shared.", "Fixed automatically below."));
    // Put right whatever was missed: send the missing details, correct, apologise, pause, open a review.
    if (userSpoke) await remediate(call, customer, state, new URL(req.url).origin).catch((e) => console.error("remediation", e));

    const { analytics, accountSummary } = await analyseCall(call, customer);
    call.analytics = analytics;
    await db.saveCall(call);

    // Customer-level rollups across all their analysed calls.
    const calls = (await Promise.all(customer.callIds.map((id) => db.getCall(id)))).filter((c) => c?.analytics);
    const avg = (f: (c: NonNullable<(typeof calls)[number]>) => number) =>
      calls.length ? Math.round(calls.reduce((s, c) => s + f(c!), 0) / calls.length) : undefined;
    customer.avgSentiment = avg((c) => c.analytics!.sentiment);
    customer.avgWillingness = avg((c) => c.analytics!.willingness);
    customer.latestCallSummary = analytics.summary;
    customer.accountSummary = accountSummary;
    if (userSpoke) customer.stage = advanceStage(customer.stage, analytics.stage);
    for (const [k, v] of Object.entries(analytics.keyFacts)) if (v && !customer.profile[k]) customer.profile[k] = v;
    await db.saveCustomer(customer);
    return NextResponse.json({ analytics, customerId: customer.id });
  } catch (err) {
    console.error("call end error", err);
    return NextResponse.json({ error: "Could not analyse the call." }, { status: 500 });
  }
}
