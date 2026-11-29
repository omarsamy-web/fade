import { currentUser } from "./http";
import { resolveBusiness } from "./services/business-admin";

/** Dashboard request context: the acting user and the business they may manage (admins pass ?businessId=). */
export async function dashCtx(req: Request) {
  return resolveBusiness(await currentUser(), new URL(req.url).searchParams.get("businessId"));
}
