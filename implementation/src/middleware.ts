import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { isCrossSiteWrite, isTooLarge } from "./lib/same-origin";

const intl = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    if (isCrossSiteWrite(request)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (isTooLarge(request)) {
      return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
    }
    return NextResponse.next();
  }
  return intl(request);
}

export const config = {
  matcher: ["/api/:path*", "/((?!api|_next|_vercel|.*\\..*).*)"],
};
