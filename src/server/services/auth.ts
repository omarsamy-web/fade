import { randomInt } from "node:crypto";
import type { User } from "@prisma/client";
import { normalizeEgyptPhone } from "@/lib/phone";
import { db } from "../db";
import { AppError } from "../errors";
import { hashPassword, hmac, newToken, safeEqualHex, sha256, verifyPassword } from "../auth/crypto";
import { createSession, destroyAllSessions } from "../auth/session";
import { getSmsProvider } from "../providers/sms";
import { rateLimit } from "../security/rate-limit";

const OTP_TTL_MS = 5 * 60_000;
const OTP_RESEND_MS = 60_000;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_MS = 60 * 60_000;

const normEmail = (e: string) => e.trim().toLowerCase();
const phoneOrThrow = (p: string) => {
  const n = normalizeEgyptPhone(p);
  if (!n) throw new AppError("VALIDATION", "Invalid Egyptian phone number");
  return n;
};
// dummy hash so a missing user costs the same as a wrong password
const DUMMY = "scrypt$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");

export async function registerWithEmail(input: { name: string; email: string; password: string; phone?: string; role?: "CUSTOMER" | "OWNER" }) {
  const email = normEmail(input.email);
  const phone = input.phone ? phoneOrThrow(input.phone) : undefined;
  const dup = await db.user.findFirst({ where: { OR: [{ email }, ...(phone ? [{ phone }] : [])] }, select: { id: true } });
  if (dup) throw new AppError("CONFLICT", "Account already exists");
  const user = await db.user.create({
    data: {
      name: input.name.trim(), email, phone, passwordHash: await hashPassword(input.password),
      role: input.role ?? "CUSTOMER", customerProfile: { create: {} },
    },
  });
  return user;
}

export async function loginWithEmail(emailRaw: string, password: string): Promise<User> {
  const user = await db.user.findUnique({ where: { email: normEmail(emailRaw) } });
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY);
  if (!user || !user.passwordHash || !ok) throw new AppError("INVALID_CREDENTIALS");
  if (user.status !== "ACTIVE") throw new AppError("SUSPENDED");
  return user;
}

export async function requestOtp(phoneRaw: string) {
  const phone = phoneOrThrow(phoneRaw);
  rateLimit(`otp:${phone}`, 5, 60 * 60_000);
  const last = await db.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
  if (last && Date.now() - last.createdAt.getTime() < OTP_RESEND_MS) throw new AppError("RATE_LIMITED");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.otpCode.create({ data: { phone, codeHash: hmac(`${phone}:${code}`), expiresAt: new Date(Date.now() + OTP_TTL_MS) } });
  await getSmsProvider().send(phone, `fade: ${code} هو رمز التحقق الخاص بك / is your verification code`);
}

export async function verifyOtp(phoneRaw: string, code: string, name?: string): Promise<User> {
  const phone = phoneOrThrow(phoneRaw);
  const otp = await db.otpCode.findFirst({ where: { phone, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.expiresAt < new Date() || otp.attempts >= OTP_MAX_ATTEMPTS) throw new AppError("OTP_INVALID");
  if (!safeEqualHex(otp.codeHash, hmac(`${phone}:${code}`))) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new AppError("OTP_INVALID");
  }
  // atomic single-use consumption
  const claimed = await db.otpCode.updateMany({ where: { id: otp.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (claimed.count !== 1) throw new AppError("OTP_INVALID");
  let user = await db.user.findUnique({ where: { phone } });
  if (!user) {
    if (!name?.trim()) throw new AppError("VALIDATION", "Name required for new accounts");
    user = await db.user.create({ data: { phone, name: name.trim(), phoneVerifiedAt: new Date(), customerProfile: { create: {} } } });
  } else {
    if (user.status !== "ACTIVE") throw new AppError("SUSPENDED");
    if (!user.phoneVerifiedAt) user = await db.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } });
  }
  return user;
}

/** Returns the raw token (to be delivered out-of-band) or null if no such user. Callers must respond identically either way. */
export async function requestPasswordReset(emailRaw: string): Promise<string | null> {
  const user = await db.user.findUnique({ where: { email: normEmail(emailRaw) } });
  if (!user || user.status !== "ACTIVE") return null;
  const token = newToken();
  await db.passwordReset.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) } });
  return token;
}

export async function resetPassword(token: string, newPassword: string) {
  const pr = await db.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!pr || pr.consumedAt || pr.expiresAt < new Date()) throw new AppError("VALIDATION", "Invalid or expired token");
  const claimed = await db.passwordReset.updateMany({ where: { id: pr.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (claimed.count !== 1) throw new AppError("VALIDATION", "Invalid or expired token");
  await db.user.update({ where: { id: pr.userId }, data: { passwordHash: await hashPassword(newPassword) } });
  await destroyAllSessions(pr.userId);
}

export { createSession };
