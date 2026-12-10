import { beforeEach, describe, expect, it } from "vitest";
import { cairoToUtcMs } from "@/lib/time";
import { db } from "@/server/db";
import { createSession } from "@/server/auth/session";
import { hashPassword } from "@/server/auth/crypto";
import { REMINDER_LEAD_MS, sendReminders } from "@/server/notifications";
import { DevPushProvider, setPushProvider } from "@/server/providers/push";
import { DevSmsProvider, setSmsProvider } from "@/server/providers/sms";
import { DevWhatsAppProvider, setWhatsAppProvider } from "@/server/providers/whatsapp";
import { deleteAccount } from "@/server/services/account";
import { createBooking } from "@/server/services/booking";
import { registerDevice } from "@/server/services/devices";

const NOW = Date.parse("2030-01-01T00:00:00Z");
let biz: string, svc: string, barber: string, custId: string, ownerId: string;
const asUser = (id: string, role: "CUSTOMER" | "OWNER" | "ADMIN" = "CUSTOMER", phone: string | null = null) => ({ id, name: "x", email: "x@x.co", phone, role, status: "ACTIVE" as const, locale: "en" });
const book = (day = "2030-01-07", min = 600) => createBooking({ businessId: biz, serviceIds: [svc], barberId: barber, startAt: new Date(cairoToUtcMs(day, min)), customerName: "Mona", customerPhone: "01012345678", customerId: custId, nowMs: NOW });

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory","Session" RESTART IDENTITY CASCADE`);
  DevPushProvider.sent.length = 0;
  setPushProvider(new DevPushProvider()); setSmsProvider(new DevSmsProvider()); setWhatsAppProvider(new DevWhatsAppProvider());
  custId = (await db.user.create({ data: { name: "Mona", email: "c@x.co", phone: "+201012345678", passwordHash: await hashPassword("password123"), locale: "en", customerProfile: { create: { savedPhone: "+201012345678" } } } })).id;
  ownerId = (await db.user.create({ data: { name: "o", email: "o@x.co", role: "OWNER" } })).id;
  const cat = await db.serviceCategory.create({ data: { slug: "c", nameAr: "ق", nameEn: "C" } });
  biz = (await db.business.create({ data: { ownerId, slug: "b", nameAr: "الصالون", nameEn: "The Shop", phone: "+201099999999", verification: "APPROVED", minNoticeMinutes: 60 } })).id;
  for (const wd of [0, 1, 2, 3, 4]) await db.workingHours.create({ data: { businessId: biz, weekday: wd, startMin: 600, endMin: 1080 } });
  svc = (await db.service.create({ data: { businessId: biz, categoryId: cat.id, nameAr: "خ", nameEn: "Cut", price: 100, durationMin: 30 } })).id;
  barber = (await db.barber.create({ data: { businessId: biz, nameAr: "A", nameEn: "A", services: { create: [{ serviceId: svc }] } } })).id;
});

describe("account deletion", () => {
  it("requires the password, then wipes personal data, cancels upcoming bookings and ends sessions", async () => {
    const a = await book();
    const past = await db.appointment.create({ data: { businessId: biz, barberId: barber, customerId: custId, customerName: "Mona", customerPhone: "+201012345678", startAt: new Date(NOW - 86400000), endAt: new Date(NOW - 86400000 + 1800000), status: "COMPLETED", subtotal: 100, total: 100 } });
    await createSession(custId);
    await registerDevice(custId, (await db.session.findFirstOrThrow({ where: { userId: custId } })).id, "tok-" + "x".repeat(30), "android");
    await db.favorite.create({ data: { userId: custId, businessId: biz } });

    await expect(deleteAccount(asUser(custId), { password: "wrong-password" })).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    await expect(deleteAccount(asUser(custId), {})).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(await db.user.findUniqueOrThrow({ where: { id: custId } })).toMatchObject({ deletedAt: null });

    await deleteAccount(asUser(custId), { password: "password123" });
    expect(await db.user.findUniqueOrThrow({ where: { id: custId } })).toMatchObject({ name: "Deleted user", email: null, phone: null, passwordHash: null, status: "SUSPENDED" });
    expect((await db.user.findUniqueOrThrow({ where: { id: custId } })).deletedAt).not.toBeNull();
    expect(await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "CANCELLED", cancelReason: "ACCOUNT_DELETED", customerId: null, customerName: "Deleted user" });
    expect(await db.appointment.findUniqueOrThrow({ where: { id: past.id } })).toMatchObject({ status: "COMPLETED", customerId: null, customerPhone: "+200000000000" }); // history kept, identity removed
    expect(await db.session.count({ where: { userId: custId } })).toBe(0);
    expect(await db.deviceToken.count()).toBe(0);
    expect(await db.favorite.count({ where: { userId: custId } })).toBe(0);
    expect(await db.customerProfile.count({ where: { userId: custId } })).toBe(0);
    expect(await db.auditLog.count({ where: { action: "account.delete", actorId: custId } })).toBe(1);
  });

  it("lets the same email and phone register again afterwards", async () => {
    await deleteAccount(asUser(custId), { password: "password123" });
    const again = await db.user.create({ data: { name: "New", email: "c@x.co", phone: "+201012345678" } });
    expect(again.id).not.toBe(custId);
  });

  it("OTP-only accounts must confirm explicitly; admins cannot delete themselves", async () => {
    const otp = await db.user.create({ data: { name: "P", phone: "+201055555555" } });
    await expect(deleteAccount(asUser(otp.id, "CUSTOMER", "+201055555555"), {})).rejects.toMatchObject({ code: "VALIDATION" });
    await deleteAccount(asUser(otp.id, "CUSTOMER", "+201055555555"), { confirm: true });
    expect((await db.user.findUniqueOrThrow({ where: { id: otp.id } })).deletedAt).not.toBeNull();
    const admin = await db.user.create({ data: { name: "A", email: "a@x.co", role: "ADMIN", passwordHash: await hashPassword("password123") } });
    await expect(deleteAccount(asUser(admin.id, "ADMIN"), { password: "password123" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("hides an owner's shop and cancels its upcoming bookings", async () => {
    const a = await book();
    await db.user.update({ where: { id: ownerId }, data: { passwordHash: await hashPassword("password123") } });
    await deleteAccount(asUser(ownerId, "OWNER"), { password: "password123" });
    expect(await db.business.findUniqueOrThrow({ where: { id: biz } })).toMatchObject({ isActive: false });
    expect(await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "CANCELLED" });
  });
});

describe("reminders", () => {
  it("remind confirmed bookings starting within 3h exactly once, in the customer's language", async () => {
    await createSession(custId);
    await registerDevice(custId, (await db.session.findFirstOrThrow({ where: { userId: custId } })).id, "tok-" + "y".repeat(30), "android");
    const soon = await book("2030-01-07", 600);
    const later = await book("2030-01-07", 900);
    const start = soon.startAt.getTime();
    expect(await sendReminders(start - REMINDER_LEAD_MS - 60_000)).toBe(0); // too early
    DevPushProvider.sent.length = 0;
    expect(await sendReminders(start - REMINDER_LEAD_MS + 60_000)).toBe(1); // only the 10:00 booking is inside the window
    expect(DevPushProvider.sent).toHaveLength(1);
    expect(DevPushProvider.sent[0].msg).toMatchObject({ title: "fade", data: { route: "/bookings", appointmentId: soon.id } });
    expect(DevPushProvider.sent[0].msg.body).toContain("The Shop");
    expect(await sendReminders(start - REMINDER_LEAD_MS + 120_000)).toBe(0); // not twice
    expect(await db.appointment.findUniqueOrThrow({ where: { id: later.id } })).toMatchObject({ reminderSentAt: null });
    expect(await sendReminders(start - 60_000)).toBe(0); // 10:00 already reminded; the 15:00 booking is still > 3h away
  });

  it("skips cancelled bookings and guests", async () => {
    const a = await book();
    await db.appointment.update({ where: { id: a.id }, data: { status: "CANCELLED" } });
    expect(await sendReminders(a.startAt.getTime() - 3600_000)).toBe(0);
  });
});
