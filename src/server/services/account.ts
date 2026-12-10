import { db } from "../db";
import { AppError } from "../errors";
import { audit } from "../audit";
import { verifyPassword } from "../auth/crypto";
import type { SessionUser } from "../auth/session";
import { bookingEvent } from "../notifications";
import { refundOnline } from "./payments";

export async function updateProfile(userId: string, data: { name: string; savedPhone?: string | null; locale?: "ar" | "en" }) {
  const { normalizeEgyptPhone } = await import("@/lib/phone");
  let savedPhone: string | null | undefined = undefined;
  if (data.savedPhone !== undefined) {
    savedPhone = data.savedPhone ? normalizeEgyptPhone(data.savedPhone) : null;
    if (data.savedPhone && !savedPhone) throw new AppError("VALIDATION", "Invalid Egyptian phone number");
  }
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { name: data.name.trim(), ...(data.locale ? { locale: data.locale } : {}) } }),
    db.customerProfile.upsert({ where: { userId }, update: { savedPhone }, create: { userId, savedPhone } }),
  ]);
}

export async function addFavorite(userId: string, businessId: string) {
  const b = await db.business.findFirst({ where: { id: businessId, isActive: true, verification: "APPROVED" }, select: { id: true } });
  if (!b) throw new AppError("NOT_FOUND");
  await db.favorite.upsert({ where: { userId_businessId: { userId, businessId } }, update: {}, create: { userId, businessId } });
}

export async function removeFavorite(userId: string, businessId: string) {
  await db.favorite.deleteMany({ where: { userId, businessId } });
}

export async function getAccountData(userId: string) {
  const now = new Date();
  const include = { business: { select: { slug: true, nameAr: true, nameEn: true, maxAdvanceDays: true } }, barber: { select: { nameAr: true, nameEn: true } }, items: true, review: { select: { id: true } } };
  const [profile, upcoming, history, favorites, notifications] = await Promise.all([
    db.customerProfile.findUnique({ where: { userId } }),
    db.appointment.findMany({ where: { customerId: userId, startAt: { gte: now }, status: { in: ["PENDING", "CONFIRMED"] } }, include, orderBy: { startAt: "asc" }, take: 20 }),
    db.appointment.findMany({ where: { customerId: userId, OR: [{ startAt: { lt: now } }, { status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW"] } }] }, include, orderBy: { startAt: "desc" }, take: 20 }),
    db.favorite.findMany({ where: { userId }, include: { business: { include: { location: { include: { area: { include: { city: true } } } } } } }, orderBy: { createdAt: "desc" } }),
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return { profile, upcoming, history, favorites, notifications };
}

/**
 * Delete the caller's account (required by the App Store / Google Play).
 *
 * Personal data is wiped and the account can no longer sign in, but rows that other parties and the books depend on
 * are kept, anonymised: appointments, payments/transactions, reviews (shown as "Deleted user"), complaints and the
 * audit log. Upcoming bookings are cancelled first (online payments refunded, the other side notified). An owner's
 * shop is hidden. Users with a password must confirm it; OTP-only users confirm explicitly.
 */
export async function deleteAccount(user: SessionUser, input: { password?: string; confirm?: boolean }) {
  if (user.role === "ADMIN") throw new AppError("FORBIDDEN", "Admin accounts cannot be deleted here");
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (row.passwordHash) {
    if (!input.password || !(await verifyPassword(input.password, row.passwordHash))) throw new AppError("INVALID_CREDENTIALS");
  } else if (input.confirm !== true) {
    throw new AppError("VALIDATION", "Confirmation required");
  }

  const now = new Date();
  const businesses = await db.business.findMany({ where: { ownerId: user.id }, select: { id: true } });
  const upcoming = await db.appointment.findMany({
    where: { status: { in: ["PENDING", "CONFIRMED"] }, startAt: { gt: now }, OR: [{ customerId: user.id }, { businessId: { in: businesses.map((b) => b.id) } }] },
    select: { id: true },
  });
  for (const a of upcoming) {
    const res = await db.appointment.updateMany({ where: { id: a.id, status: { in: ["PENDING", "CONFIRMED"] } }, data: { status: "CANCELLED", cancelledAt: now, cancelReason: "ACCOUNT_DELETED" } });
    if (res.count !== 1) continue;
    await db.payment.updateMany({ where: { appointmentId: a.id, status: "PENDING" }, data: { status: "FAILED" } });
    await refundOnline(a.id, "account_deleted");
    await bookingEvent("cancelled", a.id);
  }

  await db.$transaction([
    db.business.updateMany({ where: { ownerId: user.id }, data: { isActive: false } }),
    // the shop keeps its own booking history, but the departing customer's identity is removed from it
    db.appointment.updateMany({ where: { customerId: user.id }, data: { customerId: null, customerName: "Deleted user", customerPhone: "+200000000000", notes: null } }),
    db.favorite.deleteMany({ where: { userId: user.id } }),
    db.notification.deleteMany({ where: { userId: user.id } }),
    db.otpCode.deleteMany({ where: { OR: [{ userId: user.id }, ...(user.phone ? [{ phone: user.phone }] : [])] } }),
    db.passwordReset.deleteMany({ where: { userId: user.id } }),
    db.customerProfile.deleteMany({ where: { userId: user.id } }),
    db.session.deleteMany({ where: { userId: user.id } }), // cascades device tokens
    db.user.update({ where: { id: user.id }, data: { name: "Deleted user", email: null, phone: null, passwordHash: null, status: "SUSPENDED", deletedAt: now, phoneVerifiedAt: null } }),
  ]);
  await audit(user.id, "account.delete", "User", user.id, { role: user.role, cancelledBookings: upcoming.length });
}
