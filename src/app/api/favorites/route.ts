import { currentUser, route } from "@/server/http";
import { requireRole } from "@/server/auth/session";
import { favoriteSchema } from "@/server/schemas";
import { addFavorite, removeFavorite } from "@/server/services/account";

export const POST = route({ schema: favoriteSchema }, async (i) => {
  const user = requireRole(await currentUser(), "CUSTOMER", "OWNER", "BARBER", "ADMIN");
  await addFavorite(user.id, i.businessId);
});
export const DELETE = route({ schema: favoriteSchema }, async (i) => {
  const user = requireRole(await currentUser(), "CUSTOMER", "OWNER", "BARBER", "ADMIN");
  await removeFavorite(user.id, i.businessId);
});
