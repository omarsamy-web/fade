import { AppError } from "@/server/errors";
import { requireAdmin } from "@/server/admin-route";
import { route } from "@/server/http";
import { deleteGeo, type GeoKind } from "@/server/services/admin";

export const DELETE = route<undefined, { kind: string; id: string }>({}, async (_i, _r, { kind, id }) => {
  const admin = await requireAdmin();
  if (kind !== "governorate" && kind !== "city" && kind !== "area") throw new AppError("NOT_FOUND");
  await deleteGeo(admin, kind as GeoKind, id);
});
