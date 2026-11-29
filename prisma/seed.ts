/**
 * Development seed. Reference data (governorates, cities, areas, categories) is also safe for production;
 * demo businesses/users are created only when SEED_DEMO=1 (default in non-production).
 */
import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "node:crypto";

const db = new PrismaClient();
const hash = (pw: string) => {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${scryptSync(pw, salt, 64).toString("base64")}`;
};

type City = { ar: string; en: string; areas: [string, string, string][] };
const geo: Record<string, { ar: string; en: string; cities: Record<string, City> }> = {
  cairo: {
    ar: "القاهرة",
    en: "Cairo",
    cities: {
      "cairo-city": {
        ar: "القاهرة",
        en: "Cairo",
        areas: [
          ["nasr-city", "مدينة نصر", "Nasr City"],
          ["maadi", "المعادي", "Maadi"],
          ["heliopolis", "مصر الجديدة", "Heliopolis"],
          ["zamalek", "الزمالك", "Zamalek"],
          ["new-cairo", "التجمع الخامس", "New Cairo"],
        ],
      },
    },
  },
  giza: {
    ar: "الجيزة",
    en: "Giza",
    cities: {
      "giza-city": {
        ar: "الجيزة",
        en: "Giza",
        areas: [
          ["dokki", "الدقي", "Dokki"],
          ["mohandessin", "المهندسين", "Mohandessin"],
          ["haram", "الهرم", "Haram"],
        ],
      },
      "sheikh-zayed": { ar: "الشيخ زايد", en: "Sheikh Zayed", areas: [["zayed-1", "الحي الأول", "District 1"]] },
    },
  },
  alexandria: {
    ar: "الإسكندرية",
    en: "Alexandria",
    cities: {
      "alexandria-city": {
        ar: "الإسكندرية",
        en: "Alexandria",
        areas: [
          ["smouha", "سموحة", "Smouha"],
          ["san-stefano", "سان ستيفانو", "San Stefano"],
          ["sidi-gaber", "سيدي جابر", "Sidi Gaber"],
        ],
      },
    },
  },
};

const categories: [string, string, string][] = [
  ["haircut", "قص شعر", "Haircut"],
  ["beard", "حلاقة ذقن", "Beard"],
  ["grooming", "عناية", "Grooming"],
  ["kids", "أطفال", "Kids"],
  ["coloring", "صبغة", "Coloring"],
  ["packages", "باقات", "Packages"],
];

async function reference() {
  for (const [gs, g] of Object.entries(geo)) {
    const gov = await db.governorate.upsert({ where: { slug: gs }, update: {}, create: { slug: gs, nameAr: g.ar, nameEn: g.en } });
    for (const [cs, c] of Object.entries(g.cities)) {
      const city = await db.city.upsert({ where: { slug: cs }, update: {}, create: { slug: cs, nameAr: c.ar, nameEn: c.en, governorateId: gov.id } });
      for (const [as, ar, en] of c.areas)
        await db.area.upsert({ where: { slug: as }, update: {}, create: { slug: as, nameAr: ar, nameEn: en, cityId: city.id } });
    }
  }
  for (const [i, [slug, ar, en]] of categories.entries())
    await db.serviceCategory.upsert({ where: { slug }, update: {}, create: { slug, nameAr: ar, nameEn: en, sortOrder: i } });
  await db.platformSetting.upsert({ where: { key: "commission_percent" }, update: {}, create: { key: "commission_percent", value: "10" } });
}

const demo = [
  { slug: "the-gentlemen-nasr-city", ar: "ذا جنتلمان", en: "The Gentlemen", area: "nasr-city", lat: 30.0561, lng: 31.3301, featured: true },
  { slug: "maadi-cuts", ar: "كتس المعادي", en: "Maadi Cuts", area: "maadi", lat: 29.9602, lng: 31.2569, featured: true },
  { slug: "zamalek-barber-house", ar: "بيت حلاق الزمالك", en: "Zamalek Barber House", area: "zamalek", lat: 30.0626, lng: 31.2197, featured: false },
  { slug: "dokki-classic", ar: "كلاسيك الدقي", en: "Dokki Classic", area: "dokki", lat: 30.0384, lng: 31.2119, featured: false },
  { slug: "smouha-fade-lab", ar: "معمل الفيد - سموحة", en: "Smouha Fade Lab", area: "smouha", lat: 31.2156, lng: 29.9427, featured: true },
  { slug: "new-cairo-studio", ar: "ستوديو التجمع", en: "New Cairo Studio", area: "new-cairo", lat: 30.0074, lng: 31.4913, featured: false },
];

const comments: [number, string][] = [
  [5, "قصة ممتازة والتعامل راقي، هرجع تاني."],
  [4, "Clean shop and a great fade. Slightly busy at peak time."],
  [5, "أحسن حلاق جربته في المنطقة."],
];

async function demoData() {
  const pw = process.env.SEED_PASSWORD ?? "Password123!";
  await db.user.upsert({ where: { email: "admin@fade.test" }, update: {}, create: { email: "admin@fade.test", name: "Admin", role: "ADMIN", passwordHash: hash(pw) } });
  await db.user.upsert({
    where: { email: "customer@fade.test" },
    update: {},
    create: { email: "customer@fade.test", phone: "+201001234567", name: "Mona Customer", passwordHash: hash(pw), customerProfile: { create: {} } },
  });
  const customer = await db.user.findUniqueOrThrow({ where: { email: "customer@fade.test" } });
  const cats = Object.fromEntries((await db.serviceCategory.findMany()).map((c) => [c.slug, c.id]));
  for (const [i, d] of demo.entries()) {
    if (await db.business.findUnique({ where: { slug: d.slug } })) continue;
    const owner = await db.user.upsert({
      where: { email: `owner${i + 1}@fade.test` },
      update: {},
      create: { email: `owner${i + 1}@fade.test`, name: `Owner ${i + 1}`, role: "OWNER", passwordHash: hash(pw) },
    });
    const area = await db.area.findUniqueOrThrow({ where: { slug: d.area } });
    const biz = await db.business.create({
      data: {
        ownerId: owner.id,
        slug: d.slug,
        nameAr: d.ar,
        nameEn: d.en,
        phone: `+2010${String(1000000 + i * 1111).padStart(8, "0")}`,
        descriptionAr: "صالون حلاقة رجالي بخدمة احترافية وأجواء مريحة.",
        descriptionEn: "Professional men's grooming in a relaxed setting.",
        isFeatured: d.featured,
        verification: "APPROVED",
        minPrice: 60 + i * 10,
        location: { create: { areaId: area.id, address: `${d.en}, Egypt`, lat: d.lat, lng: d.lng } },
        verificationDoc: { create: { status: "APPROVED" } },
      },
    });
    for (let wd = 0; wd < 7; wd++)
      if (wd !== 5) await db.workingHours.create({ data: { businessId: biz.id, weekday: wd, startMin: 600, endMin: 1380 } });
    const services = await Promise.all([
      db.service.create({ data: { businessId: biz.id, categoryId: cats.haircut, nameAr: "قص شعر", nameEn: "Haircut", price: 100 + i * 20, durationMin: 30 } }),
      db.service.create({ data: { businessId: biz.id, categoryId: cats.beard, nameAr: "تحديد ذقن", nameEn: "Beard trim", price: 60 + i * 10, durationMin: 20 } }),
      db.service.create({
        data: { businessId: biz.id, categoryId: cats.packages, nameAr: "شعر + ذقن", nameEn: "Haircut + beard", price: 150 + i * 25, discountPrice: 140 + i * 25, durationMin: 50 },
      }),
    ]);
    for (const [j, n] of [
      ["أحمد", "Ahmed"],
      ["كريم", "Karim"],
    ].entries()) {
      const b = await db.barber.create({
        data: { businessId: biz.id, nameAr: n[0], nameEn: n[1], services: { create: services.map((s) => ({ serviceId: s.id })) } },
      });
      await db.break.create({ data: { barberId: b.id, weekday: j, startMin: 840, endMin: 900 } });
    }
    // two past completed appointments with reviews so ratings are derived from real rows
    const barber = await db.barber.findFirstOrThrow({ where: { businessId: biz.id } });
    let sum = 0;
    for (const k of [0, 1]) {
      const [rating, comment] = comments[(i + k) % comments.length];
      const start = new Date(Date.UTC(2026, 10, 1 + k * 3 + i, 12));
      const appt = await db.appointment.create({
        data: {
          businessId: biz.id, barberId: barber.id, customerId: customer.id, customerName: customer.name, customerPhone: "+201001234567",
          startAt: start, endAt: new Date(start.getTime() + 30 * 60000), status: "COMPLETED", subtotal: services[0].price, total: services[0].price,
          items: { create: { serviceId: services[0].id, nameSnapshot: services[0].nameEn, price: services[0].price, durationMin: 30 } },
        },
      });
      await db.review.create({ data: { appointmentId: appt.id, businessId: biz.id, userId: customer.id, rating, comment } });
      sum += rating;
    }
    await db.business.update({ where: { id: biz.id }, data: { ratingAvg: sum / 2, ratingCount: 2 } });
  }
}

async function main() {
  await reference();
  if (process.env.SEED_DEMO === "1" || (process.env.SEED_DEMO !== "0" && process.env.NODE_ENV !== "production")) await demoData();
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
