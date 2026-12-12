import { NextRequest, NextResponse } from "next/server";
import { CARDS } from "@/lib/knowledge";
import { addJourney, advanceStage, db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const app = await db.getApplication(params.id);
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const card = CARDS.find((c) => c.name === app.card);
  // Customer-facing: never send the full mobile number back to the browser.
  const fields = { ...app.fields, mobile: app.fields.mobile ? app.fields.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : "" };
  return NextResponse.json({ application: { ...app, fields }, card });
}

// Customer submits the pre-filled form. Identity checks are simulated: no PAN or Aadhaar is collected in this demo.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const app = await db.getApplication(params.id);
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const body = (await req.json()) as { action?: string; fields?: Record<string, string>; consents?: Record<string, boolean> };

  // Simulated DigiLocker identity check: in production this is a redirect to DigiLocker, and PAN/Aadhaar
  // details come back to the bank directly, never through the call or the agent.
  if (body.action === "kyc") {
    app.kycVerified = true;
    addJourney(app, "kyc_verified", "DigiLocker (simulated)");
    app.updatedAt = new Date().toISOString();
    await db.saveApplication(app);
    const fields = { ...app.fields, mobile: app.fields.mobile ? app.fields.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : "" };
    return NextResponse.json({ ok: true, application: { ...app, fields } });
  }
  if (app.status === "submitted") return NextResponse.json({ error: "This application is already submitted." }, { status: 400 });

  if (!body.consents?.terms || !body.consents?.mitc) return NextResponse.json({ error: "Please accept the terms and confirm you have read the key terms (MITC)." }, { status: 400 });
  const allowed = ["name", "email", "city", "employment", "income_range", "address_line", "pincode", "employer"];
  for (const k of allowed) if (body.fields?.[k] !== undefined) app.fields[k] = String(body.fields[k]).slice(0, 200);
  app.status = "submitted";
  app.submittedVia = "form";
  addJourney(app, "submitted", "on the form");
  addJourney(app, "kyc_verified", "DigiLocker (simulated)");
  app.kycVerified = true;
  app.submittedAt = new Date().toISOString();
  app.consents = { terms: "Ticked on form", mitc: "Ticked on form", bureau: body.consents.bureau ? "Ticked on form" : "Not given", at: app.submittedAt };
  await db.saveApplication(app);
  const customer = await db.getCustomer(app.customerId);
  if (customer) {
    customer.stage = advanceStage(customer.stage, "application_submitted");
    customer.accountSummary = `${customer.accountSummary ?? ""} Submitted the ${app.card} application online.`.trim();
    if (app.fields.name && !customer.name) customer.name = app.fields.name;
    await db.saveCustomer(customer);
  }
  return NextResponse.json({ ok: true, application: app });
}
