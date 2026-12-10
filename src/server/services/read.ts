/**
 * Read models for the JSON API (used by the mobile app). The web pages query the same data
 * directly in server components; these functions expose it over HTTP with the same scoping rules.
 */
import type { AppointmentStatus } from "@prisma/client";
import { addDays, cairoToUtcMs, isDateStr, utcToCairoDate } from "@/lib/time";
import { db } from "../db";
import { AppError } from "../errors";
import { getPaymentProvider } from "../providers/payments";
import { getBusinessBySlug } from "./catalog";
import { commissionPercent, listAppointments } from "./business-admin";

/** Reference data for filters and forms: governorates → cities → areas, and service categories. */
export async function catalogMeta() {
  const [governorates, cities, areas, categories] = await Promise.all([
    db.governorate.findMany({ orderBy: { nameEn: "asc" } }),
    db.city.findMany({ orderBy: { nameEn: "asc" } }),
    db.area.findMany({ include: { city: true }, orderBy: { nameEn: "asc" } }),
    db.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return { governorates, cities, areas, categories };
}

/** Public business profile plus what the booking flow needs (barbers with their services, payment options). */
export async function businessDetail(slug: string, userId?: string | null) {
  const b = await getBusinessBySlug(slug);
  if (!b) throw new AppError("NOT_FOUND");
  const [barbers, fav] = await Promise.all([
    db.barber.findMany({ where: { businessId: b.id, isActive: true }, include: { services: { select: { serviceId: true } } }, orderBy: { createdAt: "asc" } }),
    userId ? db.favorite.findUnique({ where: { userId_businessId: { userId, businessId: b.id } } }) : null,
  ]);
  let onlinePayment = false;
  try { onlinePayment = b.acceptsOnlinePayment && getPaymentProvider() !== null; } catch { /* misconfigured provider: cash only */ }
  return {
    ...b,
    barbers: barbers.map(({ services, ...br }) => ({ ...br, serviceIds: services.map((s) => s.serviceId) })),
    isFavorite: !!fav,
    onlinePayment,
  };
}

export async function markNotificationsRead(userId: string) {
  await db.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}

/* ------------------------------ dashboard ------------------------------ */
const STATUSES: AppointmentStatus[] = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"];

/** Appointments between two Cairo calendar dates [from, to). Defaults to today. Max 62 days. */
export async function dashAppointments(businessId: string, q: URLSearchParams) {
  const today = utcToCairoDate(Date.now());
  const from = isDateStr(q.get("from") ?? "") ? q.get("from")! : today;
  let to = isDateStr(q.get("to") ?? "") ? q.get("to")! : addDays(from, 1);
  if (to <= from) to = addDays(from, 1);
  if (to > addDays(from, 62)) to = addDays(from, 62);
  const status = STATUSES.find((s) => s === q.get("status"));
  const items = await listAppointments(businessId, { from: new Date(cairoToUtcMs(from, 0)), to: new Date(cairoToUtcMs(to, 0)), barberId: q.get("barberId") || undefined, status });
  return { from, to, items };
}

export async function dashServices(businessId: string) {
  const [services, categories] = await Promise.all([
    db.service.findMany({ where: { businessId }, include: { category: true }, orderBy: [{ isActive: "desc" }, { price: "asc" }] }),
    db.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  return { services, categories };
}

export async function dashTeam(businessId: string) {
  const barbers = await db.barber.findMany({
    where: { businessId },
    include: { services: { select: { serviceId: true } }, workingHours: true, breaks: true, daysOff: { where: { endAt: { gte: new Date() } }, orderBy: { startAt: "asc" } } },
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
  });
  return { barbers: barbers.map(({ services, ...b }) => ({ ...b, serviceIds: services.map((s) => s.serviceId) })) };
}

export async function dashBusiness(businessId: string) {
  const [business, location, hours, holidays, images] = await Promise.all([
    db.business.findUniqueOrThrow({ where: { id: businessId } }),
    db.businessLocation.findUnique({ where: { businessId } }),
    db.workingHours.findMany({ where: { businessId, barberId: null }, orderBy: [{ weekday: "asc" }, { startMin: "asc" }] }),
    db.holiday.findMany({ where: { businessId, date: { gte: new Date(Date.now() - 86400000) } }, orderBy: { date: "asc" } }),
    db.businessImage.findMany({ where: { businessId }, orderBy: { sortOrder: "asc" } }),
  ]);
  return { business, location, hours, holidays, images };
}

/* -------------------------------- admin -------------------------------- */
export async function adminCoupons() {
  return { items: await db.coupon.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) };
}
export async function adminSettings() {
  return { commissionPercent: await commissionPercent() };
}
