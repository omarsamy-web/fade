import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { registerBusinessSchema } from "@/server/schemas";
import { createBusinessForOwner } from "@/server/services/admin";

export const POST = route({ schema: registerBusinessSchema, limit: { key: "biz-register", max: 5, windowMs: 3600_000 } }, async (i) => {
  const b = await createBusinessForOwner(requireUser(await currentUser()), i);
  return { id: b.id, slug: b.slug, verification: b.verification };
});
