import { runMigrations } from "@/lib/migrations";
import { NextRequest, NextResponse } from "next/server";
import { callbackOpeningLine, openingLine, outboundOpeningLine, type LangCode } from "@/lib/greetings";
import { dispatchDueCallbacks } from "@/lib/callbacks";
import { db, newId, type Call, type Customer } from "@/lib/store";
import { limited } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANGS = new Set(["en-IN", "hi-IN", "mr-IN", "gu-IN"]);

export async function POST(req: NextRequest) {
  const blocked = await limited(req, "start");
  if (blocked) return blocked;
  await runMigrations().catch(() => {});
  try {
    const body = (await req.json()) as { visitorId?: string; language?: string; hour?: number; interestCard?: string; callbackId?: string; answered?: boolean };
    const lang = (LANGS.has(body.language ?? "") ? body.language : "en-IN") as LangCode;
    // The browser sends its local hour; without it, use India time (the server runs in UTC).
    const hour = Number.isFinite(body.hour) ? Number(body.hour) : Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(new Date())) % 24;

    // Approximate city and IP from Vercel's edge headers. City is only a hint that Riya asks the customer to confirm.
    const rawCity = req.headers.get("x-vercel-ip-city");
    const city = rawCity ? decodeURIComponent(rawCity) : undefined;
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || undefined;

    const visitorId = (body.visitorId ?? "").slice(0, 64) || newId("V");
    // A customer returning through their callback link is matched to their record even on a new device.
    const callback = body.callbackId ? await db.getCallback(body.callbackId) : null;
    const usableCallback = callback && callback.status !== "cancelled" && callback.status !== "completed" ? callback : null;
    let customer: Customer | null = usableCallback ? await db.getCustomer(usableCallback.customerId) : await db.findCustomerByVisitor(visitorId);
    if (usableCallback && customer && !customer.visitorIds.includes(visitorId)) {
      customer.visitorIds.push(visitorId);
      await db.linkVisitor(visitorId, customer.id);
    }
    const returning = Boolean(customer?.name);
    if (!customer) {
      const now = new Date().toISOString();
      customer = { id: newId("CUS"), visitorIds: [visitorId], language: lang, stage: "new", profile: {}, callIds: [], createdAt: now, updatedAt: now, ip };
      await db.linkVisitor(visitorId, customer.id);
    }
    customer.ip = ip ?? customer.ip;
    // The language explicitly chosen at the start of the call is the customer's preferred language.
    // Mixing languages during the call doesn't change it; an explicit request does (set_preferred_language).
    customer.language = lang;

    const greeting = usableCallback && body.answered
      ? outboundOpeningLine(lang, hour, customer.name)
      : usableCallback
      ? callbackOpeningLine(lang, hour, customer.name, usableCallback.topic)
      : openingLine(lang, hour, returning ? customer.name : undefined);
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
      callbackId: usableCallback?.id,
      // A callback link reached the customer's own phone, which counts as verification. A known
      // browser alone does not: someone else may be using the same device.
      // An answered outbound call: whoever picked up must still confirm who they are before Riya uses
      // stored details. A callback link from their own SMS counts as verification.
      identity: usableCallback && body.answered && customer.name
        ? { matchedBy: "device", status: "unverified", recordName: customer.name, attempts: 0 }
        : usableCallback
        ? { matchedBy: "callback", status: "verified", recordName: customer.name }
        : returning
          ? { matchedBy: "device", status: "unverified", recordName: customer.name, attempts: 0 }
          : { matchedBy: "none", status: "new" },
    };
    if (usableCallback) {
      usableCallback.status = "completed";
      usableCallback.completedCallId = call.id;
      const ringing = usableCallback.attempts?.[usableCallback.attempts.length - 1];
      if (body.answered && ringing?.result === "ringing") {
        ringing.result = "answered";
        ringing.reached = true;
        ringing.callId = call.id;
      }
      await db.saveCallback(usableCallback);
    } else if (customer.name || customer.mobile) {
      // The customer said they would call us back: this call is that call.
      const promised = (await db.listCallbacks()).find(
        (b) => b.customerId === customer!.id && b.direction === "customer_calls" && (b.status === "scheduled" || b.status === "reminder_sent") && Date.now() > Date.parse(b.dueAt) - 3 * 3600_000,
      );
      if (promised) {
        promised.status = "completed";
        promised.completedCallId = call.id;
        await db.saveCallback(promised);
      }
    }
    customer.callIds = [call.id, ...customer.callIds];
    await db.saveCall(call);
    await db.saveCustomer(customer);
    // Opportunistic: send any callback reminders that are due (the scheduled job also does this).
    const proto = req.headers.get("x-forwarded-proto") ?? "https";
    void dispatchDueCallbacks(`${proto}://${req.headers.get("host")}`).catch(() => {});
    return NextResponse.json({ callId: call.id, customerId: customer.id, visitorId, greeting, city: city ?? null, returningName: returning || usableCallback ? customer.name ?? null : null });
  } catch (err) {
    console.error("call start error", err);
    return NextResponse.json({ error: "Could not start the call." }, { status: 500 });
  }
}
