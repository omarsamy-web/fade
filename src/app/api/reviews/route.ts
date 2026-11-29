import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { reviewSchema } from "@/server/schemas";
import { createReview } from "@/server/services/reviews";

export const POST = route({ schema: reviewSchema, limit: { key: "review", max: 20, windowMs: 3600_000 } }, async (i) => ({ id: (await createReview(requireUser(await currentUser()), i.appointmentId, i.rating, i.comment)).id }));
