import type { z } from "zod";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { reviewHideSchema } from "@/server/schemas";
import { setReviewHidden } from "@/server/services/admin";

export const PATCH = route<z.infer<typeof reviewHideSchema>, { id: string }>({ schema: reviewHideSchema }, async (i, _r, { id }) => {
  await setReviewHidden(await requireAdmin(), id, i.isHidden);
});
