import { NextRequest, NextResponse } from "next/server";
import { CARDS } from "@/lib/knowledge";
import { addJourney, advanceStage, db, type Application } from "@/lib/store";
import { acceptOffer, activateCard, runDecision } from "@/lib/underwriting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the customer's browser may see: mobile masked, and the decision without the internal rule checks. */
function forCustomer(app: Application) {
  const fields = { ...app.fields, mobile: app.fields.mobile ? app.fields.mobile.replace(/^(\d{2})\d{5}(\d{3})$/, "$1•••••$2") : "" };
  const decision = app.decision
    ? { outcome: app.decision.outcome, reasons: app.decision.reasons, limit: app.decision.limit, offerCard: app.decision.offerCard, decidedAt: app.decision.decidedAt }
    : undefined;
  return { ...app, fields, decision };
}

const base = (req: NextRequest) => `${req.headers.get("x-forwarded-proto") ?? "https"}://${req.headers.get("host")}`;

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const app = await db.getApplication(params.id);
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const card = CARDS.find((c) => c.name === app.card);
  return NextResponse.json({ application: forCustomer(app), card });
}

// Customer actions on their application. Identity checks are simulated: no PAN or Aadhaar is collected in this demo.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  let app = await db.getApplication(params.id);
  if (!app) return NextResponse.json({ error: "Application not found" }, { status: 404 });
  const body = (await req.json()) as { action?: string; fields?: Record<string, string>; consents?: Record<string, boolean>; bureauConsent?: boolean };
  const card = CARDS.find((c) => c.name === app!.card);
  const secured = card?.minCreditScore === null;

  // Simulated DigiLocker identity check, plus consent for the credit bureau check (needed for a decision).
  // In production this is a redirect to DigiLocker; PAN/Aadhaar details go to the bank directly, never through the call.
  if (body.action === "kyc") {
    if (!secured && !body.bureauConsent && !app.consents?.bureau?.startsWith("Given"))
      return NextResponse.json({ error: "Please agree to a credit bureau check; we need it to decide on your application." }, { status: 400 });
    app.kycVerified = true;
    if (body.bureauConsent) app.consents = { ...(app.consents ?? {}), bureau: `Given on the application page, ${new Date().toISOString()}` };
    addJourney(app, "kyc_verified", "DigiLocker (simulated)");
    app.updatedAt = new Date().toISOString();
    await db.saveApplication(app);
    app = await runDecision(app, base(req));
    return NextResponse.json({ ok: true, application: forCustomer(app) });
  }
  if (body.action === "accept_offer") {
    app = await acceptOffer(app, base(req));
    return NextResponse.json({ ok: true, application: forCustomer(app) });
  }
  if (body.action === "activate") {
    app = await activateCard(app);
    return NextResponse.json({ ok: true, application: forCustomer(app) });
  }
  if (app.status === "submitted") return NextResponse.json({ error: "This application is already submitted." }, { status: 400 });

  if (!body.consents?.terms || !body.consents?.mitc) return NextResponse.json({ error: "Please accept the terms and confirm you have read the key terms (MITC)." }, { status: 400 });
  if (!secured && !body.consents?.bureau) return NextResponse.json({ error: "Please agree to a credit bureau check; we need it to decide on your application." }, { status: 400 });
  const allowed = ["name", "email", "city", "employment", "income_range", "address_line", "pincode", "employer"];
  for (const k of allowed) if (body.fields?.[k] !== undefined) app.fields[k] = String(body.fields[k]).slice(0, 200);
  app.status = "submitted";
  app.submittedVia = "form";
  addJourney(app, "submitted", "on the form");
  addJourney(app, "kyc_verified", "DigiLocker (simulated)");
  app.kycVerified = true;
  app.submittedAt = new Date().toISOString();
  app.consents = { terms: "Ticked on form", mitc: "Ticked on form", bureau: body.consents.bureau ? `Given on the form, ${app.submittedAt}` : "Not needed (secured card)", at: app.submittedAt };
  await db.saveApplication(app);
  const customer = await db.getCustomer(app.customerId);
  if (customer) {
    customer.stage = advanceStage(customer.stage, "application_submitted");
    customer.accountSummary = `${customer.accountSummary ?? ""} Submitted the ${app.card} application online.`.trim();
    if (app.fields.name && !customer.name) customer.name = app.fields.name.split(/\s+/)[0];
    await db.saveCustomer(customer);
  }
  app = await runDecision(app, base(req));
  return NextResponse.json({ ok: true, application: forCustomer(app) });
}
