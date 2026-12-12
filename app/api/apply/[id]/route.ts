import { NextRequest, NextResponse } from "next/server";
import { CARDS } from "@/lib/knowledge";
import { advanceStage, db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const app = await db.getApplication(params.id);
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const card = CARDS.find((c) => c.name === app.card);
  return NextResponse.json({ application: app, card });
}

// Customer submits the pre-filled form. Identity checks are simulated: no PAN or Aadhaar is collected in this demo.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const app = await db.getApplication(params.id);
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const body = (await req.json()) as { fields?: Record<string, string>; consents?: Record<string, boolean> };
  if (!body.consents?.terms || !body.consents?.mitc) return NextResponse.json({ error: "Please accept the terms and confirm you have read the key terms (MITC)." }, { status: 400 });
  const allowed = ["name", "email", "city", "employment", "income_range", "address_line", "pincode", "employer"];
  for (const k of allowed) if (body.fields?.[k] !== undefined) app.fields[k] = String(body.fields[k]).slice(0, 200);
  app.status = "submitted";
  app.submittedAt = new Date().toISOString();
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
