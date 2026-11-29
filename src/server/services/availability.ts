import type { Prisma } from "@prisma/client";
import { addDays, cairoToUtcMs, type DateStr, utcToCairoDate, weekdayOf } from "@/lib/time";
import { db } from "../db";

type Tx = Prisma.TransactionClient | typeof db;
export type Interval = { start: number; end: number }; // epoch ms, [start, end)
export type MinuteRange = { startMin: number; endMin: number };

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

export interface SlotInput {
  date: DateStr;
  durationMin: number;
  stepMin: number;
  nowMs: number;
  minNoticeMin: number;
  maxAdvanceDays: number;
  hours: MinuteRange[];
  breaks: MinuteRange[];
  daysOff: Interval[];
  busy: Interval[];
  isHoliday: boolean;
}

/** Pure: start times (epoch ms) at which a `durationMin` appointment fits for one barber on one date. */
export function computeBarberSlots(i: SlotInput): number[] {
  if (i.isHoliday) return [];
  const today = utcToCairoDate(i.nowMs);
  if (i.date < today || i.date > addDays(today, i.maxAdvanceDays)) return [];
  const blocked: Interval[] = [
    ...i.breaks.map((b) => ({ start: cairoToUtcMs(i.date, b.startMin), end: cairoToUtcMs(i.date, b.endMin) })),
    ...i.daysOff,
    ...i.busy,
  ];
  const earliest = i.nowMs + i.minNoticeMin * 60_000;
  const out: number[] = [];
  for (const h of i.hours) {
    for (let m = h.startMin; m + i.durationMin <= h.endMin; m += i.stepMin) {
      const start = cairoToUtcMs(i.date, m);
      const slot = { start, end: start + i.durationMin * 60_000 };
      if (start < earliest) continue;
      if (blocked.some((b) => overlaps(slot, b))) continue;
      out.push(start);
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

export interface BusinessContext {
  business: { id: string; slotStepMinutes: number; minNoticeMinutes: number; maxAdvanceDays: number };
  services: { id: string; nameAr: string; nameEn: string; price: Prisma.Decimal; discountPrice: Prisma.Decimal | null; durationMin: number }[];
  barbers: { id: string; nameAr: string; nameEn: string }[];
}

/** Load active services and the barbers able to perform ALL requested services. */
export async function loadBookingContext(tx: Tx, businessId: string, serviceIds: string[]): Promise<BusinessContext | null> {
  const business = await tx.business.findFirst({
    where: { id: businessId, isActive: true, verification: "APPROVED" },
    select: { id: true, slotStepMinutes: true, minNoticeMinutes: true, maxAdvanceDays: true },
  });
  if (!business) return null;
  const unique = [...new Set(serviceIds)];
  const services = await tx.service.findMany({
    where: { id: { in: unique }, businessId, isActive: true },
    select: { id: true, nameAr: true, nameEn: true, price: true, discountPrice: true, durationMin: true },
  });
  if (!unique.length || services.length !== unique.length) return null;
  const barbers = await tx.barber.findMany({
    where: { businessId, isActive: true, AND: unique.map((id) => ({ services: { some: { serviceId: id } } })) },
    select: { id: true, nameAr: true, nameEn: true },
    orderBy: { createdAt: "asc" },
  });
  return { business, services, barbers };
}

/**
 * Slots per barber for a date. `excludeAppointmentId` ignores one appointment (used when rescheduling).
 * Barber-specific weekly hours override business hours; both must allow the time (intersection).
 */
export async function slotsForBarbers(tx: Tx, ctx: BusinessContext, barberIds: string[], date: DateStr, opts: { nowMs?: number; excludeAppointmentId?: string } = {}) {
  const nowMs = opts.nowMs ?? Date.now();
  const durationMin = ctx.services.reduce((s, x) => s + x.durationMin, 0);
  const weekday = weekdayOf(date);
  const dayStart = cairoToUtcMs(date, 0);
  const dayEnd = cairoToUtcMs(date, 1440);
  const [bizHours, holiday, hoursRows, breakRows, offRows, apptRows] = await Promise.all([
    tx.workingHours.findMany({ where: { businessId: ctx.business.id, barberId: null, weekday }, select: { startMin: true, endMin: true } }),
    tx.holiday.findFirst({ where: { businessId: ctx.business.id, date: new Date(date + "T00:00:00Z") }, select: { id: true } }),
    tx.workingHours.findMany({ where: { barberId: { in: barberIds }, weekday }, select: { barberId: true, startMin: true, endMin: true } }),
    tx.break.findMany({ where: { barberId: { in: barberIds }, weekday }, select: { barberId: true, startMin: true, endMin: true } }),
    tx.dayOff.findMany({ where: { barberId: { in: barberIds }, startAt: { lt: new Date(dayEnd) }, endAt: { gt: new Date(dayStart) } }, select: { barberId: true, startAt: true, endAt: true } }),
    tx.appointment.findMany({
      where: { barberId: { in: barberIds }, status: { in: ["PENDING", "CONFIRMED"] }, startAt: { lt: new Date(dayEnd) }, endAt: { gt: new Date(dayStart) }, ...(opts.excludeAppointmentId ? { id: { not: opts.excludeAppointmentId } } : {}) },
      select: { barberId: true, startAt: true, endAt: true },
    }),
  ]);
  const result = new Map<string, number[]>();
  for (const barberId of barberIds) {
    const own = hoursRows.filter((h) => h.barberId === barberId);
    let hours: MinuteRange[] = own.length ? own : bizHours;
    if (own.length && bizHours.length) hours = intersect(own, bizHours);
    else if (own.length && !bizHours.length) hours = own; // independent barber without separate business hours
    result.set(barberId, computeBarberSlots({
      date, durationMin, stepMin: ctx.business.slotStepMinutes, nowMs,
      minNoticeMin: ctx.business.minNoticeMinutes, maxAdvanceDays: ctx.business.maxAdvanceDays,
      hours, isHoliday: !!holiday,
      breaks: breakRows.filter((b) => b.barberId === barberId),
      daysOff: offRows.filter((o) => o.barberId === barberId).map((o) => ({ start: o.startAt.getTime(), end: o.endAt.getTime() })),
      busy: apptRows.filter((a) => a.barberId === barberId).map((a) => ({ start: a.startAt.getTime(), end: a.endAt.getTime() })),
    }));
  }
  return result;
}

function intersect(a: MinuteRange[], b: MinuteRange[]): MinuteRange[] {
  const out: MinuteRange[] = [];
  for (const x of a) for (const y of b) {
    const startMin = Math.max(x.startMin, y.startMin), endMin = Math.min(x.endMin, y.endMin);
    if (endMin > startMin) out.push({ startMin, endMin });
  }
  return out;
}

/** Public availability: slots with the barbers who can take them. */
export async function getAvailability(input: { businessId: string; serviceIds: string[]; barberId?: string | "any"; date: DateStr; nowMs?: number }) {
  const ctx = await loadBookingContext(db, input.businessId, input.serviceIds);
  if (!ctx) return null;
  const ids = input.barberId && input.barberId !== "any" ? ctx.barbers.filter((b) => b.id === input.barberId).map((b) => b.id) : ctx.barbers.map((b) => b.id);
  const per = await slotsForBarbers(db, ctx, ids, input.date, { nowMs: input.nowMs });
  const merged = new Map<number, string[]>();
  for (const [barberId, slots] of per) for (const s of slots) merged.set(s, [...(merged.get(s) ?? []), barberId]);
  return {
    durationMin: ctx.services.reduce((s, x) => s + x.durationMin, 0),
    slots: [...merged.entries()].sort((a, b) => a[0] - b[0]).map(([ms, barberIds]) => ({ startAt: new Date(ms).toISOString(), barberIds })),
  };
}

/** Earliest bookable start for the shortest single service in the next `days` days (for cards and the availability filter). */
export async function nextAvailableMany(businessIds: string[], days = 7, nowMs = Date.now()): Promise<Map<string, Date | null>> {
  const out = new Map<string, Date | null>();
  const today = utcToCairoDate(nowMs);
  for (const businessId of businessIds) {
    out.set(businessId, null);
    const shortest = await db.service.findFirst({ where: { businessId, isActive: true, barbers: { some: { barber: { isActive: true } } } }, orderBy: { durationMin: "asc" }, select: { id: true } });
    if (!shortest) continue;
    const ctx = await loadBookingContext(db, businessId, [shortest.id]);
    if (!ctx || !ctx.barbers.length) continue;
    for (let d = 0; d <= days; d++) {
      const per = await slotsForBarbers(db, ctx, ctx.barbers.map((b) => b.id), addDays(today, d), { nowMs });
      const first = Math.min(...[...per.values()].flat());
      if (Number.isFinite(first)) { out.set(businessId, new Date(first)); break; }
    }
  }
  return out;
}
