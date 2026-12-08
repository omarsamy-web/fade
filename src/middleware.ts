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

const HOME: Record<string, string> = { ADMIN: "admin", OWNER: "dashboard" };
// Admins may open a single shop's dashboard (?businessId=…) from the admin portal; owners never reach /admin.
const PORTAL_ROLES: Record<string, string[]> = { admin: ["ADMIN"], dashboard: ["OWNER", "ADMIN"] };

/** Resolve the caller's role through the session API (middleware cannot reach the database directly). */
async function roleOf(req: NextRequest): Promise<string | null> {
  try {
    const res = await fetch(new URL("/api/auth/me", req.nextUrl.origin), { headers: { cookie: req.headers.get("cookie") ?? "" }, cache: "no-store" });
    return res.ok ? ((await res.json()) as { user?: { role?: string } | null }).user?.role ?? null : null;
  } catch { return null; }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api") || pathname.startsWith("/uploads/") || PUBLIC_FILE.test(pathname)) return NextResponse.next();
  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) {
    const area = pathname.split("/")[2] ?? "";
    const redirectTo = (path: string, search = "") => { const u = req.nextUrl.clone(); u.pathname = path; u.search = search; return withSecurityHeaders(NextResponse.redirect(u)); };
    // Portals are role-isolated: an unauthenticated or wrong-role visitor gets a real HTTP redirect before anything renders.
    // (Pages and API routes re-check on the server, this is the first gate.)
    if (area === "admin" || area === "dashboard" || area === "account") {
      if (!req.cookies.get("fade_session")) return redirectTo(`/${first}/login`, `?next=${encodeURIComponent(pathname)}`);
      const role = await roleOf(req);
      if (!role) return redirectTo(`/${first}/login`, `?next=${encodeURIComponent(pathname)}`);
      const allowed = PORTAL_ROLES[area];
      const ok = allowed ? allowed.includes(role) : role !== "ADMIN" && role !== "OWNER";
      if (!ok) return redirectTo(`/${first}/${HOME[role] ?? "account"}`);
    }
    // Public pages are for guests and customers; signed-in owners/admins are sent to their own portal.
    if ((area === "" || ["explore", "b", "register", "login"].includes(area)) && req.cookies.get("fade_session")) {
      const role = await roleOf(req);
      if (role && HOME[role]) return redirectTo(`/${first}/${HOME[role]}`);
    }
    return withSecurityHeaders(NextResponse.next());
  }
  const url = req.nextUrl.clone();
  const accept = req.headers.get("accept-language")?.toLowerCase() ?? "";
  const pref = accept.startsWith("en") ? "en" : defaultLocale;
  url.pathname = `/${pref}${pathname === "/" ? "" : pathname}`;
  return withSecurityHeaders(NextResponse.redirect(url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
