import type { z } from "zod";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { businessActionSchema } from "@/server/schemas";
import { reviewVerification, setBusinessActive } from "@/server/services/admin";

export const PATCH = route<z.infer<typeof businessActionSchema>, { id: string }>({ schema: businessActionSchema }, async (i, _r, { id }) => {
  const admin = await requireAdmin();
  if (i.action === "approve") await reviewVerification(admin, id, "APPROVED", i.note);
  else if (i.action === "reject") await reviewVerification(admin, id, "REJECTED", i.note);
  else await setBusinessActive(admin, id, i.action === "activate");
});
