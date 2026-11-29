import { AppError } from "@/server/errors";
import { dashCtx } from "@/server/dash";
import { route } from "@/server/http";
import { MAX_IMAGE_BYTES } from "@/server/providers/storage";
import { uploadBusinessImage } from "@/server/services/business-admin";

export const POST = route({ limit: { key: "upload", max: 30, windowMs: 3600_000 } }, async (_i, req) => {
  const { user, business } = await dashCtx(req);
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_IMAGE_BYTES + 64 * 1024) throw new AppError("VALIDATION", "File too large (max 5MB)");
  const form = await req.formData();
  const file = form.get("file");
  const kind = form.get("kind");
  if (!(file instanceof File) || (kind !== "logo" && kind !== "cover" && kind !== "gallery")) throw new AppError("VALIDATION", "file and kind required");
  return uploadBusinessImage(business.id, kind, Buffer.from(await file.arrayBuffer()), user.id);
});
