import { NextRequest, NextResponse } from "next/server";
import { db, newId } from "@/lib/store";
import { canCallNow } from "@/lib/callbacks";
import { nextStep, openCallback } from "@/lib/nextStep";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Staff "Call now" from the CRM: checks the calling rules, then rings the customer's open Aakash Bank page.
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const customerId = String(form?.get("customerId") ?? "");
  const backRaw = String(form?.get("back") ?? "/crm");
  const back = backRaw.startsWith("/") && !backRaw.startsWith("//") ? backRaw : "/crm";
  const go = (msg: string) => {
    const u = new URL(back, req.url);
    u.searchParams.set("msg", msg);
    return NextResponse.redirect(u, 303);
  };
  const customer = await db.getCustomer(customerId);
  if (!customer) return go("Customer not found.");
  const [apps, pays, cbs] = await Promise.all([db.listApplications(), db.listPayments(), db.listCallbacks()]);
  const step = nextStep(customer, apps, pays, cbs);
  let cb = openCallback(customer, cbs);
  const window = canCallNow(new Date(), cb);
  if (!step.canCall) return go(`Not called: ${step.callNote}`);
  if (!window.ok) return go(`Not called: ${window.reason}`);
  if (!cb) {
    cb = {
      id: newId("CB"),
      customerId: customer.id,
      callId: customer.callIds[0] ?? "",
      dueAt: new Date().toISOString(),
      requested: "Staff: call now",
      topic: step.label.replace(/^[^:]+:\s*/, "") || customer.profile.interested_card || "your credit card enquiry",
      card: customer.profile.interested_card,
      language: customer.language,
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    await db.saveCallback(cb);
  }
  // Logged as a dial attempt, so the CRM shows whether it was answered.
  cb.attempts = [...(cb.attempts ?? []), { at: new Date().toISOString(), result: "ringing" }];
  cb.status = "dialing";
  await db.saveCallback(cb);
  await db.setFlag(`ring:${customer.id}`, JSON.stringify({ callbackId: cb.id, topic: cb.topic, at: Date.now(), attempt: cb.attempts.length }));
  return go(`Calling ${customer.name ?? "the customer"} now. Their open Aakash Bank page is ringing for the next minute.`);
}
