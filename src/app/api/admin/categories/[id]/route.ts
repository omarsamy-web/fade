import type { z } from "zod";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { categoryPatchSchema } from "@/server/schemas";
import { deleteCategory, updateCategory } from "@/server/services/admin";

export const PATCH = route<z.infer<typeof categoryPatchSchema>, { id: string }>({ schema: categoryPatchSchema }, async (i, _r, { id }) => {
  await updateCategory(await requireAdmin(), id, i);
});
export const DELETE = route<undefined, { id: string }>({}, async (_i, _r, { id }) => {
  await deleteCategory(await requireAdmin(), id);
});
