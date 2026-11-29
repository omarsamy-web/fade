import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { locationSchema } from "@/server/schemas";
import { createGeo } from "@/server/services/admin";

export const POST = route({ schema: locationSchema }, async (i) => ({ id: (await createGeo(await requireAdmin(), i.kind, i)).id }));
