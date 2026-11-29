import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { bookingSchema } from "@/server/schemas";
import { createBooking } from "@/server/services/booking";

export const POST = route({ schema: bookingSchema, limit: { key: "book", max: 20, windowMs: 3600_000 } }, async (i) => {
  const user = requireUser(await currentUser());
  const a = await createBooking({ ...i, startAt: new Date(i.startAt), customerId: user.id, source: "ONLINE" });
  return { id: a.id, status: a.status, startAt: a.startAt, endAt: a.endAt, total: a.total.toString(), redirectUrl: a.redirectUrl };
});
