import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { getAccountData } from "@/server/services/account";

export const GET = route({ mutating: false }, async () => {
  const user = requireUser(await currentUser());
  return { user, ...(await getAccountData(user.id)) };
});
