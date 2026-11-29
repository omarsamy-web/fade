import { beforeEach, describe, expect, it } from "vitest";
import { cairoToUtcMs } from "@/lib/time";
import { db } from "@/server/db";
import { createSession, getSessionUser, type SessionUser } from "@/server/auth/session";
import { createBooking } from "@/server/services/booking";
import * as ba from "@/server/services/business-admin";

const NOW = Date.parse("2030-01-01T00:00:00Z");
const DATE = "2030-01-07";
const at = (min: number) => new Date(cairoToUtcMs(DATE, min));
let biz: string, bizB: string, cat: string, s1: string, barber: string, ownerA: SessionUser, ownerB: SessionUser, cust: SessionUser, admin: SessionUser;

const asUser = async (id: string) => (await getSessionUser((await createSession(id)).token))!;
const book = (o = {}) => createBooking({ businessId: biz, serviceIds: [s1], barberId: barber, startAt: at(600), customerName: "Mona", customerPhone: "01012345678", customerId: cust.id, nowMs: NOW, ...o });

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory","PlatformSetting","AuditLog" RESTART IDENTITY CASCADE`);
  const mk = (email: string, role: "CUSTOMER" | "OWNER" | "ADMIN") => db.user.create({ data: { name: email, email, role } });
  const [a, b, c, d] = await Promise.all([mk("a@x.co", "OWNER"), mk("b@x.co", "OWNER"), mk("c@x.co", "CUSTOMER"), mk("adm@x.co", "ADMIN")]);
  [ownerA, ownerB, cust, admin] = await Promise.all([asUser(a.id), asUser(b.id), asUser(c.id), asUser(d.id)]);
  cat = (await db.serviceCategory.create({ data: { slug: "c", nameAr: "ق", nameEn: "C" } })).id;
  const mkBiz = (ownerId: string, slug: string) => db.business.create({ data: { ownerId, slug, nameAr: "ص", nameEn: slug, phone: "+201012345678", verification: "APPROVED", autoConfirm: false } });
  biz = (await mkBiz(a.id, "a")).id; bizB = (await mkBiz(b.id, "b")).id;
  for (const wd of [0, 1, 2, 3, 4]) await db.workingHours.create({ data: { businessId: biz, weekday: wd, startMin: 600, endMin: 1080 } });
  s1 = (await ba.createService(biz, { categoryId: cat, nameAr: "ق", nameEn: "Cut", price: 100, durationMin: 30 }, a.id)).id;
  barber = (await ba.createBarber(biz, { nameAr: "ا", nameEn: "A", serviceIds: [s1] }, a.id)).id;
  await db.platformSetting.create({ data: { key: "commission_percent", value: "10" } });
});

describe("tenant isolation", () => {
  it("owners resolve only their business; customers are forbidden; admin must name one", async () => {
    expect((await ba.resolveBusiness(ownerA)).business.id).toBe(biz);
    await expect(ba.resolveBusiness(ownerA, bizB)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ba.resolveBusiness(cust)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(ba.resolveBusiness(null)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await expect(ba.resolveBusiness(admin)).rejects.toMatchObject({ code: "VALIDATION" });
    expect((await ba.resolveBusiness(admin, bizB)).business.id).toBe(bizB);
  });
  it("cross-business ids are not found", async () => {
    const other = (await ba.createService(bizB, { categoryId: cat, nameAr: "ق", nameEn: "X", price: 10, durationMin: 10 }, ownerB.id)).id;
    await expect(ba.updateService(biz, other, { price: 1 }, ownerA.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(ba.deleteService(biz, other, ownerA.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(ba.updateBarber(biz, barber, { serviceIds: [other] }, ownerA.id)).rejects.toMatchObject({ code: "VALIDATION" });
    const a = await book();
    await expect(ba.transitionAppointment(bizB, a.id, "confirm", ownerB.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("services and team", () => {
  it("validates discount, maintains min price, archives used services", async () => {
    await expect(ba.createService(biz, { categoryId: cat, nameAr: "ق", nameEn: "Bad", price: 50, discountPrice: 60, durationMin: 10 }, ownerA.id)).rejects.toMatchObject({ code: "VALIDATION" });
    const cheap = await ba.createService(biz, { categoryId: cat, nameAr: "ق", nameEn: "Cheap", price: 40, discountPrice: 30, durationMin: 10 }, ownerA.id);
    expect(Number((await db.business.findUniqueOrThrow({ where: { id: biz } })).minPrice)).toBe(30);
    expect(await ba.deleteService(biz, cheap.id, ownerA.id)).toEqual({ archived: false });
    expect(Number((await db.business.findUniqueOrThrow({ where: { id: biz } })).minPrice)).toBe(100);
    await book();
    expect(await ba.deleteService(biz, s1, ownerA.id)).toEqual({ archived: true });
    expect((await db.service.findUniqueOrThrow({ where: { id: s1 } })).isActive).toBe(false);
  });
  it("validates and stores barber schedules (overlaps rejected) and affects availability", async () => {
    await expect(ba.setBarberSchedule(biz, barber, { hours: [{ weekday: 1, startMin: 600, endMin: 700 }, { weekday: 1, startMin: 650, endMin: 800 }], breaks: [] }, ownerA.id)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(ba.setBarberSchedule(biz, barber, { hours: [{ weekday: 1, startMin: 700, endMin: 600 }], breaks: [] }, ownerA.id)).rejects.toMatchObject({ code: "VALIDATION" });
    await ba.setBarberSchedule(biz, barber, { hours: [{ weekday: 1, startMin: 720, endMin: 780 }], breaks: [] }, ownerA.id);
    await expect(book({ startAt: at(600) })).rejects.toThrow("SLOT_UNAVAILABLE"); // outside barber's own hours
    await expect(book({ startAt: at(720) })).resolves.toBeTruthy();
  });
  it("business hours and holidays editable", async () => {
    await ba.setBusinessHours(biz, [{ weekday: 1, startMin: 900, endMin: 960 }], ownerA.id);
    await expect(book({ startAt: at(600) })).rejects.toThrow("SLOT_UNAVAILABLE");
    await ba.setBusinessHours(biz, [{ weekday: 1, startMin: 600, endMin: 1080 }], ownerA.id);
    const h = await ba.addHoliday(biz, DATE);
    await expect(book()).rejects.toThrow("SLOT_UNAVAILABLE");
    await ba.removeHoliday(biz, h.id);
    await expect(book()).resolves.toBeTruthy();
  });
  it("business settings: phone normalised/validated, location upsert", async () => {
    await expect(ba.updateBusiness(biz, { phone: "123" }, ownerA.id)).rejects.toMatchObject({ code: "VALIDATION" });
    await ba.updateBusiness(biz, { phone: "01112345678", cancelWindowHours: 5 }, ownerA.id);
    const b = await db.business.findUniqueOrThrow({ where: { id: biz } });
    expect(b.phone).toBe("+201112345678"); expect(b.cancelWindowHours).toBe(5);
  });
});

describe("appointment lifecycle", () => {
  it("follows the state machine and settles cash + commission on completion", async () => {
    const a = await book();
    expect(a.status).toBe("PENDING"); // autoConfirm false
    await expect(ba.transitionAppointment(biz, a.id, "complete", ownerA.id, { nowMs: a.startAt.getTime() + 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    await ba.transitionAppointment(biz, a.id, "confirm", ownerA.id);
    await expect(ba.transitionAppointment(biz, a.id, "confirm", ownerA.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(ba.transitionAppointment(biz, a.id, "complete", ownerA.id, { nowMs: NOW })).rejects.toThrow("NOT_STARTED");
    await ba.transitionAppointment(biz, a.id, "complete", ownerA.id, { nowMs: a.startAt.getTime() + 1 });
    const pay = await db.payment.findFirstOrThrow({ where: { appointmentId: a.id }, include: { transactions: true } });
    expect(pay.status).toBe("PAID");
    expect(pay.transactions.map((t) => [t.type, Number(t.amount)]).sort()).toEqual([["CHARGE", 100], ["COMMISSION", 10]]);
    const n = await db.notification.count({ where: { userId: cust.id } });
    expect(n).toBeGreaterThanOrEqual(1);
    expect(await db.auditLog.count({ where: { action: "appointment.complete" } })).toBe(1);
  });
  it("reject frees the slot; no-show only after start", async () => {
    const a = await book();
    await ba.transitionAppointment(biz, a.id, "reject", ownerA.id, { reason: "full" });
    await expect(book()).resolves.toBeTruthy();
    const b = await db.appointment.findFirstOrThrow({ where: { status: "PENDING" } });
    await ba.transitionAppointment(biz, b.id, "confirm", ownerA.id);
    await ba.transitionAppointment(biz, b.id, "no_show", ownerA.id, { nowMs: b.startAt.getTime() + 60_000 });
    expect((await db.appointment.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("NO_SHOW");
  });
  it("walk-ins are confirmed, need no notice, and still cannot double-book", async () => {
    const w = await book({ source: "WALK_IN", customerId: null, customerName: "Walk In", nowMs: at(600).getTime() + 5 * 60_000 });
    expect(w.status).toBe("CONFIRMED"); expect(w.source).toBe("WALK_IN"); expect(w.customerId).toBeNull();
    await expect(book({ source: "WALK_IN", customerId: null })).rejects.toThrow("SLOT_UNAVAILABLE");
  });
  it("lists with barber/status filters", async () => {
    const a = await book(); await book({ startAt: at(660) });
    await ba.transitionAppointment(biz, a.id, "reject", ownerA.id);
    const range = { from: at(0), to: at(1440) };
    expect(await ba.listAppointments(biz, range)).toHaveLength(2);
    expect(await ba.listAppointments(biz, { ...range, status: "PENDING" })).toHaveLength(1);
    expect(await ba.listAppointments(biz, { ...range, barberId: "nope" })).toHaveLength(0);
  });
});

describe("overview and analytics", () => {
  it("computes revenue, cancellation rate, popular services, retention", async () => {
    const a1 = await book({ startAt: at(600) }); const a2 = await book({ startAt: at(660) }); const a3 = await book({ startAt: at(720) });
    for (const a of [a1, a2]) { await ba.transitionAppointment(biz, a.id, "confirm", ownerA.id); await ba.transitionAppointment(biz, a.id, "complete", ownerA.id, { nowMs: a.startAt.getTime() + 1 }); }
    await ba.transitionAppointment(biz, a3.id, "reject", ownerA.id);
    const later = at(1400).getTime();
    const o = await ba.overview(biz, later);
    expect(o.totalBookings).toBe(3); expect(o.completedCount).toBe(2); expect(o.revenue).toBe(200);
    expect(o.cancellationRate).toBeCloseTo(1 / 3);
    const an = await ba.analytics(biz, 30, later);
    expect(an.revenue).toBe(200);
    expect(an.popularServices[0]).toEqual({ name: "Cut", count: 2 });
    expect(an.retention).toMatchObject({ customers: 1, returning: 1, rate: 1 });
    expect(an.daily).toEqual([{ date: DATE, revenue: 200, bookings: 3 }]);
    expect(an.statusCounts).toMatchObject({ COMPLETED: 2, CANCELLED: 1 });
  });
});
