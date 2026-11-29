import type { z } from "zod";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { complaintStatusSchema } from "@/server/schemas";
import { setComplaintStatus } from "@/server/services/admin";

export const PATCH = route<z.infer<typeof complaintStatusSchema>, { id: string }>({ schema: complaintStatusSchema }, async (i, _r, { id }) => {
  await setComplaintStatus(await requireAdmin(), id, i.status);
});
