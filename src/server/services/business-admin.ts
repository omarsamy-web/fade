import type { AppointmentStatus, Prisma } from "@prisma/client";
import { normalizeEgyptPhone } from "@/lib/phone";
import { addDays, cairoToUtcMs, utcToCairoDate } from "@/lib/time";
import { db } from "../db";
import { AppError } from "../errors";
import { requireRole, type SessionUser } from "../auth/session";
import { audit } from "../audit";
import { refundOnline } from "./payments";
import { bookingEvent } from "../notifications";
import { getStorage, validateImage } from "../providers/storage";

/** Resolve the business a dashboard user manages. OWNER → their own; ADMIN → must name one. Throws FORBIDDEN otherwise. */
export async function resolveBusiness(user: SessionUser | null, businessId?: string | null) {
  const u = requireRole(user, "OWNER", "ADMIN");
  const where = u.role === "ADMIN" ? (businessId ? { id: businessId } : null) : { ownerId: u.id, ...(businessId ? { id: businessId } : {}) };
  if (!where) throw new AppError("VALIDATION", "businessId required");
  const b = await db.business.findFirst({ where, orderBy: { createdAt: "asc" } });
  if (!b) throw new AppError(u.role === "ADMIN" ? "NOT_FOUND" : "FORBIDDEN");
  return { user: u, business: b };
}

const own = async (ok: boolean) => { if (!ok) throw new AppError("NOT_FOUND"); }; // hide cross-tenant ids

/* ------------------------------ services ------------------------------ */
export interface ServiceInput {
  categoryId: string; nameAr: string; nameEn: string; descriptionAr?: string | null; descriptionEn?: string | null;
  price: number; discountPrice?: number | null; durationMin: number; isActive?: boolean;
}
const checkService = (i: Partial<ServiceInput>) => {
  if (i.discountPrice != null && i.price != null && i.discountPrice >= i.price) throw new AppError("VALIDATION", "Discount must be lower than price");
};

export async function createService(businessId: string, i: ServiceInput, actorId: string) {
  checkService(i);
  if (!(await db.serviceCategory.findUnique({ where: { id: i.categoryId } }))) throw new AppError("VALIDATION", "Unknown category");
  const s = await db.service.create({ data: { ...i, businessId } });
  await refreshMinPrice(businessId);
  await audit(actorId, "service.create", "Service", s.id);
  return s;
}
export async function updateService(businessId: string, id: string, i: Partial<ServiceInput>, actorId: string) {
  checkService(i);
  const cur = await db.service.findFirst({ where: { id, businessId } });
  await own(!!cur);
  if (i.price != null && i.discountPrice === undefined && cur!.discountPrice && Number(cur!.discountPrice) >= i.price) throw new AppError("VALIDATION", "Discount must be lower than price");
  const s = await db.service.update({ where: { id }, data: i });
  await refreshMinPrice(businessId);
  await audit(actorId, "service.update", "Service", id);
  return s;
}
export async function deleteService(businessId: string, id: string, actorId: string) {
  await own(!!(await db.service.findFirst({ where: { id, businessId }, select: { id: true } })));
  const used = await db.appointmentItem.count({ where: { serviceId: id } });
  if (used) await db.service.update({ where: { id }, data: { isActive: false } }); // keep history
  else await db.service.delete({ where: { id } });
  await refreshMinPrice(businessId);
  await audit(actorId, "service.delete", "Service", id, { archived: used > 0 });
  return { archived: used > 0 };
}
/** Denormalised cheapest active price used by search. */
export async function refreshMinPrice(businessId: string) {
  const rows = await db.service.findMany({ where: { businessId, isActive: true }, select: { price: true, discountPrice: true } });
  const min = rows.length ? Math.min(...rows.map((r) => Number(r.discountPrice ?? r.price))) : null;
  await db.business.update({ where: { id: businessId }, data: { minPrice: min } });
}

/* -------------------------------- team -------------------------------- */
export interface BarberInput { nameAr: string; nameEn: string; bioAr?: string | null; bioEn?: string | null; isActive?: boolean; serviceIds?: string[] }

async function assertServicesBelong(businessId: string, ids: string[]) {
  const n = await db.service.count({ where: { id: { in: ids }, businessId } });
  if (n !== new Set(ids).size) throw new AppError("VALIDATION", "Unknown service");
}
export async function createBarber(businessId: string, i: BarberInput, actorId: string) {
  const { serviceIds = [], ...data } = i;
  await assertServicesBelong(businessId, serviceIds);
  const b = await db.barber.create({ data: { ...data, businessId, services: { create: serviceIds.map((serviceId) => ({ serviceId })) } } });
  await audit(actorId, "barber.create", "Barber", b.id);
  return b;
}
export async function updateBarber(businessId: string, id: string, i: Partial<BarberInput>, actorId: string) {
  await own(!!(await db.barber.findFirst({ where: { id, businessId }, select: { id: true } })));
  const { serviceIds, ...data } = i;
  if (serviceIds) await assertServicesBelong(businessId, serviceIds);
  await db.$transaction([
    db.barber.update({ where: { id }, data }),
    ...(serviceIds ? [db.barberService.deleteMany({ where: { barberId: id } }), db.barberService.createMany({ data: serviceIds.map((serviceId) => ({ barberId: id, serviceId })) })] : []),
  ]);
  await audit(actorId, "barber.update", "Barber", id);
}
export async function deleteBarber(businessId: string, id: string, actorId: string) {
  await own(!!(await db.barber.findFirst({ where: { id, businessId }, select: { id: true } })));
  const used = await db.appointment.count({ where: { barberId: id } });
  if (used) await db.barber.update({ where: { id }, data: { isActive: false } });
  else await db.barber.delete({ where: { id } });
  await audit(actorId, "barber.delete", "Barber", id, { archived: used > 0 });
  return { archived: used > 0 };
}

export interface Range { weekday: number; startMin: number; endMin: number }
export function validateRanges(rs: Range[]) {
  for (const r of rs) if (r.weekday < 0 || r.weekday > 6 || r.startMin < 0 || r.endMin > 1440 || r.endMin <= r.startMin) throw new AppError("VALIDATION", "Invalid time range");
  const byDay = new Map<number, Range[]>();
  for (const r of rs) byDay.set(r.weekday, [...(byDay.get(r.weekday) ?? []), r]);
  for (const list of byDay.values()) {
    list.sort((a, b) => a.startMin - b.startMin);
    for (let i = 1; i < list.length; i++) if (list[i].startMin < list[i - 1].endMin) throw new AppError("VALIDATION", "Overlapping ranges");
  }
}
/** Replace a barber's weekly hours and breaks. Empty `hours` = inherit business hours. */
export async function setBarberSchedule(businessId: string, barberId: string, s: { hours: Range[]; breaks: Range[] }, actorId: string) {
  await own(!!(await db.barber.findFirst({ where: { id: barberId, businessId }, select: { id: true } })));
  validateRanges(s.hours); validateRanges(s.breaks);
  await db.$transaction([
    db.workingHours.deleteMany({ where: { barberId } }),
    db.break.deleteMany({ where: { barberId } }),
    db.workingHours.createMany({ data: s.hours.map((h) => ({ ...h, businessId, barberId })) }),
    db.break.createMany({ data: s.breaks.map((b) => ({ ...b, barberId })) }),
  ]);
  await audit(actorId, "barber.schedule", "Barber", barberId);
}
export async function addDayOff(businessId: string, barberId: string, startAt: Date, endAt: Date, reason?: string) {
  await own(!!(await db.barber.findFirst({ where: { id: barberId, businessId }, select: { id: true } })));
  if (endAt <= startAt) throw new AppError("VALIDATION", "End must be after start");
  return db.dayOff.create({ data: { barberId, startAt, endAt, reason } });
}
export async function removeDayOff(businessId: string, id: string) {
  const r = await db.dayOff.deleteMany({ where: { id, barber: { businessId } } });
  await own(r.count === 1);
}

/* ------------------------------ business ------------------------------ */
export interface BusinessInput {
  nameAr: string; nameEn: string; descriptionAr?: string | null; descriptionEn?: string | null; phone: string; whatsapp?: string | null;
  slotStepMinutes: number; minNoticeMinutes: number; maxAdvanceDays: number; cancelWindowHours: number; autoConfirm: boolean; isActive: boolean; acceptsOnlinePayment: boolean;
  address?: string; areaId?: string; lat?: number | null; lng?: number | null;
}
export async function updateBusiness(businessId: string, i: Partial<BusinessInput>, actorId: string) {
  const { address, areaId, lat, lng, phone, whatsapp, ...rest } = i;
  const data: Prisma.BusinessUpdateInput = { ...rest };
  if (phone !== undefined) { const p = normalizeEgyptPhone(phone); if (!p) throw new AppError("VALIDATION", "Invalid Egyptian phone number"); data.phone = p; }
  if (whatsapp !== undefined) { const p = whatsapp ? normalizeEgyptPhone(whatsapp) : null; if (whatsapp && !p) throw new AppError("VALIDATION", "Invalid WhatsApp number"); data.whatsapp = p; }
  if (areaId && !(await db.area.findUnique({ where: { id: areaId } }))) throw new AppError("VALIDATION", "Unknown area");
  await db.$transaction(async (tx) => {
    await tx.business.update({ where: { id: businessId }, data });
    if (address !== undefined || areaId !== undefined || lat !== undefined || lng !== undefined) {
      const cur = await tx.businessLocation.findUnique({ where: { businessId } });
      const next = { address: address ?? cur?.address, areaId: areaId ?? cur?.areaId, ...(lat !== undefined ? { lat } : {}), ...(lng !== undefined ? { lng } : {}) };
      if (!next.address || !next.areaId) throw new AppError("VALIDATION", "Address and area required");
      await tx.businessLocation.upsert({ where: { businessId }, update: next, create: { businessId, address: next.address, areaId: next.areaId, lat: lat ?? null, lng: lng ?? null } });
    }
  });
  await audit(actorId, "business.update", "Business", businessId);
}
export async function setBusinessHours(businessId: string, hours: Range[], actorId: string) {
  validateRanges(hours);
  await db.$transaction([db.workingHours.deleteMany({ where: { businessId, barberId: null } }), db.workingHours.createMany({ data: hours.map((h) => ({ ...h, businessId })) })]);
  await audit(actorId, "business.hours", "Business", businessId);
}
export async function addHoliday(businessId: string, date: string, reason?: string) {
  return db.holiday.upsert({ where: { businessId_date: { businessId, date: new Date(date + "T00:00:00Z") } }, update: { reason }, create: { businessId, date: new Date(date + "T00:00:00Z"), reason } });
}
export async function removeHoliday(businessId: string, id: string) {
  await own((await db.holiday.deleteMany({ where: { id, businessId } })).count === 1);
}

/* ---------------------------- appointments ---------------------------- */
export type Action = "confirm" | "reject" | "cancel" | "complete" | "no_show";
const transitions: Record<Action, { from: AppointmentStatus[]; to: AppointmentStatus }> = {
  confirm: { from: ["PENDING"], to: "CONFIRMED" },
  reject: { from: ["PENDING"], to: "CANCELLED" },
  cancel: { from: ["PENDING", "CONFIRMED"], to: "CANCELLED" },
  complete: { from: ["CONFIRMED"], to: "COMPLETED" },
  no_show: { from: ["CONFIRMED"], to: "NO_SHOW" },
};

export async function commissionPercent(): Promise<number> {
  const s = await db.platformSetting.findUnique({ where: { key: "commission_percent" } });
  const n = Number(s?.value ?? 0);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 0;
}

export async function transitionAppointment(businessId: string, id: string, action: Action, actorId: string, opts: { reason?: string; nowMs?: number } = {}) {
  const t = transitions[action];
  const appt = await db.appointment.findFirst({ where: { id, businessId } });
  await own(!!appt);
  const nowMs = opts.nowMs ?? Date.now();
  if ((action === "complete" || action === "no_show") && appt!.startAt.getTime() > nowMs) throw new AppError("CONFLICT", "NOT_STARTED");
  const res = await db.appointment.updateMany({
    where: { id, businessId, status: { in: t.from } },
    data: { status: t.to, ...(t.to === "CANCELLED" ? { cancelledAt: new Date(nowMs), cancelReason: opts.reason?.slice(0, 300) } : {}) },
  });
  if (res.count !== 1) throw new AppError("CONFLICT", "INVALID_TRANSITION");
  if (t.to === "COMPLETED") {
    // cash collected at the shop: settle the payment and record platform commission
    const pay = await db.payment.findFirst({ where: { appointmentId: id, method: "CASH", status: "PENDING" } });
    if (pay) {
      const pct = await commissionPercent();
      await db.$transaction([
        db.payment.update({ where: { id: pay.id }, data: { status: "PAID" } }),
        db.transaction.create({ data: { paymentId: pay.id, type: "CHARGE", amount: pay.amount } }),
        ...(pct > 0 ? [db.transaction.create({ data: { paymentId: pay.id, type: "COMMISSION", amount: pay.amount.mul(pct).div(100).toDecimalPlaces(2) } })] : []),
      ]);
    }
  }
  if (t.to === "CANCELLED") {
    await db.payment.updateMany({ where: { appointmentId: id, status: "PENDING" }, data: { status: "FAILED" } });
    await refundOnline(id, action);
  }
  await audit(actorId, `appointment.${action}`, "Appointment", id);
  const event = { confirm: "confirmed", reject: "rejected", cancel: "cancelled", complete: "completed", no_show: null }[action] as "confirmed" | "rejected" | "cancelled" | "completed" | null;
  if (event) await bookingEvent(event, id);
}

export async function listAppointments(businessId: string, f: { from: Date; to: Date; barberId?: string; status?: AppointmentStatus }) {
  return db.appointment.findMany({
    where: { businessId, startAt: { gte: f.from, lt: f.to }, ...(f.barberId ? { barberId: f.barberId } : {}), ...(f.status ? { status: f.status } : {}) },
    include: { barber: { select: { nameAr: true, nameEn: true } }, items: { select: { nameSnapshot: true } } },
    orderBy: { startAt: "asc" },
    take: 500,
  });
}

/* ------------------------------ analytics ------------------------------ */
const sum = (rows: { total: Prisma.Decimal }[]) => rows.reduce((s, r) => s + Number(r.total), 0);

export async function overview(businessId: string, nowMs = Date.now()) {
  const now = new Date(nowMs);
  const today = utcToCairoDate(nowMs);
  const dayStart = new Date(cairoToUtcMs(today, 0)), dayEnd = new Date(cairoToUtcMs(today, 1440));
  const monthStartStr = today.slice(0, 8) + "01";
  const monthStart = new Date(cairoToUtcMs(monthStartStr, 0));
  const prevMonthStart = new Date(cairoToUtcMs(addDays(monthStartStr, -1).slice(0, 8) + "01", 0));
  const [todays, upcoming, total, completed, cancelled, monthDone, prevDone] = await Promise.all([
    db.appointment.findMany({ where: { businessId, startAt: { gte: dayStart, lt: dayEnd }, status: { not: "CANCELLED" } }, include: { barber: { select: { nameAr: true, nameEn: true } }, items: { select: { nameSnapshot: true } } }, orderBy: { startAt: "asc" } }),
    db.appointment.count({ where: { businessId, startAt: { gte: now }, status: { in: ["PENDING", "CONFIRMED"] } } }),
    db.appointment.count({ where: { businessId } }),
    db.appointment.findMany({ where: { businessId, status: "COMPLETED" }, select: { total: true } }),
    db.appointment.count({ where: { businessId, status: "CANCELLED" } }),
    db.appointment.findMany({ where: { businessId, status: "COMPLETED", startAt: { gte: monthStart } }, select: { total: true } }),
    db.appointment.findMany({ where: { businessId, status: "COMPLETED", startAt: { gte: prevMonthStart, lt: monthStart } }, select: { total: true } }),
  ]);
  return {
    todays, upcoming, totalBookings: total, completedCount: completed.length, revenue: sum(completed),
    cancellationRate: total ? cancelled / total : 0,
    month: { revenue: sum(monthDone), bookings: monthDone.length }, prevMonth: { revenue: sum(prevDone), bookings: prevDone.length },
  };
}

export async function analytics(businessId: string, days = 30, nowMs = Date.now()) {
  const since = new Date(nowMs - days * 86400_000);
  const appts = await db.appointment.findMany({
    where: { businessId, startAt: { gte: since, lte: new Date(nowMs) } },
    select: { startAt: true, status: true, total: true, customerPhone: true, barberId: true, barber: { select: { nameAr: true, nameEn: true } }, items: { select: { serviceId: true, nameSnapshot: true } } },
  });
  const done = appts.filter((a) => a.status === "COMPLETED");
  const byDay = new Map<string, { revenue: number; bookings: number }>();
  for (const a of appts) {
    const d = utcToCairoDate(a.startAt.getTime());
    const cur = byDay.get(d) ?? { revenue: 0, bookings: 0 };
    cur.bookings++; if (a.status === "COMPLETED") cur.revenue += Number(a.total);
    byDay.set(d, cur);
  }
  const tally = <T,>(items: T[], key: (x: T) => string) => { const m = new Map<string, number>(); for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const popularServices = tally(done.flatMap((a) => a.items), (i) => i.nameSnapshot).slice(0, 5).map(([name, count]) => ({ name, count }));
  const revByBarber = new Map<string, { name: string; revenue: number; count: number }>();
  for (const a of done) { const c = revByBarber.get(a.barberId) ?? { name: a.barber.nameEn, revenue: 0, count: 0 }; c.revenue += Number(a.total); c.count++; revByBarber.set(a.barberId, c); }
  // retention: customers with >1 completed visit (all time) among those who visited in range
  const phones = [...new Set(done.map((a) => a.customerPhone))];
  const history = phones.length ? await db.appointment.groupBy({ by: ["customerPhone"], where: { businessId, status: "COMPLETED", customerPhone: { in: phones } }, _count: true }) : [];
  const returning = history.filter((h) => h._count > 1).length;
  const statusCounts = Object.fromEntries(tally(appts, (a) => a.status));
  return {
    daily: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v })),
    revenue: sum(done), popularServices,
    barbers: [...revByBarber.values()].sort((a, b) => b.revenue - a.revenue),
    retention: { customers: phones.length, returning, rate: phones.length ? returning / phones.length : 0 },
    statusCounts,
    cancellationRate: appts.length ? (statusCounts.CANCELLED ?? 0) / appts.length : 0,
  };
}

/* -------------------------------- images -------------------------------- */
const MAX_GALLERY = 12;

export async function uploadBusinessImage(businessId: string, kind: "logo" | "cover" | "gallery", data: Buffer, actorId: string) {
  const { type, ext } = validateImage(data);
  if (kind === "gallery" && (await db.businessImage.count({ where: { businessId } })) >= MAX_GALLERY) throw new AppError("VALIDATION", "Gallery is full");
  const { url, key } = await getStorage().put(`business/${businessId}`, data, ext, type);
  if (kind === "gallery") {
    const last = await db.businessImage.findFirst({ where: { businessId }, orderBy: { sortOrder: "desc" } });
    await db.businessImage.create({ data: { businessId, url, sortOrder: (last?.sortOrder ?? -1) + 1 } });
  } else await db.business.update({ where: { id: businessId }, data: kind === "logo" ? { logoUrl: url } : { coverUrl: url } });
  await audit(actorId, `image.${kind}`, "Business", businessId, { key });
  return { url };
}
export async function removeGalleryImage(businessId: string, id: string) {
  const img = await db.businessImage.findFirst({ where: { id, businessId } });
  await own(!!img);
  await db.businessImage.delete({ where: { id } });
  if (img!.url.startsWith("/uploads/")) await getStorage().delete(img!.url.slice("/uploads/".length));
}
