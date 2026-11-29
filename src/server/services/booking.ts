import { Prisma } from "@prisma/client";
import { normalizeEgyptPhone } from "@/lib/phone";
import { cairoToUtcMs, utcToCairoDate } from "@/lib/time";
import { db } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth/session";
import { bookingEvent } from "../notifications";
import { expireUnpaidBookings, refundOnline, startOnlinePayment, PAYMENT_WINDOW_MS } from "./payments";
import { getPaymentProvider } from "../providers/payments";
import { loadBookingContext, slotsForBarbers } from "./availability";

export interface CreateBookingInput {
  businessId: string;
  serviceIds: string[];
  barberId: string | "any";
  startAt: Date;
  customerName: string;
  customerPhone: string;
  notes?: string;
  couponCode?: string;
  source?: "ONLINE" | "WALK_IN";
  customerId?: string | null;
  paymentMethod?: "CASH" | "ONLINE";
  nowMs?: number;
}

const ACTIVE = ["PENDING", "CONFIRMED"] as const;
const isOverlapViolation = (e: unknown) => {
  const msg = e instanceof Error ? e.message : "";
  return (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2002" || e.code === "P2010")) || msg.includes("appointment_no_overlap") || msg.includes("23P01");
};
const SLOT_TAKEN = () => new AppError("CONFLICT", "SLOT_UNAVAILABLE");

/** Lock barber rows so concurrent bookings for the same barber serialise; the DB exclusion constraint is the last line of defence. */
async function lockBarbers(tx: Prisma.TransactionClient, ids: string[]) {
  if (ids.length) await tx.$queryRaw`SELECT id FROM "Barber" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
}

async function applyCoupon(tx: Prisma.TransactionClient, code: string | undefined, subtotal: Prisma.Decimal, now: Date) {
  if (!code) return { couponId: null as string | null, discount: new Prisma.Decimal(0) };
  const c = await tx.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
  if (!c || !c.isActive || (c.startsAt && c.startsAt > now) || (c.endsAt && c.endsAt < now) || (c.maxUses !== null && c.usedCount >= c.maxUses))
    throw new AppError("VALIDATION", "INVALID_COUPON");
  const raw = c.kind === "PERCENT" ? subtotal.mul(c.value).div(100) : c.value;
  const discount = Prisma.Decimal.min(raw, subtotal).toDecimalPlaces(2);
  // atomic usage claim so maxUses cannot be exceeded under concurrency
  const claimed = await tx.coupon.updateMany({ where: { id: c.id, ...(c.maxUses !== null ? { usedCount: { lt: c.maxUses } } : {}) }, data: { usedCount: { increment: 1 } } });
  if (claimed.count !== 1) throw new AppError("VALIDATION", "INVALID_COUPON");
  return { couponId: c.id, discount };
}

export async function createBooking(input: CreateBookingInput) {
  const phone = normalizeEgyptPhone(input.customerPhone);
  if (!phone) throw new AppError("VALIDATION", "Invalid Egyptian phone number");
  const date = utcToCairoDate(input.startAt.getTime());
  const walkIn = input.source === "WALK_IN";
  // walk-ins are recorded by staff for a customer who is present: no minimum notice, and today's earlier slots are allowed
  const nowMs = walkIn ? cairoToUtcMs(date, 0) : (input.nowMs ?? Date.now());
  const online = !walkIn && input.paymentMethod === "ONLINE";
  if (online) {
    if (!getPaymentProvider()) throw new AppError("CONFLICT", "ONLINE_PAYMENT_UNAVAILABLE");
    await expireUnpaidBookings(nowMs).catch((e) => console.error("expiry failed", e)); // free held slots before checking availability
  }
  let created;
  try {
    created = await db.$transaction(async (tx) => {
      const ctx = await loadBookingContext(tx, input.businessId, input.serviceIds);
      if (!ctx) throw new AppError("NOT_FOUND", "Business or service unavailable");
      if (walkIn) ctx.business.minNoticeMinutes = 0;
      const candidates = input.barberId === "any" ? ctx.barbers.map((b) => b.id) : ctx.barbers.filter((b) => b.id === input.barberId).map((b) => b.id);
      if (!candidates.length) throw new AppError("VALIDATION", "BARBER_UNAVAILABLE");
      await lockBarbers(tx, candidates);
      const per = await slotsForBarbers(tx, ctx, candidates, date, { nowMs });
      const chosen = candidates.find((id) => per.get(id)?.includes(input.startAt.getTime()));
      if (!chosen) throw SLOT_TAKEN();

      const lines = ctx.services.map((s) => ({ serviceId: s.id, nameSnapshot: s.nameEn, price: s.discountPrice ?? s.price, durationMin: s.durationMin }));
      const subtotal = lines.reduce((s, l) => s.add(l.price), new Prisma.Decimal(0));
      const durationMin = lines.reduce((s, l) => s + l.durationMin, 0);
      const { couponId, discount } = await applyCoupon(tx, input.couponCode, subtotal, new Date(nowMs));
      const biz = await tx.business.findUniqueOrThrow({ where: { id: ctx.business.id }, select: { autoConfirm: true, acceptsOnlinePayment: true } });
      if (online && !biz.acceptsOnlinePayment) throw new AppError("CONFLICT", "ONLINE_PAYMENT_UNAVAILABLE");
      const appt = await tx.appointment.create({
        data: {
          businessId: ctx.business.id, barberId: chosen, customerId: input.customerId ?? null,
          customerName: input.customerName.trim(), customerPhone: phone, notes: input.notes?.trim() || null,
          startAt: input.startAt, endAt: new Date(input.startAt.getTime() + durationMin * 60_000),
          status: !online && (walkIn || biz.autoConfirm) ? "CONFIRMED" : "PENDING", paymentDeadline: online ? new Date(nowMs + PAYMENT_WINDOW_MS) : null, source: walkIn ? "WALK_IN" : "ONLINE",
          subtotal, discount, total: subtotal.sub(discount), couponId,
          items: { create: lines },
          payments: { create: { method: online ? "ONLINE" : "CASH", amount: subtotal.sub(discount), status: "PENDING" } },
        },
        include: { items: true },
      });
      return appt;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10_000 });
  } catch (e) {
    if (isOverlapViolation(e)) throw SLOT_TAKEN();
    throw e;
  }
  // online-paid bookings are announced once payment succeeds; walk-ins are in the shop already
  if (online) {
    const { redirectUrl } = await startOnlinePayment(created.id);
    return { ...created, redirectUrl };
  }
  if (!walkIn) await bookingEvent(created.status === "CONFIRMED" ? "created" : "pending", created.id);
  return { ...created, redirectUrl: null as string | null };
}

/* ---------------- cancel / reschedule ---------------- */

type Actor = SessionUser;

async function loadForActor(actor: Actor, id: string) {
  const appt = await db.appointment.findUnique({ where: { id }, include: { business: { select: { ownerId: true, cancelWindowHours: true } } } });
  if (!appt) throw new AppError("NOT_FOUND");
  const isCustomer = appt.customerId === actor.id;
  const isStaff = actor.role === "ADMIN" || (actor.role === "OWNER" && appt.business.ownerId === actor.id);
  if (!isCustomer && !isStaff) throw new AppError("NOT_FOUND"); // do not reveal existence
  return { appt, isStaff };
}

function assertPolicy(appt: { startAt: Date; status: string; business: { cancelWindowHours: number } }, isStaff: boolean, nowMs: number) {
  if (!ACTIVE.includes(appt.status as (typeof ACTIVE)[number])) throw new AppError("CONFLICT", "NOT_MODIFIABLE");
  if (appt.startAt.getTime() <= nowMs) throw new AppError("CONFLICT", "ALREADY_STARTED");
  if (!isStaff && appt.startAt.getTime() - nowMs < appt.business.cancelWindowHours * 3600_000) throw new AppError("CONFLICT", "WITHIN_CANCEL_WINDOW");
}

export async function cancelBooking(actor: Actor, id: string, reason?: string, nowMs = Date.now()) {
  const { appt, isStaff } = await loadForActor(actor, id);
  assertPolicy(appt, isStaff, nowMs);
  const res = await db.appointment.updateMany({ where: { id, status: { in: [...ACTIVE] } }, data: { status: "CANCELLED", cancelledAt: new Date(nowMs), cancelReason: reason?.slice(0, 300) } });
  if (res.count !== 1) throw new AppError("CONFLICT", "NOT_MODIFIABLE");
  await db.payment.updateMany({ where: { appointmentId: id, status: "PENDING" }, data: { status: "FAILED" } });
  await refundOnline(id, "cancelled");
  await bookingEvent("cancelled", id);
}

export async function rescheduleBooking(actor: Actor, id: string, newStartAt: Date, nowMs = Date.now()) {
  const { appt, isStaff } = await loadForActor(actor, id);
  assertPolicy(appt, isStaff, nowMs);
  const serviceIds = (await db.appointmentItem.findMany({ where: { appointmentId: id }, select: { serviceId: true } })).map((i) => i.serviceId);
  const date = utcToCairoDate(newStartAt.getTime());
  let moved;
  try {
    moved = await db.$transaction(async (tx) => {
      const ctx = await loadBookingContext(tx, appt.businessId, serviceIds);
      if (!ctx) throw new AppError("NOT_FOUND", "Service no longer available");
      // keep the same barber: the customer may have chosen them specifically
      const candidates = ctx.barbers.filter((b) => b.id === appt.barberId).map((b) => b.id);
      if (!candidates.length) throw new AppError("VALIDATION", "BARBER_UNAVAILABLE");
      await lockBarbers(tx, candidates);
      const per = await slotsForBarbers(tx, ctx, candidates, date, { nowMs, excludeAppointmentId: id });
      const chosen = candidates.find((c) => per.get(c)?.includes(newStartAt.getTime()));
      if (!chosen) throw SLOT_TAKEN();
      const dur = appt.endAt.getTime() - appt.startAt.getTime();
      const cur = await tx.appointment.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (!ACTIVE.includes(cur.status as (typeof ACTIVE)[number])) throw new AppError("CONFLICT", "NOT_MODIFIABLE");
      return tx.appointment.update({ where: { id }, data: { barberId: chosen, startAt: newStartAt, endAt: new Date(newStartAt.getTime() + dur) } });
    }, { timeout: 10_000 });
  } catch (e) {
    if (isOverlapViolation(e)) throw SLOT_TAKEN();
    throw e;
  }
  await bookingEvent("rescheduled", id);
  return moved;
}
