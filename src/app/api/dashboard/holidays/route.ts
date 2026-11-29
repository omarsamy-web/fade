import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { holidaySchema } from "@/server/schemas";
import { addHoliday } from "@/server/services/business-admin";

export const POST = route({ schema: holidaySchema }, async (i, req) => {
  const { business } = await dashCtx(req);
  return { id: (await addHoliday(business.id, i.date, i.reason)).id };
});
