import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Pre-selects the language picker with the language this browser's customer chose last time.
// Returns only the language code, nothing personal.
export async function GET(req: NextRequest) {
  const v = req.nextUrl.searchParams.get("visitorId") ?? "";
  const c = v ? await db.findCustomerByVisitor(v) : null;
  return NextResponse.json({ language: c?.language ?? null });
}
