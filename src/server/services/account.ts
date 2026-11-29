import { db } from "../db";
import { AppError } from "../errors";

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
