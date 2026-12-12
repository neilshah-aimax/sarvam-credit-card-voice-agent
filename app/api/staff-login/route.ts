import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const code = String(form.get("code") ?? "");
  const rawNext = String(form.get("next") ?? "/console");
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/console"; // same-site paths only
  const ok = !process.env.CRM_PASSCODE || code === process.env.CRM_PASSCODE;
  const res = NextResponse.redirect(new URL(ok ? next : `/staff-login?error=1&next=${encodeURIComponent(next)}`, req.url), 303);
  if (ok) res.cookies.set("staff", code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
