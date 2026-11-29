import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { profileSchema } from "@/server/schemas";
import { updateProfile } from "@/server/services/account";

export const PATCH = route({ schema: profileSchema }, async (input) => {
  const user = requireUser(await currentUser());
  await updateProfile(user.id, input);
});
