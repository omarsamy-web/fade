import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { registerBusinessSchema } from "@/server/schemas";
import { createBusinessForOwner } from "@/server/services/admin";
import { PAGE_SIZE, parseSearch, searchBusinesses } from "@/server/services/search";

/** Search (same parameters as /{locale}/explore). */
export const GET = route({ mutating: false, limit: { key: "search", max: 60, windowMs: 60_000 } }, async (_i, req) => {
  const p = parseSearch(Object.fromEntries(new URL(req.url).searchParams));
  const { total, items } = await searchBusinesses(p);
  return { total, page: p.page, pageSize: PAGE_SIZE, items };
});

export const POST = route({ schema: registerBusinessSchema, limit: { key: "biz-register", max: 5, windowMs: 3600_000 } }, async (i) => {
  const b = await createBusinessForOwner(requireUser(await currentUser()), i);
  return { id: b.id, slug: b.slug, verification: b.verification };
});
