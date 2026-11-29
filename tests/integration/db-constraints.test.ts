import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";

describe("database-level double-booking guard", () => {
  let barberId = "", businessId = "";
  beforeAll(async () => {
    await db.$executeRawUnsafe(`TRUNCATE "User","Business" RESTART IDENTITY CASCADE`);
    const owner = await db.user.create({ data: { name: "O", email: "o@x.co", role: "OWNER" } });
    const b = await db.business.create({ data: { ownerId: owner.id, slug: "x", nameAr: "ص", nameEn: "X", phone: "+201012345678" } });
    businessId = b.id;
    barberId = (await db.barber.create({ data: { businessId, nameAr: "ح", nameEn: "H" } })).id;
  });
  const appt = (h: number, status: "CONFIRMED" | "CANCELLED" = "CONFIRMED", len = 1) =>
    db.appointment.create({
      data: {
        businessId, barberId, customerName: "C", customerPhone: "+201012345678", status,
        startAt: new Date(Date.UTC(2030, 0, 1, h)), endAt: new Date(Date.UTC(2030, 0, 1, h + len)),
        subtotal: 100, total: 100,
      },
    });

  it("rejects overlapping active appointments for the same barber", async () => {
    await appt(10);
    await expect(appt(10)).rejects.toThrow();
    await expect(db.appointment.create({ data: { businessId, barberId, customerName: "C", customerPhone: "x", startAt: new Date(Date.UTC(2030, 0, 1, 10, 30)), endAt: new Date(Date.UTC(2030, 0, 1, 11, 30)), subtotal: 1, total: 1 } })).rejects.toThrow();
  });
  it("allows back-to-back and cancelled overlaps", async () => {
    await appt(11);
    await appt(10, "CANCELLED");
  });
  it("two concurrent inserts for the same slot: exactly one succeeds", async () => {
    const r = await Promise.allSettled([appt(15), appt(15)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
});
