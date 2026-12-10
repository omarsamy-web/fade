import { route } from "@/server/http";
import { catalogMeta } from "@/server/services/read";

export const GET = route({ mutating: false, limit: { key: "meta", max: 120, windowMs: 60_000 } }, () => catalogMeta());
