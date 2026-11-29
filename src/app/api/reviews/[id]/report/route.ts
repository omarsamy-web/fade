import type { z } from "zod";
import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { reportSchema } from "@/server/schemas";
import { reportReview } from "@/server/services/reviews";

export const POST = route<z.infer<typeof reportSchema>, { id: string }>({ schema: reportSchema, limit: { key: "report", max: 20, windowMs: 3600_000 } }, async (i, _r, { id }) => {
  await reportReview(requireUser(await currentUser()), id, i.reason);
});
