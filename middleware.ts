import { NextRequest, NextResponse } from "next/server";

// Optional passcode for staff screens (everything in the staff console). Set CRM_PASSCODE in Vercel to turn it on.
export function middleware(req: NextRequest) {
  const code = process.env.CRM_PASSCODE;
  if (!code) return NextResponse.next();
  if (req.cookies.get("staff")?.value === code) return NextResponse.next();
  const url = new URL("/staff-login", req.url);
  url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/console/:path*", "/monitor/:path*", "/crm/:path*", "/calls/:path*", "/analytics/:path*", "/callbacks/:path*", "/followups/:path*", "/decisions/:path*", "/api/decisions/:path*", "/api/followups/:path*", "/inbox/:path*", "/api/monitor/:path*", "/api/callnow/:path*", "/evals/:path*", "/api/evals/:path*", "/api/translate/:path*", "/api/voicetest/:path*"] };
