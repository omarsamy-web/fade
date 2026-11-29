import type { z } from "zod";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { userStatusSchema } from "@/server/schemas";
import { setUserStatus } from "@/server/services/admin";

export const PATCH = route<z.infer<typeof userStatusSchema>, { id: string }>({ schema: userStatusSchema }, async (i, _r, { id }) => {
  await setUserStatus(await requireAdmin(), id, i.status);
});
