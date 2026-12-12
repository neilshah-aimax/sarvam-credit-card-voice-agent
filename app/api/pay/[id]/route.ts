import { NextRequest, NextResponse } from "next/server";
import { addJourney, db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const pay = await db.getPayment(params.id);
  if (!pay) return NextResponse.json({ error: "Payment link not found" }, { status: 404 });
  const customer = await db.getCustomer(pay.customerId);
  return NextResponse.json({ payment: pay, name: customer?.name ?? null });
}

// SIMULATED payment: no card or bank details are collected; the button marks the payment as paid.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const pay = await db.getPayment(params.id);
  if (!pay) return NextResponse.json({ error: "Payment link not found" }, { status: 404 });
  const method = new URL(req.url).searchParams.get("method") ?? undefined;
  if (pay.status !== "paid") {
    pay.status = "paid";
    addJourney(pay, "paid", method ? `by ${method} (simulated)` : "simulated");
    pay.paidAt = new Date().toISOString();
    await db.savePayment(pay);
    const customer = await db.getCustomer(pay.customerId);
    if (customer) {
      // Paying a fee or deposit is not conversion: the card being activated is.
      customer.accountSummary = `${customer.accountSummary ?? ""} Paid Rs ${pay.amount.toLocaleString("en-IN")} (${pay.purpose}).`.trim();
      await db.saveCustomer(customer);
    }
  }
  return NextResponse.json({ ok: true, payment: pay });
}
