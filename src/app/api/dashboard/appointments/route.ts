import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { walkInSchema } from "@/server/schemas";
import { createBooking } from "@/server/services/booking";
import { dashAppointments } from "@/server/services/read";

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD (exclusive, Cairo dates)&barberId=&status= */
export const GET = route({ mutating: false }, async (_i, req) => {
  const { business } = await dashCtx(req);
  return dashAppointments(business.id, new URL(req.url).searchParams);
});

export const POST = route({ schema: walkInSchema }, async (i, req) => {
  const { business } = await dashCtx(req);
  const a = await createBooking({ ...i, businessId: business.id, startAt: new Date(i.startAt), source: "WALK_IN", customerId: null });
  return { id: a.id };
});
