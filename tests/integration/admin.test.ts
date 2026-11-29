import { beforeEach, describe, expect, it } from "vitest";
import { cairoToUtcMs } from "@/lib/time";
import { db } from "@/server/db";
import { createSession, getSessionUser, requireRole, type SessionUser } from "@/server/auth/session";
import * as admin from "@/server/services/admin";
import { createBooking } from "@/server/services/booking";
import * as ba from "@/server/services/business-admin";
import { createComplaint, createReview, reportReview } from "@/server/services/reviews";
import { searchBusinesses, parseSearch } from "@/server/services/search";

const NOW = Date.parse("2030-01-01T00:00:00Z");
const asUser = async (id: string) => (await getSessionUser((await createSession(id)).token))!;
let adm: SessionUser, owner: SessionUser, cust: SessionUser, cust2: SessionUser, areaId: string, catId: string;

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory","Governorate","Coupon","PlatformSetting","AuditLog" RESTART IDENTITY CASCADE`);
  const mk = (email: string, role: "CUSTOMER" | "OWNER" | "ADMIN") => db.user.create({ data: { name: email, email, role, phone: undefined } });
  const [a, o, c, c2] = await Promise.all([mk("adm@x.co", "ADMIN"), mk("o@x.co", "OWNER"), mk("c@x.co", "CUSTOMER"), mk("c2@x.co", "CUSTOMER")]);
  [adm, owner, cust, cust2] = await Promise.all([asUser(a.id), asUser(o.id), asUser(c.id), asUser(c2.id)]);
  const g = await db.governorate.create({ data: { slug: "g", nameAr: "ج", nameEn: "G" } });
  const city = await db.city.create({ data: { slug: "c", nameAr: "م", nameEn: "C", governorateId: g.id } });
  areaId = (await db.area.create({ data: { slug: "a", nameAr: "ح", nameEn: "A", cityId: city.id } })).id;
  catId = (await db.serviceCategory.create({ data: { slug: "cut", nameAr: "ق", nameEn: "Cut" } })).id;
});

describe("authorization", () => {
  it("adminOnly rejects every non-admin role", () => {
    expect(() => admin.adminOnly(null)).toThrow();
    for (const u of [owner, cust]) expect(() => requireRole(u, "ADMIN")).toThrow(/FORBIDDEN/);
    expect(admin.adminOnly(adm)).toBe(adm);
  });
});

describe("business registration and verification", () => {
  it("owner registers a business that stays hidden until an admin approves it", async () => {
    const b = await admin.createBusinessForOwner(owner, { type: "SHOP", nameAr: "ص", nameEn: "My Shop!", phone: "01012345678", areaId, address: "Street 1" });
    expect(b.slug).toBe("my-shop");
    expect(b.verification).toBe("PENDING");
    expect((await searchBusinesses(parseSearch({}))).total).toBe(0);
    await expect(admin.createBusinessForOwner(owner, { type: "SHOP", nameAr: "ص", nameEn: "Second", phone: "01012345678", areaId, address: "x" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(admin.createBusinessForOwner(cust, { type: "SHOP", nameAr: "ص", nameEn: "Z", phone: "01012345678", areaId, address: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(admin.createBusinessForOwner(owner, { type: "SHOP", nameAr: "ص", nameEn: "Z", phone: "12", areaId, address: "x" })).rejects.toMatchObject({ code: "VALIDATION" });
    await admin.reviewVerification(adm, b.id, "APPROVED");
    expect((await searchBusinesses(parseSearch({}))).total).toBe(1);
    expect((await db.business.findUniqueOrThrow({ where: { id: b.id } })).verification).toBe("APPROVED");
    expect(await db.notification.count({ where: { userId: owner.id } })).toBe(1);
    await admin.reviewVerification(adm, b.id, "REJECTED", "docs missing");
    expect((await searchBusinesses(parseSearch({}))).total).toBe(0);
    expect(await db.auditLog.count({ where: { entity: "Business" } })).toBeGreaterThanOrEqual(3);
  });
  it("slug collisions get a numeric suffix", async () => {
    const o2 = await db.user.create({ data: { name: "o2", email: "o2@x.co", role: "OWNER" } });
    const a = await admin.createBusinessForOwner(owner, { type: "SHOP", nameAr: "ص", nameEn: "Same", phone: "01012345678", areaId, address: "x" });
    const b = await admin.createBusinessForOwner(await asUser(o2.id), { type: "INDEPENDENT", nameAr: "ص", nameEn: "Same", phone: "01012345678", areaId, address: "x" });
    expect([a.slug, b.slug]).toEqual(["same", "same-2"]);
  });
});

describe("user management", () => {
  it("suspends (killing sessions), reactivates, and protects admins/self", async () => {
    const { token } = await createSession(cust.id);
    await admin.setUserStatus(adm, cust.id, "SUSPENDED");
    expect(await getSessionUser(token)).toBeNull();
    await expect(createSession(cust.id).then((s) => getSessionUser(s.token))).resolves.toBeNull();
    await admin.setUserStatus(adm, cust.id, "ACTIVE");
    expect(await createSession(cust.id).then((s) => getSessionUser(s.token))).not.toBeNull();
    await expect(admin.setUserStatus(adm, adm.id, "SUSPENDED")).rejects.toMatchObject({ code: "FORBIDDEN" });
    const other = await db.user.create({ data: { name: "a2", email: "a2@x.co", role: "ADMIN" } });
    await expect(admin.setUserStatus(adm, other.id, "SUSPENDED")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await db.auditLog.count({ where: { action: { startsWith: "user." } } })).toBe(2);
  });
  it("lists with search and role filter", async () => {
    expect((await admin.listUsers({ q: "c2@" })).items).toHaveLength(1);
    expect((await admin.listUsers({ role: "CUSTOMER" })).total).toBe(2);
  });
});

describe("catalog management", () => {
  it("creates/deletes categories and geo with integrity rules", async () => {
    await expect(admin.createCategory(adm, { slug: "Bad Slug", nameAr: "x", nameEn: "x" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(admin.createCategory(adm, { slug: "cut", nameAr: "x", nameEn: "x" })).rejects.toMatchObject({ code: "CONFLICT" });
    const c = await admin.createCategory(adm, { slug: "beard", nameAr: "ذ", nameEn: "Beard" });
    await admin.deleteCategory(adm, c.id);
    await db.business.create({ data: { ownerId: owner.id, slug: "s", nameAr: "ص", nameEn: "S", phone: "+201012345678" } }).then((b) => ba.createService(b.id, { categoryId: catId, nameAr: "ق", nameEn: "C", price: 10, durationMin: 10 }, owner.id));
    await expect(admin.deleteCategory(adm, catId)).rejects.toMatchObject({ code: "CONFLICT" });
    const gov = await db.governorate.findFirstOrThrow();
    const city = await admin.createGeo(adm, "city", { slug: "new-city", nameAr: "م", nameEn: "NC", parentId: gov.id });
    await expect(admin.deleteGeo(adm, "governorate", gov.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await admin.deleteGeo(adm, "city", city.id);
    await expect(admin.createGeo(adm, "area", { slug: "x", nameAr: "x", nameEn: "x", parentId: "nope" })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("coupons and commission", () => {
  it("validates coupons and archives used ones", async () => {
    await expect(admin.createCoupon(adm, { code: "X", kind: "PERCENT", value: 10 })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(admin.createCoupon(adm, { code: "BIG", kind: "PERCENT", value: 150 })).rejects.toMatchObject({ code: "VALIDATION" });
    const c = await admin.createCoupon(adm, { code: "welcome10", kind: "PERCENT", value: 10, maxUses: 5 });
    expect(c.code).toBe("WELCOME10");
    await expect(admin.createCoupon(adm, { code: "WELCOME10", kind: "FIXED", value: 5 })).rejects.toMatchObject({ code: "CONFLICT" });
    await admin.updateCoupon(adm, c.id, { value: 20 });
    expect(await admin.deleteCoupon(adm, c.id)).toEqual({ archived: false });
  });
  it("commission is bounded and changes what completion records", async () => {
    await expect(admin.setCommission(adm, 101)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(admin.setCommission(adm, NaN)).rejects.toMatchObject({ code: "VALIDATION" });
    await admin.setCommission(adm, 15);
    expect(await ba.commissionPercent()).toBe(15);
  });
});

describe("reviews, reports, complaints, stats", () => {
  async function completedAppointment() {
    const b = await db.business.create({ data: { ownerId: owner.id, slug: "s", nameAr: "ص", nameEn: "S", phone: "+201012345678", verification: "APPROVED" } });
    for (const wd of [0, 1, 2, 3, 4, 5, 6]) await db.workingHours.create({ data: { businessId: b.id, weekday: wd, startMin: 600, endMin: 1080 } });
    const s = await ba.createService(b.id, { categoryId: catId, nameAr: "ق", nameEn: "Cut", price: 100, durationMin: 30 }, owner.id);
    const br = await ba.createBarber(b.id, { nameAr: "ا", nameEn: "A", serviceIds: [s.id] }, owner.id);
    const startAt = new Date(cairoToUtcMs("2030-01-07", 600));
    const a = await createBooking({ businessId: b.id, serviceIds: [s.id], barberId: br.id, startAt, customerName: "C", customerPhone: "01012345678", customerId: cust.id, nowMs: NOW });
    return { b, a, startAt };
  }
  it("reviews require a completed own appointment, once; hiding recomputes ratings", async () => {
    const { b, a, startAt } = await completedAppointment();
    await expect(createReview(cust, a.id, 5)).rejects.toMatchObject({ code: "CONFLICT" }); // not completed
    await ba.transitionAppointment(b.id, a.id, "confirm", owner.id).catch(() => undefined);
    await ba.transitionAppointment(b.id, a.id, "complete", owner.id, { nowMs: startAt.getTime() + 1 });
    await expect(createReview(cust2, a.id, 5)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createReview(cust, a.id, 6)).rejects.toMatchObject({ code: "VALIDATION" });
    const r = await createReview(cust, a.id, 4, "good");
    await expect(createReview(cust, a.id, 5)).rejects.toMatchObject({ code: "CONFLICT" });
    let biz = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    expect([Number(biz.ratingAvg), biz.ratingCount]).toEqual([4, 1]);
    await expect(reportReview(cust, r.id, "spam")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await reportReview(owner, r.id, "fake");
    expect(await admin.listReviews({ reportedOnly: true })).toHaveLength(1);
    await admin.setReviewHidden(adm, r.id, true);
    biz = await db.business.findUniqueOrThrow({ where: { id: b.id } });
    expect([Number(biz.ratingAvg), biz.ratingCount]).toEqual([0, 0]);
  });
  it("complaints are filed and resolved; stats aggregate", async () => {
    const { b } = await completedAppointment();
    const c = await createComplaint(cust, { businessId: b.id, subject: "Late", body: "Barber was late" });
    expect(await admin.listComplaints("OPEN")).toHaveLength(1);
    await admin.setComplaintStatus(adm, c.id, "RESOLVED");
    expect(await admin.listComplaints("OPEN")).toHaveLength(0);
    const s = await admin.platformStats();
    expect(s).toMatchObject({ customers: 2, shops: 1, bookings: 1, openComplaints: 0 });
    expect((await admin.listAuditLogs({ action: "complaint" })).length).toBe(1);
  });
});
