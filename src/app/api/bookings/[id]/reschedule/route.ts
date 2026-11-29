import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { rescheduleSchema } from "@/server/schemas";
import { rescheduleBooking } from "@/server/services/booking";

export const POST = route<{ startAt: string }, { id: string }>({ schema: rescheduleSchema, limit: { key: "resched", max: 30, windowMs: 3600_000 } }, async (i, _r, { id }) => {
  const a = await rescheduleBooking(requireUser(await currentUser()), id, new Date(i.startAt));
  return { id: a.id, startAt: a.startAt, endAt: a.endAt };
});
