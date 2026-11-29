import type { z } from "zod";
import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { scheduleSchema } from "@/server/schemas";
import { setBarberSchedule } from "@/server/services/business-admin";

export const PUT = route<z.infer<typeof scheduleSchema>, { id: string }>({ schema: scheduleSchema }, async (i, req, { id }) => {
  const { user, business } = await dashCtx(req);
  await setBarberSchedule(business.id, id, i, user.id);
});
