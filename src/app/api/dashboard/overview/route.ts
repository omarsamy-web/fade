import { dashCtx } from "@/server/dash";
import { AppError } from "@/server/errors";
import { currentUser, route } from "@/server/http";
import { overview } from "@/server/services/business-admin";

/** Dashboard home. An OWNER without a business gets `business: null` so the app can show the registration form. */
export const GET = route({ mutating: false }, async (_i, req) => {
  try {
    const { business } = await dashCtx(req);
    return { business, overview: await overview(business.id) };
  } catch (e) {
    if (e instanceof AppError && e.code === "FORBIDDEN" && (await currentUser())?.role === "OWNER") return { business: null, overview: null };
    throw e;
  }
});
