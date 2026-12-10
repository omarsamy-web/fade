import type { Role, User } from "@prisma/client";
import { db } from "../db";
import { AppError } from "../errors";
import { newToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "fade_session";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

export async function createSession(userId: string, meta?: { ip?: string; userAgent?: string }) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({ data: { userId, tokenHash: sha256(token), expiresAt, ip: meta?.ip, userAgent: meta?.userAgent?.slice(0, 255) } });
  return { token, expiresAt };
}

export type SessionUser = Pick<User, "id" | "name" | "email" | "phone" | "role" | "status" | "locale">;

export async function getSessionUser(token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null;
  const s = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, name: true, email: true, phone: true, role: true, status: true, locale: true } } },
  });
  if (!s) return null;
  if (s.expiresAt < new Date()) {
    await db.session.delete({ where: { id: s.id } }).catch(() => undefined);
    return null;
  }
  if (s.user.status !== "ACTIVE") return null;
  return s.user;
}

/** Id of the live session behind a raw token, or null (expired/unknown). */
export async function activeSessionId(token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(token) }, select: { id: true, expiresAt: true } });
  return s && s.expiresAt > new Date() ? s.id : null;
}

export async function destroySession(token: string | undefined | null) {
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

export async function destroyAllSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

export function cookieOptions(expires: Date) {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", expires };
}

/* ---- RBAC ---- */
export function requireUser(user: SessionUser | null): SessionUser {
  if (!user) throw new AppError("UNAUTHENTICATED");
  return user;
}

export function requireRole(user: SessionUser | null, ...roles: Role[]): SessionUser {
  const u = requireUser(user);
  if (!roles.includes(u.role)) throw new AppError("FORBIDDEN");
  return u;
}

/** OWNER may manage own businesses; ADMIN may manage any. */
export async function assertBusinessAccess(user: SessionUser | null, businessId: string) {
  const u = requireRole(user, "OWNER", "ADMIN");
  if (u.role === "ADMIN") return u;
  const b = await db.business.findFirst({ where: { id: businessId, ownerId: u.id }, select: { id: true } });
  if (!b) throw new AppError("FORBIDDEN");
  return u;
}
