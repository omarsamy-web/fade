import { currentUser } from "./http";
import { adminOnly } from "./services/admin";

/** Resolves the acting admin or throws UNAUTHENTICATED/FORBIDDEN. Call at the top of every /api/admin handler. */
export async function requireAdmin() {
  return adminOnly(await currentUser());
}
