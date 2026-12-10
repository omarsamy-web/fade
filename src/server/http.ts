import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";
import { env } from "./env";
import { cookieOptions, createSession, getSessionUser, SESSION_COOKIE, type SessionUser } from "./auth/session";
import { rateLimit } from "./security/rate-limit";

export const clientIp = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

/** CSRF defence for cookie-authenticated mutating requests: Origin must match APP_URL (SameSite=Lax is the first layer). */
export async function assertSameOrigin() {
  const origin = (await headers()).get("origin");
  if (!origin) return; // non-browser clients; cookies are not attached cross-site without an Origin
  if (new URL(origin).origin !== new URL(env().APP_URL).origin) throw new AppError("FORBIDDEN", "Bad origin");
}

/** `Authorization: Bearer <token>` used by the mobile app (no cookies). Not CSRF-exposed: browsers never attach it automatically. */
export async function bearerToken(): Promise<string | null> {
  const h = (await headers()).get("authorization") ?? "";
  const m = /^Bearer\s+([A-Za-z0-9_\-]{20,200})$/.exec(h.trim());
  return m ? m[1] : null;
}

/** The mobile app identifies itself so auth endpoints return the session token in the body instead of only a cookie. */
export const isMobileClient = async () => (await headers()).get("x-client") === "mobile";

/** Session token from the cookie (web) or the Bearer header (mobile). */
export async function sessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? (await bearerToken());
}

export async function currentUser(): Promise<SessionUser | null> {
  return getSessionUser(await sessionToken());
}

export async function setSessionCookie(token: string, expires: Date) {
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(expires));
}

/** Create a session after login/register/OTP: sets the web cookie, and returns the raw token only to the mobile client. */
export async function startSession(user: { id: string; name: string; role: string }) {
  const s = await createSession(user.id, { ip: await clientIp(), userAgent: (await headers()).get("user-agent") ?? undefined });
  await setSessionCookie(s.token, s.expiresAt);
  const out: { user: { id: string; name: string; role: string }; token?: string; expiresAt?: string } = { user: { id: user.id, name: user.name, role: user.role } };
  if (await isMobileClient()) { out.token = s.token; out.expiresAt = s.expiresAt.toISOString(); }
  return out;
}
export async function clearSessionCookie() {
  (await cookies()).set(SESSION_COOKIE, "", { ...cookieOptions(new Date(0)), maxAge: 0 });
}

type Opts<T> = { schema?: ZodType<T>; limit?: { key: string; max: number; windowMs: number }; mutating?: boolean };

/** Wraps a route handler: origin check, rate limit, zod validation, uniform error mapping. */
export function route<T = undefined, P = Record<string, string>>(opts: Opts<T>, fn: (input: T, req: Request, params: P) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      if (opts.mutating !== false) await assertSameOrigin();
      if (opts.limit) rateLimit(`${opts.limit.key}:${await clientIp()}`, opts.limit.max, opts.limit.windowMs);
      let input = undefined as T;
      if (opts.schema) input = opts.schema.parse(await req.json().catch(() => ({})));
      const out = await fn(input, req, (await ctx?.params) ?? ({} as P));
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof ZodError) return NextResponse.json({ error: "VALIDATION", issues: e.issues.map((i) => ({ path: i.path, message: i.message })) }, { status: 400 });
      if (e instanceof AppError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
    }
  };
}
