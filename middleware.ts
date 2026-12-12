import { NextRequest, NextResponse } from "next/server";

// Optional passcode for staff screens (CRM, call transcripts). Set CRM_PASSCODE in Vercel to turn it on.
export function middleware(req: NextRequest) {
  const code = process.env.CRM_PASSCODE;
  if (!code) return NextResponse.next();
  if (req.cookies.get("staff")?.value === code) return NextResponse.next();
  const url = new URL("/staff-login", req.url);
  url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/crm/:path*", "/calls/:path*", "/inbox/:path*"] };
