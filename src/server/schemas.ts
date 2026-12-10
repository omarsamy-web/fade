import { z } from "zod";

export const password = z.string().min(8).max(128);
export const phone = z.string().min(8).max(20);
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().email().max(254),
  password,
  phone: phone.optional(),
  role: z.enum(["CUSTOMER", "OWNER"]).optional(),
});
export const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1).max(128) });
export const otpRequestSchema = z.object({ phone });
export const otpVerifySchema = z.object({ phone, code: z.string().regex(/^\d{6}$/), name: z.string().trim().min(2).max(80).optional() });
export const forgotSchema = z.object({ email: z.string().email() });
export const resetSchema = z.object({ token: z.string().min(20).max(100), password });

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  savedPhone: z.string().max(20).nullable().optional(),
  locale: z.enum(["ar", "en"]).optional(),
});
export const deviceSchema = z.object({ token: z.string().min(20).max(4096), platform: z.enum(["android", "ios"]) });
export const deviceRemoveSchema = z.object({ token: z.string().min(20).max(4096) });
export const deleteAccountSchema = z.object({ password: z.string().max(128).optional(), confirm: z.boolean().optional() });
export const favoriteSchema = z.object({ businessId: z.string().min(1).max(40) });

export const bookingSchema = z.object({
  businessId: z.string().min(1).max(40),
  serviceIds: z.array(z.string().min(1).max(40)).min(1).max(5),
  barberId: z.string().min(1).max(40),
  startAt: z.string().datetime(),
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().min(8).max(20),
  notes: z.string().trim().max(500).optional(),
  couponCode: z.string().trim().max(40).optional(),
  paymentMethod: z.enum(["CASH", "ONLINE"]).default("CASH"),
});
export const cancelSchema = z.object({ reason: z.string().trim().max(300).optional() });
export const rescheduleSchema = z.object({ startAt: z.string().datetime() });

/* ---- dashboard ---- */
const optText = z.string().trim().max(1000).nullable().optional();
export const serviceSchema = z.object({
  categoryId: z.string().min(1).max(40), nameAr: z.string().trim().min(1).max(80), nameEn: z.string().trim().min(1).max(80),
  descriptionAr: optText, descriptionEn: optText,
  price: z.number().min(0).max(100000), discountPrice: z.number().min(0).max(100000).nullable().optional(),
  durationMin: z.number().int().min(5).max(480), isActive: z.boolean().optional(),
});
export const servicePatchSchema = serviceSchema.partial();
export const barberSchema = z.object({
  nameAr: z.string().trim().min(1).max(80), nameEn: z.string().trim().min(1).max(80), bioAr: optText, bioEn: optText,
  isActive: z.boolean().optional(), serviceIds: z.array(z.string().max(40)).max(100).optional(),
});
export const barberPatchSchema = barberSchema.partial();
const range = z.object({ weekday: z.number().int().min(0).max(6), startMin: z.number().int().min(0).max(1439), endMin: z.number().int().min(1).max(1440) });
export const scheduleSchema = z.object({ hours: z.array(range).max(42), breaks: z.array(range).max(42) });
export const hoursSchema = z.object({ hours: z.array(range).max(42) });
export const dayOffSchema = z.object({ startAt: z.string().datetime(), endAt: z.string().datetime(), reason: z.string().trim().max(200).optional() });
export const holidaySchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().trim().max(200).optional() });
export const businessPatchSchema = z.object({
  nameAr: z.string().trim().min(1).max(100), nameEn: z.string().trim().min(1).max(100), descriptionAr: optText, descriptionEn: optText,
  phone: z.string().max(20), whatsapp: z.string().max(20).nullable().optional(),
  slotStepMinutes: z.number().int().refine((n) => [5, 10, 15, 20, 30, 60].includes(n)),
  minNoticeMinutes: z.number().int().min(0).max(1440), maxAdvanceDays: z.number().int().min(1).max(365),
  cancelWindowHours: z.number().int().min(0).max(168), autoConfirm: z.boolean(), isActive: z.boolean(), acceptsOnlinePayment: z.boolean(),
  address: z.string().trim().min(3).max(300), areaId: z.string().max(40), lat: z.number().min(-90).max(90).nullable().optional(), lng: z.number().min(-180).max(180).nullable().optional(),
}).partial();
export const statusSchema = z.object({ action: z.enum(["confirm", "reject", "cancel", "complete", "no_show"]), reason: z.string().trim().max(300).optional() });
export const walkInSchema = z.object({
  serviceIds: z.array(z.string().max(40)).min(1).max(5), barberId: z.string().max(40), startAt: z.string().datetime(),
  customerName: z.string().trim().min(2).max(80), customerPhone: z.string().min(8).max(20),
});

/* ---- admin & community ---- */
const slug = z.string().trim().min(2).max(60);
const bi = { nameAr: z.string().trim().min(1).max(80), nameEn: z.string().trim().min(1).max(80) };
export const userStatusSchema = z.object({ status: z.enum(["ACTIVE", "SUSPENDED"]) });
export const businessActionSchema = z.object({ action: z.enum(["approve", "reject", "suspend", "activate"]), note: z.string().trim().max(500).optional() });
export const categorySchema = z.object({ slug, ...bi, sortOrder: z.number().int().min(0).max(1000).optional() });
export const categoryPatchSchema = z.object({ ...bi, sortOrder: z.number().int().min(0).max(1000).optional() }).partial();
export const locationSchema = z.object({ kind: z.enum(["governorate", "city", "area"]), slug, ...bi, parentId: z.string().max(40).optional() });
export const reviewHideSchema = z.object({ isHidden: z.boolean() });
export const complaintStatusSchema = z.object({ status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]) });
export const couponSchema = z.object({
  code: z.string().trim().min(3).max(30), kind: z.enum(["PERCENT", "FIXED"]), value: z.number().positive().max(100000),
  maxUses: z.number().int().positive().nullable().optional(), startsAt: z.string().datetime().nullable().optional(), endsAt: z.string().datetime().nullable().optional(), isActive: z.boolean().optional(),
});
export const couponPatchSchema = couponSchema.omit({ code: true }).partial();
export const commissionSchema = z.object({ commissionPercent: z.number().min(0).max(100) });
export const registerBusinessSchema = z.object({
  type: z.enum(["SHOP", "INDEPENDENT"]), ...bi, phone: z.string().max(20), areaId: z.string().max(40), address: z.string().trim().min(3).max(300),
});
export const reviewSchema = z.object({ appointmentId: z.string().max(40), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() });
export const reportSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export const complaintSchema = z.object({ businessId: z.string().max(40).optional(), subject: z.string().trim().min(3).max(120), body: z.string().trim().min(5).max(2000) });
