import { NextRequest, NextResponse } from "next/server";
import { openingLine, type LangCode } from "@/lib/greetings";
import { db, newId, type Call, type Customer } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANGS = new Set(["en-IN", "hi-IN", "mr-IN", "gu-IN"]);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { visitorId?: string; language?: string; hour?: number; interestCard?: string };
    const lang = (LANGS.has(body.language ?? "") ? body.language : "en-IN") as LangCode;
    const hour = Number.isFinite(body.hour) ? Number(body.hour) : new Date().getHours();

    // Approximate city and IP from Vercel's edge headers. City is only a hint that Riya asks the customer to confirm.
    const rawCity = req.headers.get("x-vercel-ip-city");
    const city = rawCity ? decodeURIComponent(rawCity) : undefined;
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || undefined;

    const visitorId = (body.visitorId ?? "").slice(0, 64) || newId("V");
    let customer: Customer | null = await db.findCustomerByVisitor(visitorId);
    const returning = Boolean(customer?.name);
    if (!customer) {
      const now = new Date().toISOString();
      customer = { id: newId("CUS"), visitorIds: [visitorId], language: lang, stage: "new", profile: {}, callIds: [], createdAt: now, updatedAt: now, ip };
      await db.linkVisitor(visitorId, customer.id);
    }
    customer.ip = ip ?? customer.ip;
    customer.language = lang;

    const greeting = openingLine(lang, hour, returning ? customer.name : undefined);
    const call: Call = {
      id: newId("CALL"),
      customerId: customer.id,
      startedAt: new Date().toISOString(),
      language: lang,
      city,
      ip,
      interestCard: body.interestCard,
      transcript: [{ role: "assistant", content: greeting, at: new Date().toISOString() }],
      compliance: [],
      toolLog: [],
    };
    customer.callIds = [call.id, ...customer.callIds];
    await db.saveCall(call);
    await db.saveCustomer(customer);
    return NextResponse.json({ callId: call.id, customerId: customer.id, visitorId, greeting, city: city ?? null, returningName: returning ? customer.name : null });
  } catch (err) {
    console.error("call start error", err);
    return NextResponse.json({ error: "Could not start the call." }, { status: 500 });
  }
}
