import { currentUser, route } from "@/server/http";
import { businessDetail } from "@/server/services/read";

export const GET = route<undefined, { slug: string }>({ mutating: false, limit: { key: "biz", max: 120, windowMs: 60_000 } }, async (_i, _r, { slug }) =>
  businessDetail(slug, (await currentUser())?.id));
