import type { z } from "zod";
import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { statusSchema } from "@/server/schemas";
import { transitionAppointment } from "@/server/services/business-admin";

export const POST = route<z.infer<typeof statusSchema>, { id: string }>({ schema: statusSchema }, async (i, req, { id }) => {
  const { user, business } = await dashCtx(req);
  await transitionAppointment(business.id, id, i.action, user.id, { reason: i.reason });
});
