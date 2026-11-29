import { z } from "zod";
import { isDateStr } from "@/lib/time";
import { AppError } from "@/server/errors";
import { route } from "@/server/http";
import { getAvailability } from "@/server/services/availability";
import { db } from "@/server/db";

const q = z.object({ date: z.string().refine(isDateStr), serviceIds: z.string().min(1).max(200), barberId: z.string().max(40).optional() });

export const GET = route<undefined, { slug: string }>({ mutating: false, limit: { key: "avail", max: 120, windowMs: 60_000 } }, async (_i, req, { slug }) => {
  const parsed = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  const biz = await db.business.findFirst({ where: { slug, isActive: true, verification: "APPROVED" }, select: { id: true } });
  if (!biz) throw new AppError("NOT_FOUND");
  const serviceIds = parsed.serviceIds.split(",").slice(0, 5);
  const r = await getAvailability({ businessId: biz.id, serviceIds, barberId: parsed.barberId ?? "any", date: parsed.date });
  if (!r) throw new AppError("NOT_FOUND");
  return r;
});
