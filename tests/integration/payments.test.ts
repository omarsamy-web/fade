import { beforeEach, describe, expect, it } from "vitest";
import { cairoToUtcMs } from "@/lib/time";
import { db } from "@/server/db";
import { createSession, getSessionUser, type SessionUser } from "@/server/auth/session";
import { DevSmsProvider } from "@/server/providers/sms";
import { setPaymentProvider } from "@/server/providers/payments";
import { MockPaymentProvider } from "@/server/providers/payments/mock";
import { cancelBooking, createBooking } from "@/server/services/booking";
import { applyPaymentEvent, expireUnpaidBookings, PAYMENT_WINDOW_MS } from "@/server/services/payments";
import { transitionAppointment } from "@/server/services/business-admin";

const NOW = Date.parse("2030-01-01T00:00:00Z");
const at = (min: number) => new Date(cairoToUtcMs("2030-01-07", min));
let biz: string, svc: string, barber: string, custId: string, ownerId: string, cust: SessionUser;

const book = (o: Partial<Parameters<typeof createBooking>[0]> = {}) =>
  createBooking({ businessId: biz, serviceIds: [svc], barberId: barber, startAt: at(600), customerName: "Mona", customerPhone: "01012345678", customerId: custId, nowMs: NOW, paymentMethod: "ONLINE", ...o });
const paid = (ref: string, amount?: number) => applyPaymentEvent("mock", { providerRef: ref, status: "PAID", amount }, NOW + 60_000);
const payment = (appointmentId: string) => db.payment.findFirstOrThrow({ where: { appointmentId } });

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory","Coupon","PlatformSetting" RESTART IDENTITY CASCADE`);
  setPaymentProvider(new MockPaymentProvider("http://app.test"));
  MockPaymentProvider.refunds.length = 0;
  DevSmsProvider.sent.length = 0;
  const c = await db.user.create({ data: { name: "c", email: "c@x.co", phone: "+201012345678" } });
  const o = await db.user.create({ data: { name: "o", email: "o@x.co", role: "OWNER" } });
  custId = c.id; ownerId = o.id;
  const cat = await db.serviceCategory.create({ data: { slug: "c", nameAr: "ق", nameEn: "C" } });
  biz = (await db.business.create({ data: { ownerId, slug: "b", nameAr: "ص", nameEn: "B", phone: "+201012345678", verification: "APPROVED", minNoticeMinutes: 60, acceptsOnlinePayment: true } })).id;
  for (const wd of [0, 1, 2, 3, 4]) await db.workingHours.create({ data: { businessId: biz, weekday: wd, startMin: 600, endMin: 1080 } });
  svc = (await db.service.create({ data: { businessId: biz, categoryId: cat.id, nameAr: "خ", nameEn: "Cut", price: 100, durationMin: 30 } })).id;
  barber = (await db.barber.create({ data: { businessId: biz, nameAr: "A", nameEn: "A", services: { create: [{ serviceId: svc }] } } })).id;
  await db.platformSetting.create({ data: { key: "commission_percent", value: "10" } });
  cust = (await getSessionUser((await createSession(custId)).token))!;
});

describe("online booking", () => {
  it("holds the slot as PENDING with a deadline and returns a checkout URL; no notification until paid", async () => {
    const a = await book();
    expect(a.status).toBe("PENDING");
    expect(a.redirectUrl).toMatch(/\/pay\/mock\/mock_/);
    expect(a.paymentDeadline!.getTime()).toBe(NOW + PAYMENT_WINDOW_MS);
    const p = await payment(a.id);
    expect(p).toMatchObject({ method: "ONLINE", status: "PENDING", provider: "mock", providerRef: `mock_${p.id}` });
    expect(DevSmsProvider.sent).toHaveLength(0);
    await expect(book({ customerName: "Other" })).rejects.toThrow("SLOT_UNAVAILABLE"); // held slot cannot be double-booked
  });
  it("is refused when the business does not accept online payment or no provider is configured", async () => {
    await db.business.update({ where: { id: biz }, data: { acceptsOnlinePayment: false } });
    await expect(book()).rejects.toThrow("ONLINE_PAYMENT_UNAVAILABLE");
    await db.business.update({ where: { id: biz }, data: { acceptsOnlinePayment: true } });
    setPaymentProvider(null);
    await expect(book()).rejects.toThrow("ONLINE_PAYMENT_UNAVAILABLE");
  });
  it("releases the slot if the provider cannot create a charge", async () => {
    setPaymentProvider({ name: "mock", createCharge: async () => { throw new Error("down"); }, parseWebhook: () => ({ status: "PENDING" }) });
    await expect(book()).rejects.toThrow("ONLINE_PAYMENT_UNAVAILABLE");
    setPaymentProvider(new MockPaymentProvider("http://app.test"));
    await expect(book()).resolves.toBeTruthy(); // slot is free again
  });
});

describe("payment webhooks", () => {
  it("PAID confirms the booking, records charge + commission, notifies once, and is idempotent", async () => {
    const a = await book();
    const ref = (await payment(a.id)).providerRef!;
    expect(await paid(ref, 100)).toBe("applied");
    expect(await paid(ref, 100)).toBe("ignored"); // provider retry
    const appt = await db.appointment.findUniqueOrThrow({ where: { id: a.id } });
    expect(appt).toMatchObject({ status: "CONFIRMED", paymentDeadline: null });
    const tx = await db.transaction.findMany({ where: { paymentId: (await payment(a.id)).id }, orderBy: { type: "asc" } });
    expect(tx.map((t) => [t.type, t.amount.toString()])).toEqual([["CHARGE", "100"], ["COMMISSION", "10"]]);
    expect(DevSmsProvider.sent.length + (await db.notification.count({ where: { channel: "WHATSAPP" } }))).toBeGreaterThan(0);
    expect(await db.notification.count({ where: { userId: custId, channel: "IN_APP" } })).toBe(1);
  });
  it("ignores an amount mismatch and unknown references", async () => {
    const a = await book();
    const ref = (await payment(a.id)).providerRef!;
    expect(await paid(ref, 1)).toBe("ignored");
    expect((await payment(a.id)).status).toBe("PENDING");
    expect(await paid("mock_nope")).toBe("ignored");
    expect((await db.auditLog.findMany({ where: { action: "payment.amount_mismatch" } })).length).toBe(1);
  });
  it("FAILED cancels the booking and frees the slot", async () => {
    const a = await book();
    const ref = (await payment(a.id)).providerRef!;
    expect(await applyPaymentEvent("mock", { providerRef: ref, status: "FAILED" }, NOW)).toBe("applied");
    expect(await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "CANCELLED", cancelReason: "PAYMENT_FAILED" });
    expect((await payment(a.id)).status).toBe("FAILED");
    await expect(book()).resolves.toBeTruthy();
  });
  it("concurrent duplicate PAID deliveries produce exactly one charge", async () => {
    const a = await book();
    const ref = (await payment(a.id)).providerRef!;
    const r = await Promise.all([paid(ref), paid(ref), paid(ref)]);
    expect(r.filter((x) => x === "applied")).toHaveLength(1);
    expect(await db.transaction.count({ where: { type: "CHARGE" } })).toBe(1);
  });
});

describe("expiry", () => {
  it("cancels unpaid bookings past the deadline and leaves fresh ones", async () => {
    const a = await book();
    const b = await book({ startAt: at(660) });
    await db.appointment.update({ where: { id: a.id }, data: { paymentDeadline: new Date(NOW - 1000) } });
    expect(await expireUnpaidBookings(NOW)).toBe(1);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("CANCELLED");
    expect((await db.appointment.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PENDING");
    expect(await expireUnpaidBookings(NOW)).toBe(0);
  });
  it("creating a booking frees expired holds on the same slot", async () => {
    const a = await book();
    await db.appointment.update({ where: { id: a.id }, data: { paymentDeadline: new Date(NOW - 1000) } });
    await expect(book({ customerName: "Next" })).resolves.toBeTruthy();
  });
  it("a payment that arrives after expiry is refunded, not confirmed", async () => {
    const a = await book();
    const ref = (await payment(a.id)).providerRef!;
    await db.appointment.update({ where: { id: a.id }, data: { paymentDeadline: new Date(NOW - 1000) } });
    await expireUnpaidBookings(NOW);
    expect(await paid(ref, 100)).toBe("applied");
    expect((await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("CANCELLED");
    expect((await payment(a.id)).status).toBe("REFUNDED");
    expect(MockPaymentProvider.refunds).toEqual([{ ref, amount: 100 }]);
  });
});

describe("refunds", () => {
  it("cancelling a paid booking refunds via the provider and reverses commission", async () => {
    const a = await book();
    const ref = (await payment(a.id)).providerRef!;
    await paid(ref, 100);
    await cancelBooking(cust, a.id, "x", NOW + 1000);
    expect((await payment(a.id)).status).toBe("REFUNDED");
    expect(MockPaymentProvider.refunds).toEqual([{ ref, amount: 100 }]);
    const c = await db.transaction.aggregate({ where: { type: "COMMISSION" }, _sum: { amount: true } });
    expect(c._sum.amount!.toString()).toBe("0");
  });
  it("owner cancel also refunds; providers without refund API flag a manual refund", async () => {
    const a = await book();
    await paid((await payment(a.id)).providerRef!, 100);
    setPaymentProvider({ name: "mock", createCharge: async () => ({ providerRef: "", redirectUrl: "" }), parseWebhook: () => ({ status: "PENDING" }) });
    await transitionAppointment(biz, a.id, "cancel", ownerId, { nowMs: NOW });
    expect((await payment(a.id)).status).toBe("PAID");
    expect(await db.auditLog.count({ where: { action: "refund.manual_required" } })).toBe(1);
  });
});
