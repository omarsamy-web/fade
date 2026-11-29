import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { createSession, getSessionUser, type SessionUser } from "@/server/auth/session";
import { cairoToUtcMs } from "@/lib/time";
import { getAvailability } from "@/server/services/availability";
import { cancelBooking, createBooking, rescheduleBooking } from "@/server/services/booking";

const NOW = Date.parse("2030-01-01T00:00:00Z");
const DATE = "2030-01-07"; // Monday
const at = (min: number) => new Date(cairoToUtcMs(DATE, min));
const fails = (p: Promise<unknown>, msg: string) => expect(p).rejects.toThrow(msg);

let biz: string, s1: string, s2: string, barberA: string, barberB: string, custId: string, ownerId: string, other: string;
let cust: SessionUser, owner: SessionUser, stranger: SessionUser;

const asUser = async (id: string) => (await getSessionUser((await createSession(id)).token))!;
const book = (o: Partial<Parameters<typeof createBooking>[0]> = {}) =>
  createBooking({ businessId: biz, serviceIds: [s1], barberId: "any", startAt: at(600), customerName: "Mona", customerPhone: "01012345678", customerId: custId, nowMs: NOW, ...o });

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory","Coupon" RESTART IDENTITY CASCADE`);
  const mkUser = (email: string, role: "CUSTOMER" | "OWNER" = "CUSTOMER") => db.user.create({ data: { name: email, email, role } });
  [custId, ownerId, other] = (await Promise.all([mkUser("c@x.co"), mkUser("o@x.co", "OWNER"), mkUser("z@x.co")])).map((u) => u.id);
  const cat = await db.serviceCategory.create({ data: { slug: "c", nameAr: "ق", nameEn: "C" } });
  const b = await db.business.create({ data: { ownerId, slug: "b", nameAr: "ص", nameEn: "B", phone: "+201012345678", verification: "APPROVED", cancelWindowHours: 2, minNoticeMinutes: 60 } });
  biz = b.id;
  for (const wd of [0, 1, 2, 3, 4]) await db.workingHours.create({ data: { businessId: biz, weekday: wd, startMin: 600, endMin: 1080 } });
  const sv = (nameEn: string, price: number, durationMin: number, discountPrice?: number) => db.service.create({ data: { businessId: biz, categoryId: cat.id, nameAr: "خ", nameEn, price, discountPrice, durationMin } });
  s1 = (await sv("Cut", 100, 30)).id;
  s2 = (await sv("Cut+Beard", 200, 60, 180)).id;
  const mkBarber = (n: string) => db.barber.create({ data: { businessId: biz, nameAr: n, nameEn: n, services: { create: [{ serviceId: s1 }, { serviceId: s2 }] } } });
  barberA = (await mkBarber("A")).id;
  barberB = (await mkBarber("B")).id;
  await db.break.create({ data: { barberId: barberA, weekday: 1, startMin: 840, endMin: 900 } });
  [cust, owner, stranger] = await Promise.all([asUser(custId), asUser(ownerId), asUser(other)]);
});

describe("availability API logic", () => {
  it("lists slots, merges barbers for 'any', and drops booked slots per barber", async () => {
    const a = (await getAvailability({ businessId: biz, serviceIds: [s1], barberId: "any", date: DATE, nowMs: NOW }))!;
    const at10 = a.slots.find((s) => s.startAt === at(600).toISOString())!;
    expect(at10.barberIds.sort()).toEqual([barberA, barberB].sort());
    await book({ barberId: barberA });
    const b = (await getAvailability({ businessId: biz, serviceIds: [s1], barberId: "any", date: DATE, nowMs: NOW }))!;
    expect(b.slots.find((s) => s.startAt === at(600).toISOString())!.barberIds).toEqual([barberB]);
    const onlyA = (await getAvailability({ businessId: biz, serviceIds: [s1], barberId: barberA, date: DATE, nowMs: NOW }))!;
    expect(onlyA.slots.find((s) => s.startAt === at(600).toISOString())).toBeUndefined();
    // barber A's break 14:00-15:00 on Monday
    expect(onlyA.slots.find((s) => s.startAt === at(840).toISOString())).toBeUndefined();
  });
  it("respects holidays and days off", async () => {
    await db.holiday.create({ data: { businessId: biz, date: new Date(DATE + "T00:00:00Z") } });
    expect((await getAvailability({ businessId: biz, serviceIds: [s1], date: DATE, nowMs: NOW }))!.slots).toEqual([]);
  });
});

describe("createBooking", () => {
  it("books, snapshots price (discount used), creates cash payment, auto-confirms", async () => {
    const a = await book({ serviceIds: [s1, s2] });
    expect(a.status).toBe("CONFIRMED");
    expect(Number(a.total)).toBe(280);
    expect(a.endAt.getTime() - a.startAt.getTime()).toBe(90 * 60_000);
    expect(a.items).toHaveLength(2);
    expect(await db.payment.count({ where: { appointmentId: a.id, method: "CASH" } })).toBe(1);
  });
  it("uses PENDING when owner requires manual confirmation", async () => {
    await db.business.update({ where: { id: biz }, data: { autoConfirm: false } });
    expect((await book()).status).toBe("PENDING");
  });
  it("rejects booking outside working hours, in the past, unavailable barber, invalid phone", async () => {
    await fails(book({ startAt: at(540) }), "SLOT_UNAVAILABLE"); // 09:00 before opening
    await fails(book({ startAt: at(1070) }), "SLOT_UNAVAILABLE"); // 17:50 would end after closing
    await fails(book({ startAt: at(600), nowMs: Date.parse("2030-01-07T08:00:00Z") }), "SLOT_UNAVAILABLE"); // inside min notice
    await fails(book({ barberId: barberA, startAt: at(840) }), "SLOT_UNAVAILABLE"); // break
    await fails(book({ startAt: new Date(cairoToUtcMs("2030-01-11", 600)) }), "SLOT_UNAVAILABLE"); // Friday closed
    await fails(book({ customerPhone: "12345" }), "Invalid Egyptian phone");
  });
  it("rejects barber on day off and non-offered service/barber", async () => {
    await db.dayOff.create({ data: { barberId: barberA, startAt: at(0), endAt: at(1440) } });
    await fails(book({ barberId: barberA }), "SLOT_UNAVAILABLE");
    await expect(book({ barberId: "any" })).resolves.toMatchObject({ barberId: barberB });
    await fails(book({ serviceIds: ["nope"] }), "unavailable");
  });
  it("two customers racing for the same barber and slot: exactly one wins", async () => {
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => book({ barberId: barberA, startAt: at(660) })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results) if (r.status === "rejected") expect(String(r.reason.message)).toContain("SLOT_UNAVAILABLE");
    expect(await db.appointment.count({ where: { barberId: barberA, startAt: at(660) } })).toBe(1);
  });
  it("'any barber' racing: capacity equals number of barbers", async () => {
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => book({ startAt: at(720) })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const barbers = (await db.appointment.findMany({ where: { startAt: at(720) } })).map((a) => a.barberId).sort();
    expect(barbers).toEqual([barberA, barberB].sort());
  });
  it("overlapping (not identical) bookings are also blocked", async () => {
    await book({ barberId: barberA, startAt: at(600), serviceIds: [s2] }); // 10:00-11:00
    await fails(book({ barberId: barberA, startAt: at(630) }), "SLOT_UNAVAILABLE");
    await expect(book({ barberId: barberA, startAt: at(660) })).resolves.toBeTruthy();
  });
  it("coupons: applies percent discount and enforces maxUses atomically", async () => {
    await db.coupon.create({ data: { code: "SAVE10", kind: "PERCENT", value: 10, maxUses: 1 } });
    const a = await book({ couponCode: "save10", barberId: barberA });
    expect(Number(a.discount)).toBe(10);
    expect(Number(a.total)).toBe(90);
    await fails(book({ couponCode: "SAVE10", barberId: barberB }), "INVALID_COUPON");
    await fails(book({ couponCode: "NOPE", barberId: barberB }), "INVALID_COUPON");
    // a failed booking must not consume a coupon
    expect((await db.coupon.findUniqueOrThrow({ where: { code: "SAVE10" } })).usedCount).toBe(1);
  });
});

describe("cancel and reschedule", () => {
  it("customer cancels outside the window; slot becomes bookable again", async () => {
    const a = await book({ barberId: barberA });
    await cancelBooking(cust, a.id, "plans changed", NOW);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("CANCELLED");
    await expect(book({ barberId: barberA })).resolves.toBeTruthy();
    await fails(cancelBooking(cust, a.id, undefined, NOW), "NOT_MODIFIABLE");
  });
  it("customer cannot cancel inside the cancellation window, owner can", async () => {
    const a = await book({ barberId: barberA });
    const soon = a.startAt.getTime() - 60 * 60_000; // 1h before, window is 2h
    await fails(cancelBooking(cust, a.id, undefined, soon), "WITHIN_CANCEL_WINDOW");
    await expect(cancelBooking(owner, a.id, "barber sick", soon)).resolves.toBeUndefined();
  });
  it("other users cannot see or cancel someone else's booking", async () => {
    const a = await book();
    await expect(cancelBooking(stranger, a.id, undefined, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(rescheduleBooking(stranger, a.id, at(660), NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("reschedules to a free slot, refuses a taken one, frees the old slot", async () => {
    const a = await book({ barberId: barberA, startAt: at(600) });
    await book({ barberId: barberA, startAt: at(660) });
    await fails(rescheduleBooking(cust, a.id, at(660), NOW), "SLOT_UNAVAILABLE");
    const moved = await rescheduleBooking(cust, a.id, at(720), NOW);
    expect(moved.startAt.getTime()).toBe(at(720).getTime());
    await expect(book({ barberId: barberA, startAt: at(600) })).resolves.toBeTruthy();
  });
  it("can reschedule onto an overlapping part of its own old time", async () => {
    const a = await book({ barberId: barberA, startAt: at(600), serviceIds: [s2] }); // 10:00-11:00
    const moved = await rescheduleBooking(cust, a.id, at(630), NOW);
    expect(moved.startAt.getTime()).toBe(at(630).getTime());
  });
});
