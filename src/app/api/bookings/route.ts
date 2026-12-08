import { currentUser, route } from "@/server/http";
import { requireRole } from "@/server/auth/session";
import { bookingSchema } from "@/server/schemas";
import { createBooking } from "@/server/services/booking";

export const POST = route({ schema: bookingSchema, limit: { key: "book", max: 20, windowMs: 3600_000 } }, async (i) => {
  const user = requireRole(await currentUser(), "CUSTOMER", "BARBER");
  const a = await createBooking({ ...i, startAt: new Date(i.startAt), customerId: user.id, source: "ONLINE" });
  return { id: a.id, status: a.status, startAt: a.startAt, endAt: a.endAt, total: a.total.toString(), redirectUrl: a.redirectUrl };
});
