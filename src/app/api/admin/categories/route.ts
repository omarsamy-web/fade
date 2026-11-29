import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { categorySchema } from "@/server/schemas";
import { createCategory } from "@/server/services/admin";

export const POST = route({ schema: categorySchema }, async (i) => ({ id: (await createCategory(await requireAdmin(), i)).id }));
