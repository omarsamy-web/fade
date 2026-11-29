import type { z } from "zod";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { couponPatchSchema } from "@/server/schemas";
import { deleteCoupon, updateCoupon } from "@/server/services/admin";

export const PATCH = route<z.infer<typeof couponPatchSchema>, { id: string }>({ schema: couponPatchSchema }, async (i, _r, { id }) => {
  await updateCoupon(await requireAdmin(), id, { ...i, startsAt: i.startsAt === undefined ? undefined : i.startsAt ? new Date(i.startsAt) : null, endsAt: i.endsAt === undefined ? undefined : i.endsAt ? new Date(i.endsAt) : null });
});
export const DELETE = route<undefined, { id: string }>({}, async (_i, _r, { id }) => deleteCoupon(await requireAdmin(), id));
