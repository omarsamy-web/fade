import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { DevSmsProvider } from "@/server/providers/sms";
import { resetRateLimits } from "@/server/security/rate-limit";
import { assertBusinessAccess, createSession, destroySession, getSessionUser, requireRole } from "@/server/auth/session";
import { loginWithEmail, registerWithEmail, requestOtp, requestPasswordReset, resetPassword, verifyOtp } from "@/server/services/auth";

async function clean() {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","Session","OtpCode","PasswordReset" RESTART IDENTITY CASCADE`);
  DevSmsProvider.sent.length = 0;
  resetRateLimits();
}
const code = () => /(\d{6})/.exec(DevSmsProvider.sent.at(-1)!.text)![1];
const fails = async (p: Promise<unknown>, c: string) => {
  await expect(p).rejects.toMatchObject({ code: c });
};

beforeEach(clean);

describe("email/password", () => {
  it("registers, logs in, rejects wrong password and duplicates", async () => {
    await registerWithEmail({ name: "Ali", email: "Ali@Example.com", password: "password123" });
    const u = await loginWithEmail("ali@example.com", "password123");
    expect(u.role).toBe("CUSTOMER");
    expect(u.passwordHash).not.toContain("password123");
    await fails(loginWithEmail("ali@example.com", "nope-nope"), "INVALID_CREDENTIALS");
    await fails(loginWithEmail("ghost@example.com", "password123"), "INVALID_CREDENTIALS");
    await fails(registerWithEmail({ name: "Ali2", email: "ali@example.com", password: "password123" }), "CONFLICT");
  });
  it("rejects invalid Egyptian phone", async () => {
    await fails(registerWithEmail({ name: "Ali", email: "a@b.co", password: "password123", phone: "12345" }), "VALIDATION");
  });
  it("blocks suspended users", async () => {
    const u = await registerWithEmail({ name: "Ali", email: "a@b.co", password: "password123" });
    await db.user.update({ where: { id: u.id }, data: { status: "SUSPENDED" } });
    await fails(loginWithEmail("a@b.co", "password123"), "SUSPENDED");
  });
});

describe("phone OTP", () => {
  it("creates account on first verify and is single use", async () => {
    await requestOtp("01012345678");
    expect(DevSmsProvider.sent[0].to).toBe("+201012345678");
    const c = code();
    const u = await verifyOtp("01012345678", c, "Omar");
    expect(u.phone).toBe("+201012345678");
    expect(u.phoneVerifiedAt).not.toBeNull();
    await fails(verifyOtp("01012345678", c, "Omar"), "OTP_INVALID");
  });
  it("rejects wrong code and locks after 5 attempts", async () => {
    await requestOtp("01012345678");
    const good = code();
    const bad = good === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await fails(verifyOtp("01012345678", bad, "Omar"), "OTP_INVALID");
    await fails(verifyOtp("01012345678", good, "Omar"), "OTP_INVALID");
  });
  it("rejects expired codes", async () => {
    await requestOtp("01012345678");
    await db.otpCode.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await fails(verifyOtp("01012345678", code(), "Omar"), "OTP_INVALID");
  });
  it("throttles resend and rejects invalid phones", async () => {
    await requestOtp("01012345678");
    await fails(requestOtp("01012345678"), "RATE_LIMITED");
    await fails(requestOtp("0501234567"), "VALIDATION");
  });
  it("requires a name for new accounts", async () => {
    await requestOtp("01112345678");
    await fails(verifyOtp("01112345678", code()), "VALIDATION");
  });
});

describe("sessions", () => {
  it("validates, expires and destroys sessions; suspended users lose access", async () => {
    const u = await registerWithEmail({ name: "Ali", email: "a@b.co", password: "password123" });
    const { token } = await createSession(u.id);
    expect((await getSessionUser(token))?.id).toBe(u.id);
    expect(await db.session.count({ where: { tokenHash: token } })).toBe(0); // raw token never stored
    await db.user.update({ where: { id: u.id }, data: { status: "SUSPENDED" } });
    expect(await getSessionUser(token)).toBeNull();
    await db.user.update({ where: { id: u.id }, data: { status: "ACTIVE" } });
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await getSessionUser(token)).toBeNull();
    const s2 = await createSession(u.id);
    await destroySession(s2.token);
    expect(await getSessionUser(s2.token)).toBeNull();
  });
});

describe("password reset", () => {
  it("resets once, invalidates sessions, hides unknown emails", async () => {
    const u = await registerWithEmail({ name: "Ali", email: "a@b.co", password: "password123" });
    const { token: sess } = await createSession(u.id);
    expect(await requestPasswordReset("ghost@x.co")).toBeNull();
    const t = (await requestPasswordReset("a@b.co"))!;
    await resetPassword(t, "newpassword456");
    await fails(resetPassword(t, "another12345"), "VALIDATION");
    expect(await getSessionUser(sess)).toBeNull();
    await loginWithEmail("a@b.co", "newpassword456");
    await fails(loginWithEmail("a@b.co", "password123"), "INVALID_CREDENTIALS");
  });
});

describe("RBAC", () => {
  it("enforces roles and business ownership", async () => {
    const mk = (email: string, role: "CUSTOMER" | "OWNER") => registerWithEmail({ name: "U", email, password: "password123", role });
    const [cust, ownerA, ownerB] = await Promise.all([mk("c@x.co", "CUSTOMER"), mk("a@x.co", "OWNER"), mk("b@x.co", "OWNER")]);
    const asUser = async (id: string) => getSessionUser((await createSession(id)).token);
    const biz = await db.business.create({ data: { ownerId: ownerA.id, slug: "s", nameAr: "ص", nameEn: "S", phone: "+201012345678" } });
    expect(() => requireRole(null, "ADMIN")).toThrow(AppError);
    expect(() => requireRole({ ...cust, role: "CUSTOMER" }, "OWNER", "ADMIN")).toThrow(/FORBIDDEN/);
    await expect(assertBusinessAccess(await asUser(cust.id), biz.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertBusinessAccess(await asUser(ownerB.id), biz.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertBusinessAccess(await asUser(ownerA.id), biz.id)).resolves.toBeTruthy();
    await expect(assertBusinessAccess(null, biz.id)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });
});
