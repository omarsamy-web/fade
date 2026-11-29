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
  cancelWindowHours: z.number().int().min(0).max(168), autoConfirm: z.boolean(), isActive: z.boolean(),
  address: z.string().trim().min(3).max(300), areaId: z.string().max(40), lat: z.number().min(-90).max(90).nullable().optional(), lng: z.number().min(-180).max(180).nullable().optional(),
}).partial();
export const statusSchema = z.object({ action: z.enum(["confirm", "reject", "cancel", "complete", "no_show"]), reason: z.string().trim().max(300).optional() });
export const walkInSchema = z.object({
  serviceIds: z.array(z.string().max(40)).min(1).max(5), barberId: z.string().max(40), startAt: z.string().datetime(),
  customerName: z.string().trim().min(2).max(80), customerPhone: z.string().min(8).max(20),
});
