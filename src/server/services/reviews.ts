import { db } from "../db";
import { AppError } from "../errors";
import type { SessionUser } from "../auth/session";
import { recomputeRating } from "./catalog";

/** A customer may review only their own COMPLETED appointment, once. Rating aggregates are recomputed from rows. */
export async function createReview(user: SessionUser, appointmentId: string, rating: number, comment?: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError("VALIDATION", "Rating must be 1-5");
  const a = await db.appointment.findFirst({ where: { id: appointmentId, customerId: user.id }, select: { id: true, status: true, businessId: true } });
  if (!a) throw new AppError("NOT_FOUND");
  if (a.status !== "COMPLETED") throw new AppError("CONFLICT", "NOT_COMPLETED");
  if (await db.review.findUnique({ where: { appointmentId } })) throw new AppError("CONFLICT", "ALREADY_REVIEWED");
  const r = await db.review.create({ data: { appointmentId, businessId: a.businessId, userId: user.id, rating, comment: comment?.trim() || null } });
  await recomputeRating(a.businessId);
  return r;
}

export async function reportReview(user: SessionUser, reviewId: string, reason: string) {
  const r = await db.review.findFirst({ where: { id: reviewId, isHidden: false }, select: { id: true, business: { select: { ownerId: true } } } });
  if (!r) throw new AppError("NOT_FOUND");
  if (r.business.ownerId !== user.id && user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Only the reviewed business can report a review");
  await db.reviewReport.create({ data: { reviewId, reason: reason.trim().slice(0, 500) } });
}

export async function createComplaint(user: SessionUser, i: { businessId?: string; subject: string; body: string }) {
  if (i.businessId && !(await db.business.findUnique({ where: { id: i.businessId }, select: { id: true } }))) throw new AppError("NOT_FOUND");
  return db.complaint.create({ data: { userId: user.id, businessId: i.businessId, subject: i.subject.trim(), body: i.body.trim() } });
}
