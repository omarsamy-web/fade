import { db } from "../db";

const visible = { isActive: true, verification: "APPROVED" as const };
const cardInclude = { location: { include: { area: { include: { city: true } } } } };

export async function getHomeData() {
  const [featured, topRated, areas, categories, offers, reviews] = await Promise.all([
    db.business.findMany({ where: { ...visible, isFeatured: true }, include: cardInclude, orderBy: { ratingAvg: "desc" }, take: 6 }),
    db.business.findMany({ where: { ...visible, ratingCount: { gt: 0 } }, include: cardInclude, orderBy: [{ ratingAvg: "desc" }, { ratingCount: "desc" }], take: 6 }),
    db.area.findMany({ include: { city: true }, orderBy: { nameEn: "asc" } }),
    db.serviceCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    db.service.findMany({
      where: { isActive: true, discountPrice: { not: null }, business: visible },
      include: { business: { select: { slug: true, nameAr: true, nameEn: true } } },
      take: 6,
    }),
    db.review.findMany({
      where: { isHidden: false, comment: { not: null }, business: visible },
      include: { user: { select: { name: true } }, business: { select: { slug: true, nameAr: true, nameEn: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);
  return { featured, topRated, areas, categories, offers, reviews };
}

export async function getBusinessBySlug(slug: string) {
  return db.business.findFirst({
    where: { slug, ...visible },
    include: {
      location: { include: { area: { include: { city: { include: { governorate: true } } } } } },
      images: { orderBy: { sortOrder: "asc" } },
      workingHours: { where: { barberId: null }, orderBy: [{ weekday: "asc" }, { startMin: "asc" }] },
      services: { where: { isActive: true }, include: { category: true }, orderBy: [{ category: { sortOrder: "asc" } }, { price: "asc" }] },
      barbers: { where: { isActive: true }, orderBy: { createdAt: "asc" } },
      reviews: { where: { isHidden: false }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
}

export async function recomputeRating(businessId: string) {
  const agg = await db.review.aggregate({ where: { businessId, isHidden: false }, _avg: { rating: true }, _count: true });
  await db.business.update({ where: { id: businessId }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
}
