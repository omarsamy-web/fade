import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { cancelSchema } from "@/server/schemas";
import { cancelBooking } from "@/server/services/booking";

export const POST = route<{ reason?: string }, { id: string }>({ schema: cancelSchema, limit: { key: "cancel", max: 30, windowMs: 3600_000 } }, async (i, _r, { id }) => {
  await cancelBooking(requireUser(await currentUser()), id, i.reason);
});
