import { audit } from "../audit";
import { db } from "../db";
import { env } from "../env";
import { AppError } from "../errors";
import { bookingEvent } from "../notifications";
import { getPaymentProvider, type PaymentEvent } from "../providers/payments";

/** How long a customer has to complete an online payment before the held slot is released. */
export const PAYMENT_WINDOW_MS = 15 * 60_000;

async function commissionPct() {
  const s = await db.platformSetting.findUnique({ where: { key: "commission_percent" } });
  const n = Number(s?.value ?? 0);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 0;
}

/** Ask the provider for a hosted checkout for a PENDING online booking. On failure the held slot is released. */
export async function startOnlinePayment(appointmentId: string): Promise<{ redirectUrl: string }> {
  const provider = getPaymentProvider();
  const pay = await db.payment.findFirst({ where: { appointmentId, method: "ONLINE", status: "PENDING" }, include: { appointment: true } });
  if (!provider || !pay) throw new AppError("CONFLICT", "ONLINE_PAYMENT_UNAVAILABLE");
  try {
    const a = pay.appointment;
    const r = await provider.createCharge({
      paymentId: pay.id,
      amount: Number(pay.amount),
      description: `fade booking ${a.id}`,
      customer: { name: a.customerName, phone: a.customerPhone },
      returnUrl: `${env().APP_URL}/api/payments/return`,
    });
    await db.payment.update({ where: { id: pay.id }, data: { provider: provider.name, providerRef: r.providerRef } });
    return { redirectUrl: r.redirectUrl };
  } catch (e) {
    console.error("createCharge failed", e);
    await failOnline(pay.id);
    throw new AppError("CONFLICT", "ONLINE_PAYMENT_UNAVAILABLE");
  }
}

/** Mark an unpaid online payment failed and release the slot (cancelled appointments leave the exclusion constraint). */
async function failOnline(paymentId: string, nowMs = Date.now()) {
  const res = await db.payment.updateMany({ where: { id: paymentId, status: "PENDING" }, data: { status: "FAILED" } });
  if (res.count !== 1) return false;
  const pay = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  const c = await db.appointment.updateMany({
    where: { id: pay.appointmentId, status: "PENDING" },
    data: { status: "CANCELLED", cancelledAt: new Date(nowMs), cancelReason: "PAYMENT_FAILED", paymentDeadline: null },
  });
  if (c.count === 1) await bookingEvent("cancelled", pay.appointmentId);
  return true;
}

/**
 * Apply a verified provider event. Idempotent: providers retry webhooks, so a repeat is a no-op.
 * Never trusts the client: the amount must match what we charged.
 */
export async function applyPaymentEvent(providerName: string, ev: PaymentEvent, nowMs = Date.now()): Promise<"applied" | "ignored"> {
  const pay = ev.providerRef
    ? await db.payment.findFirst({ where: { provider: providerName, providerRef: ev.providerRef } })
    : ev.paymentId
      ? await db.payment.findFirst({ where: { id: ev.paymentId, provider: providerName } })
      : null;
  if (!pay) return "ignored";
  if (ev.status === "PENDING") return "ignored";
  if (ev.status === "FAILED") return (await failOnline(pay.id, nowMs)) ? "applied" : "ignored";

  if (ev.amount !== undefined && Math.abs(ev.amount - Number(pay.amount)) > 0.009) {
    await audit(null, "payment.amount_mismatch", "Payment", pay.id, { expected: Number(pay.amount), got: ev.amount });
    return "ignored";
  }
  // atomic claim: only one delivery wins the PENDING -> PAID transition (FAILED can still be paid later, e.g. late success)
  const claimed = await db.payment.updateMany({ where: { id: pay.id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "PAID" } });
  if (claimed.count !== 1) return "ignored";

  const pct = await commissionPct();
  const confirmed = await db.appointment.updateMany({
    where: { id: pay.appointmentId, status: "PENDING", startAt: { gt: new Date(nowMs) } },
    data: { status: "CONFIRMED", paymentDeadline: null },
  });
  await db.transaction.create({ data: { paymentId: pay.id, type: "CHARGE", amount: pay.amount } });
  if (pct > 0) await db.transaction.create({ data: { paymentId: pay.id, type: "COMMISSION", amount: pay.amount.mul(pct).div(100).toDecimalPlaces(2) } });

  if (confirmed.count === 1) {
    await bookingEvent("created", pay.appointmentId);
  } else {
    // paid after the hold expired (or the appointment was otherwise cancelled): the slot may be gone, so money goes back
    await audit(null, "payment.paid_after_expiry", "Payment", pay.id);
    await refundOnline(pay.appointmentId, "paid_after_expiry");
  }
  return "applied";
}

/** Cancel PENDING online bookings whose payment window passed. Safe to call often and concurrently. */
export async function expireUnpaidBookings(nowMs = Date.now()): Promise<number> {
  const due = await db.appointment.findMany({
    where: { status: "PENDING", paymentDeadline: { lt: new Date(nowMs) }, payments: { some: { method: "ONLINE", status: "PENDING" } } },
    select: { id: true, payments: { where: { method: "ONLINE", status: "PENDING" }, select: { id: true } } },
    take: 200,
  });
  let n = 0;
  for (const a of due) for (const p of a.payments) if (await failOnline(p.id, nowMs)) n++;
  return n;
}

/**
 * Refund a paid online payment. Providers with an API refund are refunded automatically;
 * for the others an audit entry flags that a manual refund is required.
 */
export async function refundOnline(appointmentId: string, reason: string) {
  const pay = await db.payment.findFirst({ where: { appointmentId, method: "ONLINE", status: "PAID" } });
  if (!pay) return;
  const provider = getPaymentProvider();
  if (!provider?.refund || !pay.providerRef || provider.name !== pay.provider) {
    await audit(null, "refund.manual_required", "Payment", pay.id, { reason, amount: Number(pay.amount) });
    return;
  }
  try {
    await provider.refund(pay.providerRef, Number(pay.amount));
  } catch (e) {
    console.error("refund failed", e);
    await audit(null, "refund.failed_manual_required", "Payment", pay.id, { reason });
    return;
  }
  const claimed = await db.payment.updateMany({ where: { id: pay.id, status: "PAID" }, data: { status: "REFUNDED" } });
  if (claimed.count !== 1) return;
  const commission = await db.transaction.aggregate({ where: { paymentId: pay.id, type: "COMMISSION" }, _sum: { amount: true } });
  await db.transaction.create({ data: { paymentId: pay.id, type: "REFUND", amount: pay.amount } });
  if (commission._sum.amount && !commission._sum.amount.isZero())
    await db.transaction.create({ data: { paymentId: pay.id, type: "COMMISSION", amount: commission._sum.amount.neg() } });
  await audit(null, "refund.issued", "Payment", pay.id, { reason });
}
