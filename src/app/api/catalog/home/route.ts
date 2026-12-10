import { route } from "@/server/http";
import { getHomeData } from "@/server/services/catalog";

export const GET = route({ mutating: false, limit: { key: "home", max: 120, windowMs: 60_000 } }, () => getHomeData());
