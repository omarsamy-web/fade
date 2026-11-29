import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { parseSearch, searchBusinesses } from "@/server/services/search";

const names = async (raw: Record<string, string>) => (await searchBusinesses(parseSearch(raw))).items.map((b) => b.slug);

beforeAll(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","Governorate","ServiceCategory" RESTART IDENTITY CASCADE`);
  const gov = await db.governorate.create({ data: { nameAr: "ق", nameEn: "Cairo", slug: "cairo" } });
  const city = await db.city.create({ data: { nameAr: "ق", nameEn: "Cairo", slug: "cairo-c", governorateId: gov.id } });
  const [maadi, nasr] = await Promise.all([
    db.area.create({ data: { nameAr: "المعادي", nameEn: "Maadi", slug: "maadi", cityId: city.id } }),
    db.area.create({ data: { nameAr: "مدينة نصر", nameEn: "Nasr City", slug: "nasr", cityId: city.id } }),
  ]);
  const cat = await db.serviceCategory.create({ data: { slug: "haircut", nameAr: "قص", nameEn: "Haircut" } });
  const owner = await db.user.create({ data: { name: "O", email: "o@x.co", role: "OWNER" } });
  const mk = async (slug: string, o: { area: { id: string }; lat: number; lng: number; price: number; rating: number; count: number; verification?: "APPROVED" | "PENDING"; svc?: string }) => {
    const b = await db.business.create({
      data: {
        ownerId: owner.id, slug, nameAr: slug, nameEn: slug, phone: "+201012345678", verification: o.verification ?? "APPROVED",
        minPrice: o.price, ratingAvg: o.rating, ratingCount: o.count,
        location: { create: { areaId: o.area.id, address: "x", lat: o.lat, lng: o.lng } },
      },
    });
    await db.service.create({ data: { businessId: b.id, categoryId: cat.id, nameAr: "ق", nameEn: o.svc ?? "Haircut", price: o.price, durationMin: 30 } });
  };
  await mk("alpha", { area: maadi, lat: 29.96, lng: 31.25, price: 100, rating: 4.8, count: 50 });
  await mk("bravo", { area: nasr, lat: 30.05, lng: 31.33, price: 200, rating: 4.0, count: 100, svc: "Beard sculpt" });
  await mk("charlie", { area: nasr, lat: 30.06, lng: 31.34, price: 50, rating: 3.0, count: 5 });
  await mk("hidden", { area: nasr, lat: 30.06, lng: 31.34, price: 10, rating: 5, count: 99, verification: "PENDING" });
});

describe("searchBusinesses", () => {
  it("never returns unapproved businesses", async () => {
    expect(await names({})).not.toContain("hidden");
  });
  it("filters by name, service text, area, price and rating", async () => {
    expect(await names({ q: "ALPH" })).toEqual(["alpha"]);
    expect(await names({ q: "beard" })).toEqual(["bravo"]);
    expect((await names({ area: "nasr" })).sort()).toEqual(["bravo", "charlie"]);
    expect((await names({ minPrice: "60", maxPrice: "150" }))).toEqual(["alpha"]);
    expect((await names({ minRating: "4" })).sort()).toEqual(["alpha", "bravo"]);
    expect(await names({ category: "nope" })).toEqual([]);
  });
  it("sorts by popularity, rating, price and distance", async () => {
    expect(await names({ sort: "popularity" })).toEqual(["bravo", "alpha", "charlie"]);
    expect(await names({ sort: "rating" })).toEqual(["alpha", "bravo", "charlie"]);
    expect(await names({ sort: "price_asc" })).toEqual(["charlie", "alpha", "bravo"]);
    expect(await names({ sort: "price_desc" })).toEqual(["bravo", "alpha", "charlie"]);
    const r = await searchBusinesses(parseSearch({ sort: "distance", lat: "29.96", lng: "31.25" }));
    expect(r.items.map((b) => b.slug)).toEqual(["alpha", "bravo", "charlie"]);
    expect(r.items[0].distanceKm).toBeLessThan(0.5);
  });
  it("paginates and tolerates junk params", async () => {
    const r = await searchBusinesses(parseSearch({ page: "2" }));
    expect(r.total).toBe(3);
    expect(r.items).toHaveLength(0);
    expect((await names({ sort: "bogus", minPrice: "abc", page: "-4" })).length).toBe(3);
  });
  it("treats SQL-ish input as plain text", async () => {
    expect(await names({ q: "'; DROP TABLE \"Business\"; --" })).toEqual([]);
    expect((await db.business.count())).toBe(4);
  });
});

describe("availability-aware search", () => {
  it("shows next available slot and filters by availability", async () => {
    const owner = await db.user.findFirstOrThrow();
    const alpha = await db.business.findFirstOrThrow({ where: { slug: "alpha" } });
    const svc = await db.service.findFirstOrThrow({ where: { businessId: alpha.id } });
    // give alpha one barber who works every day 00:00-24:00 so something is always bookable; others have no barbers
    await db.workingHours.createMany({ data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ businessId: alpha.id, weekday, startMin: 0, endMin: 1440 })) });
    await db.barber.create({ data: { businessId: alpha.id, nameAr: "ا", nameEn: "A", services: { create: { serviceId: svc.id } } } });
    void owner;
    const all = await searchBusinesses(parseSearch({}));
    expect(all.items.find((b) => b.slug === "alpha")?.nextAvailableAt).toBeInstanceOf(Date);
    expect(all.items.find((b) => b.slug === "bravo")?.nextAvailableAt).toBeNull();
    expect((await searchBusinesses(parseSearch({ available: "week" }))).items.map((b) => b.slug)).toEqual(["alpha"]);
  });
});
