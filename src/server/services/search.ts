import { Prisma } from "@prisma/client";
import { z } from "zod";
import { haversineKm } from "@/lib/geo";
import { db } from "../db";
import { nextAvailableMany } from "./availability";

export const PAGE_SIZE = 12;
const MAX_DISTANCE_CANDIDATES = 2000;

const num = z.coerce.number().finite();
export const searchSchema = z.object({
  q: z.string().trim().max(80).optional(),
  city: z.string().max(60).optional(),
  area: z.string().max(60).optional(),
  category: z.string().max(60).optional(),
  minPrice: num.min(0).optional(),
  maxPrice: num.min(0).optional(),
  minRating: num.min(0).max(5).optional(),
  sort: z.enum(["popularity", "rating", "price_asc", "price_desc", "distance"]).default("popularity"),
  lat: num.min(-90).max(90).optional(),
  lng: num.min(-180).max(180).optional(),
  available: z.enum(["today", "week"]).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type SearchParams = z.infer<typeof searchSchema>;

/** Parse untrusted query params; invalid values are dropped rather than failing the page. */
export function parseSearch(raw: Record<string, string | string[] | undefined>): SearchParams {
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]).filter(([, v]) => v !== undefined && v !== ""));
  const r = searchSchema.safeParse(flat);
  if (r.success) return r.data;
  for (const issue of r.error.issues) delete flat[issue.path[0] as string];
  return searchSchema.parse(flat);
}

const include = {
  location: { include: { area: { include: { city: true } } } },
  services: { where: { isActive: true }, orderBy: { price: "asc" }, take: 3, select: { id: true, nameAr: true, nameEn: true } },
} satisfies Prisma.BusinessInclude;

function buildWhere(p: SearchParams): Prisma.BusinessWhereInput {
  const and: Prisma.BusinessWhereInput[] = [{ isActive: true, verification: "APPROVED" }];
  if (p.q) {
    and.push({ OR: [
      { nameAr: { contains: p.q, mode: "insensitive" } },
      { nameEn: { contains: p.q, mode: "insensitive" } },
      { barbers: { some: { isActive: true, OR: [{ nameAr: { contains: p.q, mode: "insensitive" } }, { nameEn: { contains: p.q, mode: "insensitive" } }] } } },
      { services: { some: { isActive: true, OR: [{ nameAr: { contains: p.q, mode: "insensitive" } }, { nameEn: { contains: p.q, mode: "insensitive" } }] } } },
    ] });
  }
  if (p.area) and.push({ location: { area: { slug: p.area } } });
  else if (p.city) and.push({ location: { area: { city: { slug: p.city } } } });
  if (p.category) and.push({ services: { some: { isActive: true, category: { slug: p.category } } } });
  if (p.minPrice !== undefined || p.maxPrice !== undefined)
    and.push({ minPrice: { ...(p.minPrice !== undefined ? { gte: p.minPrice } : {}), ...(p.maxPrice !== undefined ? { lte: p.maxPrice } : {}) } });
  if (p.minRating) and.push({ ratingAvg: { gte: p.minRating }, ratingCount: { gt: 0 } });
  return { AND: and };
}

const orderFor = (sort: SearchParams["sort"]): Prisma.BusinessOrderByWithRelationInput[] => {
  switch (sort) {
    case "rating": return [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { id: "asc" }];
    case "price_asc": return [{ minPrice: { sort: "asc", nulls: "last" } }, { id: "asc" }];
    case "price_desc": return [{ minPrice: { sort: "desc", nulls: "last" } }, { id: "asc" }];
    default: return [{ ratingCount: "desc" }, { ratingAvg: "desc" }, { id: "asc" }]; // popularity ≈ review volume
  }
};

const AVAILABLE_CANDIDATE_CAP = 150;

export async function searchBusinesses(p: SearchParams) {
  const where = buildWhere(p);
  const skip = (p.page - 1) * PAGE_SIZE;
  const point = p.lat !== undefined && p.lng !== undefined ? { lat: p.lat, lng: p.lng } : null;
  const km = (l: { lat: number | null; lng: number | null } | null) => (point && l?.lat != null && l.lng != null ? haversineKm(point, { lat: l.lat, lng: l.lng }) : null);

  if (p.available) {
    // Availability is computed from schedules, so filter over a capped candidate set then paginate in memory.
    const cands = await db.business.findMany({ where, include, orderBy: orderFor(p.sort), take: AVAILABLE_CANDIDATE_CAP });
    const next = await nextAvailableMany(cands.map((c) => c.id), p.available === "today" ? 0 : 7);
    let rows = cands.filter((c) => next.get(c.id)).map((c) => ({ ...c, distanceKm: km(c.location), nextAvailableAt: next.get(c.id) ?? null }));
    if (p.sort === "distance" && point) rows = rows.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    return { total: rows.length, items: rows.slice(skip, skip + PAGE_SIZE) };
  }

  let total: number;
  let items: (Awaited<ReturnType<typeof fetchPage>>[number] & { distanceKm: number | null })[];
  if (p.sort === "distance" && point) {
    // Distance is computed in-process over a capped candidate set. For very large catalogues, move to PostGIS.
    const cands = await db.business.findMany({ where, select: { id: true, location: { select: { lat: true, lng: true } } }, take: MAX_DISTANCE_CANDIDATES });
    const ranked = cands.map((c) => ({ id: c.id, km: km(c.location) ?? Infinity })).sort((a, b) => a.km - b.km || a.id.localeCompare(b.id));
    const slice = ranked.slice(skip, skip + PAGE_SIZE);
    const rows = await db.business.findMany({ where: { id: { in: slice.map((s) => s.id) } }, include });
    const byId = new Map(rows.map((r) => [r.id, r]));
    total = ranked.length;
    items = slice.flatMap((s) => (byId.has(s.id) ? [{ ...byId.get(s.id)!, distanceKm: Number.isFinite(s.km) ? s.km : null }] : []));
  } else {
    const [count, rows] = await Promise.all([db.business.count({ where }), fetchPage(where, p.sort, skip)]);
    total = count;
    items = rows.map((r) => ({ ...r, distanceKm: km(r.location) }));
  }
  const next = await nextAvailableMany(items.map((i) => i.id), 7);
  return { total, items: items.map((i) => ({ ...i, nextAvailableAt: next.get(i.id) ?? null })) };
}

const fetchPage = (where: Prisma.BusinessWhereInput, sort: SearchParams["sort"], skip: number) =>
  db.business.findMany({ where, include, orderBy: orderFor(sort), skip, take: PAGE_SIZE });
