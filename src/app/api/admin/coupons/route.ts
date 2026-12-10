import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { couponSchema } from "@/server/schemas";
import { createCoupon } from "@/server/services/admin";
import { adminCoupons } from "@/server/services/read";

export const GET = route({ mutating: false }, async () => { await requireAdmin(); return adminCoupons(); });

export const POST = route({ schema: couponSchema }, async (i) => ({
  id: (await createCoupon(await requireAdmin(), { ...i, startsAt: i.startsAt ? new Date(i.startsAt) : null, endsAt: i.endsAt ? new Date(i.endsAt) : null })).id,
}));
