import type { AppointmentStatus, ComplaintStatus, Prisma, Role, UserStatus, VerificationStatus } from "@prisma/client";
import { db } from "../db";
import { AppError } from "../errors";
import { audit, notifyUser } from "../audit";
import { destroyAllSessions, requireRole, type SessionUser } from "../auth/session";
import { recomputeRating } from "./catalog";

export const adminOnly = (u: SessionUser | null) => requireRole(u, "ADMIN");
export const PAGE = 20;

/* ----------------------------- overview ----------------------------- */
export async function platformStats() {
  const [customers, shops, pendingShops, bookings, completed, commission, charged, openComplaints, reportedReviews] = await Promise.all([
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.business.count(),
    db.business.count({ where: { verification: "PENDING" } }),
    db.appointment.count(),
    db.appointment.count({ where: { status: "COMPLETED" } }),
    db.transaction.aggregate({ where: { type: "COMMISSION" }, _sum: { amount: true } }),
    db.transaction.aggregate({ where: { type: "CHARGE" }, _sum: { amount: true } }),
    db.complaint.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
    db.reviewReport.count(),
  ]);
  return {
    customers, shops, pendingShops, bookings, completedBookings: completed, openComplaints, reportedReviews,
    platformRevenue: Number(commission._sum.amount ?? 0), grossVolume: Number(charged._sum.amount ?? 0),
  };
}

/* ------------------------------ users ------------------------------ */
export async function listUsers(f: { q?: string; role?: Role; status?: UserStatus; page?: number }) {
  const where: Prisma.UserWhereInput = {
    ...(f.role ? { role: f.role } : {}), ...(f.status ? { status: f.status } : {}),
    ...(f.q ? { OR: [{ name: { contains: f.q, mode: "insensitive" } }, { email: { contains: f.q, mode: "insensitive" } }, { phone: { contains: f.q } }] } : {}),
  };
  const page = Math.max(1, f.page ?? 1);
  const [total, items] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, select: { id: true, name: true, email: true, phone: true, role: true, status: true, createdAt: true } }),
  ]);
  return { total, items };
}

export async function setUserStatus(admin: SessionUser, userId: string, status: UserStatus) {
  if (admin.id === userId) throw new AppError("FORBIDDEN", "Cannot change your own status");
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u) throw new AppError("NOT_FOUND");
  if (u.role === "ADMIN") throw new AppError("FORBIDDEN", "Cannot suspend another admin");
  await db.user.update({ where: { id: userId }, data: { status } });
  if (status === "SUSPENDED") await destroyAllSessions(userId);
  await audit(admin.id, `user.${status === "SUSPENDED" ? "suspend" : "activate"}`, "User", userId);
}

/* --------------------------- verification --------------------------- */
export async function listBusinesses(f: { verification?: VerificationStatus; page?: number }) {
  const where: Prisma.BusinessWhereInput = f.verification ? { verification: f.verification } : {};
  const page = Math.max(1, f.page ?? 1);
  const [total, items] = await Promise.all([
    db.business.count({ where }),
    db.business.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { owner: { select: { name: true, email: true, phone: true } }, location: { include: { area: true } }, verificationDoc: true } }),
  ]);
  return { total, items };
}

export async function reviewVerification(admin: SessionUser, businessId: string, status: "APPROVED" | "REJECTED", note?: string) {
  const b = await db.business.findUnique({ where: { id: businessId } });
  if (!b) throw new AppError("NOT_FOUND");
  await db.$transaction([
    db.business.update({ where: { id: businessId }, data: { verification: status } }),
    db.businessVerification.upsert({ where: { businessId }, update: { status, note, reviewedById: admin.id, reviewedAt: new Date() }, create: { businessId, status, note, reviewedById: admin.id, reviewedAt: new Date() } }),
  ]);
  await audit(admin.id, `business.${status === "APPROVED" ? "approve" : "reject"}`, "Business", businessId, { note: note ?? null });
  await notifyUser(b.ownerId, "fade", status === "APPROVED" ? "Your business was approved and is now visible / تمت الموافقة على نشاطك وهو ظاهر الآن" : `Your business was not approved${note ? `: ${note}` : ""} / لم تتم الموافقة على نشاطك`);
}

export async function setBusinessActive(admin: SessionUser, businessId: string, isActive: boolean) {
  const r = await db.business.updateMany({ where: { id: businessId }, data: { isActive } });
  if (r.count !== 1) throw new AppError("NOT_FOUND");
  await audit(admin.id, isActive ? "business.activate" : "business.suspend", "Business", businessId);
}

/** Owner self-service: register a business (pending admin approval). One business per owner for now. */
export async function createBusinessForOwner(owner: SessionUser, i: { slug?: string; type: "SHOP" | "INDEPENDENT"; nameAr: string; nameEn: string; phone: string; areaId: string; address: string }) {
  requireRole(owner, "OWNER");
  const { normalizeEgyptPhone } = await import("@/lib/phone");
  const phone = normalizeEgyptPhone(i.phone);
  if (!phone) throw new AppError("VALIDATION", "Invalid Egyptian phone number");
  if (await db.business.findFirst({ where: { ownerId: owner.id }, select: { id: true } })) throw new AppError("CONFLICT", "Business already exists");
  if (!(await db.area.findUnique({ where: { id: i.areaId } }))) throw new AppError("VALIDATION", "Unknown area");
  const base = (i.slug ?? i.nameEn).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "shop";
  let slug = base;
  for (let n = 2; await db.business.findUnique({ where: { slug } }); n++) slug = `${base}-${n}`;
  const b = await db.business.create({
    data: { ownerId: owner.id, slug, type: i.type, nameAr: i.nameAr, nameEn: i.nameEn, phone, location: { create: { areaId: i.areaId, address: i.address } }, verificationDoc: { create: {} } },
  });
  await audit(owner.id, "business.register", "Business", b.id);
  return b;
}

/* ------------------------ categories & locations ------------------------ */
const slugOk = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
export async function createCategory(admin: SessionUser, i: { slug: string; nameAr: string; nameEn: string; sortOrder?: number }) {
  if (!slugOk(i.slug)) throw new AppError("VALIDATION", "Invalid slug");
  if (await db.serviceCategory.findUnique({ where: { slug: i.slug } })) throw new AppError("CONFLICT", "Slug exists");
  const c = await db.serviceCategory.create({ data: i });
  await audit(admin.id, "category.create", "ServiceCategory", c.id);
  return c;
}
export async function updateCategory(admin: SessionUser, id: string, i: { nameAr?: string; nameEn?: string; sortOrder?: number }) {
  await db.serviceCategory.update({ where: { id }, data: i }).catch(() => { throw new AppError("NOT_FOUND"); });
  await audit(admin.id, "category.update", "ServiceCategory", id);
}
export async function deleteCategory(admin: SessionUser, id: string) {
  if (await db.service.count({ where: { categoryId: id } })) throw new AppError("CONFLICT", "Category in use");
  const r = await db.serviceCategory.deleteMany({ where: { id } });
  if (r.count !== 1) throw new AppError("NOT_FOUND");
  await audit(admin.id, "category.delete", "ServiceCategory", id);
}

export type GeoKind = "governorate" | "city" | "area";
export async function createGeo(admin: SessionUser, kind: GeoKind, i: { slug: string; nameAr: string; nameEn: string; parentId?: string }) {
  if (!slugOk(i.slug)) throw new AppError("VALIDATION", "Invalid slug");
  const exists = kind === "governorate" ? await db.governorate.findUnique({ where: { slug: i.slug } }) : kind === "city" ? await db.city.findUnique({ where: { slug: i.slug } }) : await db.area.findUnique({ where: { slug: i.slug } });
  if (exists) throw new AppError("CONFLICT", "Slug exists");
  let row: { id: string };
  if (kind === "governorate") row = await db.governorate.create({ data: { slug: i.slug, nameAr: i.nameAr, nameEn: i.nameEn } });
  else {
    if (!i.parentId) throw new AppError("VALIDATION", "parentId required");
    if (kind === "city") {
      if (!(await db.governorate.findUnique({ where: { id: i.parentId } }))) throw new AppError("VALIDATION", "Unknown governorate");
      row = await db.city.create({ data: { slug: i.slug, nameAr: i.nameAr, nameEn: i.nameEn, governorateId: i.parentId } });
    } else {
      if (!(await db.city.findUnique({ where: { id: i.parentId } }))) throw new AppError("VALIDATION", "Unknown city");
      row = await db.area.create({ data: { slug: i.slug, nameAr: i.nameAr, nameEn: i.nameEn, cityId: i.parentId } });
    }
  }
  await audit(admin.id, `${kind}.create`, kind, row.id);
  return row;
}
export async function deleteGeo(admin: SessionUser, kind: GeoKind, id: string) {
  if (kind === "governorate" && (await db.city.count({ where: { governorateId: id } }))) throw new AppError("CONFLICT", "Has cities");
  if (kind === "city" && (await db.area.count({ where: { cityId: id } }))) throw new AppError("CONFLICT", "Has areas");
  if (kind === "area" && (await db.businessLocation.count({ where: { areaId: id } }))) throw new AppError("CONFLICT", "Area in use");
  const r = kind === "governorate" ? await db.governorate.deleteMany({ where: { id } }) : kind === "city" ? await db.city.deleteMany({ where: { id } }) : await db.area.deleteMany({ where: { id } });
  if (r.count !== 1) throw new AppError("NOT_FOUND");
  await audit(admin.id, `${kind}.delete`, kind, id);
}

/* ------------------------------ moderation ------------------------------ */
export async function listReviews(f: { reportedOnly?: boolean; page?: number }) {
  const where: Prisma.ReviewWhereInput = f.reportedOnly ? { reports: { some: {} } } : {};
  const page = Math.max(1, f.page ?? 1);
  return db.review.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { user: { select: { name: true } }, business: { select: { nameEn: true, slug: true } }, reports: true } });
}
export async function setReviewHidden(admin: SessionUser, id: string, isHidden: boolean) {
  const r = await db.review.findUnique({ where: { id } });
  if (!r) throw new AppError("NOT_FOUND");
  await db.review.update({ where: { id }, data: { isHidden } });
  await recomputeRating(r.businessId);
  await audit(admin.id, isHidden ? "review.hide" : "review.unhide", "Review", id);
}
export async function listComplaints(status?: ComplaintStatus) {
  return db.complaint.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true, email: true } }, business: { select: { nameEn: true } } } });
}
export async function setComplaintStatus(admin: SessionUser, id: string, status: ComplaintStatus) {
  const r = await db.complaint.updateMany({ where: { id }, data: { status } });
  if (r.count !== 1) throw new AppError("NOT_FOUND");
  await audit(admin.id, "complaint.update", "Complaint", id, { status });
}

/* -------------------------------- coupons -------------------------------- */
export interface CouponInput { code: string; kind: "PERCENT" | "FIXED"; value: number; maxUses?: number | null; startsAt?: Date | null; endsAt?: Date | null; isActive?: boolean }
const checkCoupon = (i: Partial<CouponInput>) => {
  if (i.kind === "PERCENT" && i.value !== undefined && (i.value <= 0 || i.value > 100)) throw new AppError("VALIDATION", "Percent must be 1-100");
  if (i.kind === "FIXED" && i.value !== undefined && i.value <= 0) throw new AppError("VALIDATION", "Value must be positive");
  if (i.startsAt && i.endsAt && i.endsAt <= i.startsAt) throw new AppError("VALIDATION", "End must be after start");
};
export async function createCoupon(admin: SessionUser, i: CouponInput) {
  checkCoupon(i);
  const code = i.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) throw new AppError("VALIDATION", "Invalid code");
  if (await db.coupon.findUnique({ where: { code } })) throw new AppError("CONFLICT", "Code exists");
  const c = await db.coupon.create({ data: { ...i, code } });
  await audit(admin.id, "coupon.create", "Coupon", c.id);
  return c;
}
export async function updateCoupon(admin: SessionUser, id: string, i: Partial<Omit<CouponInput, "code">>) {
  const cur = await db.coupon.findUnique({ where: { id } });
  if (!cur) throw new AppError("NOT_FOUND");
  checkCoupon({ kind: i.kind ?? cur.kind, value: i.value ?? Number(cur.value), startsAt: i.startsAt ?? cur.startsAt, endsAt: i.endsAt ?? cur.endsAt });
  await db.coupon.update({ where: { id }, data: i });
  await audit(admin.id, "coupon.update", "Coupon", id);
}
export async function deleteCoupon(admin: SessionUser, id: string) {
  if (await db.appointment.count({ where: { couponId: id } })) { await db.coupon.update({ where: { id }, data: { isActive: false } }); await audit(admin.id, "coupon.deactivate", "Coupon", id); return { archived: true }; }
  const r = await db.coupon.deleteMany({ where: { id } });
  if (r.count !== 1) throw new AppError("NOT_FOUND");
  await audit(admin.id, "coupon.delete", "Coupon", id);
  return { archived: false };
}

/* ------------------------- commission & monitoring ------------------------- */
export async function setCommission(admin: SessionUser, percent: number) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new AppError("VALIDATION", "Commission must be 0-100");
  await db.platformSetting.upsert({ where: { key: "commission_percent" }, update: { value: String(percent) }, create: { key: "commission_percent", value: String(percent) } });
  await audit(admin.id, "settings.commission", "PlatformSetting", "commission_percent", { percent });
}
export async function listTransactions(page = 1) {
  return db.transaction.findMany({ orderBy: { createdAt: "desc" }, skip: (Math.max(1, page) - 1) * PAGE, take: PAGE, include: { payment: { select: { method: true, status: true, provider: true, appointment: { select: { id: true, business: { select: { nameEn: true } } } } } } } });
}
export async function listAuditLogs(f: { action?: string; actorId?: string; page?: number }) {
  return db.auditLog.findMany({
    where: { ...(f.action ? { action: { startsWith: f.action } } : {}), ...(f.actorId ? { actorId: f.actorId } : {}) },
    orderBy: { createdAt: "desc" }, skip: (Math.max(1, f.page ?? 1) - 1) * PAGE, take: PAGE, include: { actor: { select: { name: true, email: true } } },
  });
}
export type { AppointmentStatus };
