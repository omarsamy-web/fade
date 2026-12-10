import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { platformStats } from "@/server/services/admin";
import { adminSettings } from "@/server/services/read";

export const GET = route({ mutating: false }, async () => {
  await requireAdmin();
  return { ...(await platformStats()), ...(await adminSettings()) };
});
