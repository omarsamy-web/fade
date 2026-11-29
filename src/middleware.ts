import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";

const PUBLIC_FILE = /\.[^/]+$/;

function withSecurityHeaders(res: NextResponse) {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  return res;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api") || pathname.startsWith("/uploads/") || PUBLIC_FILE.test(pathname)) return NextResponse.next();
  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) return withSecurityHeaders(NextResponse.next());
  const url = req.nextUrl.clone();
  const accept = req.headers.get("accept-language")?.toLowerCase() ?? "";
  const pref = accept.startsWith("en") ? "en" : defaultLocale;
  url.pathname = `/${pref}${pathname === "/" ? "" : pathname}`;
  return withSecurityHeaders(NextResponse.redirect(url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
