import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { commissionSchema } from "@/server/schemas";
import { setCommission } from "@/server/services/admin";

export const PUT = route({ schema: commissionSchema }, async (i) => { await setCommission(await requireAdmin(), i.commissionPercent); });
