import { requireUser } from "@/server/auth/session";
import { clearSessionCookie, currentUser, route } from "@/server/http";
import { deleteAccountSchema } from "@/server/schemas";
import { deleteAccount } from "@/server/services/account";

/** Permanently delete the caller's account (store requirement). Body: `{ password }`, or `{ confirm: true }` for OTP-only accounts. */
export const POST = route({ schema: deleteAccountSchema, limit: { key: "delete-account", max: 5, windowMs: 3600_000 } }, async (i) => {
  await deleteAccount(requireUser(await currentUser()), i);
  await clearSessionCookie();
});
