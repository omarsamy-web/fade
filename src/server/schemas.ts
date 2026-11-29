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
