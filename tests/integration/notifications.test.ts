import { beforeEach, describe, expect, it, vi } from "vitest";
import { cairoToUtcMs } from "@/lib/time";
import { db } from "@/server/db";
import { DevSmsProvider, setSmsProvider } from "@/server/providers/sms";
import { DevWhatsAppProvider, setWhatsAppProvider, type WhatsAppProvider } from "@/server/providers/whatsapp";
import { createBooking } from "@/server/services/booking";

const NOW = Date.parse("2030-01-01T00:00:00Z");
let biz: string, svc: string, barber: string, custId: string;
const book = () => createBooking({ businessId: biz, serviceIds: [svc], barberId: barber, startAt: new Date(cairoToUtcMs("2030-01-07", 600)), customerName: "Mona", customerPhone: "01012345678", customerId: custId, nowMs: NOW });

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory" RESTART IDENTITY CASCADE`);
  DevSmsProvider.sent.length = 0; DevWhatsAppProvider.sent.length = 0;
  setSmsProvider(new DevSmsProvider());
  setWhatsAppProvider(new DevWhatsAppProvider());
  custId = (await db.user.create({ data: { name: "c", email: "c@x.co", locale: "en" } })).id;
  const owner = await db.user.create({ data: { name: "o", email: "o@x.co", role: "OWNER" } });
  const cat = await db.serviceCategory.create({ data: { slug: "c", nameAr: "ق", nameEn: "C" } });
  biz = (await db.business.create({ data: { ownerId: owner.id, slug: "b", nameAr: "الصالون", nameEn: "The Shop", phone: "+201099999999", verification: "APPROVED", minNoticeMinutes: 60 } })).id;
  for (const wd of [0, 1, 2, 3, 4]) await db.workingHours.create({ data: { businessId: biz, weekday: wd, startMin: 600, endMin: 1080 } });
  svc = (await db.service.create({ data: { businessId: biz, categoryId: cat.id, nameAr: "خ", nameEn: "Cut", price: 100, durationMin: 30 } })).id;
  barber = (await db.barber.create({ data: { businessId: biz, nameAr: "A", nameEn: "A", services: { create: [{ serviceId: svc }] } } })).id;
});

describe("booking notifications", () => {
  it("sends WhatsApp to customer and owner, in the customer's language, plus an in-app notice", async () => {
    await book();
    const toCustomer = DevWhatsAppProvider.sent.find((m) => m.to === "+201012345678")!;
    expect(toCustomer).toMatchObject({ template: "booking_created", language: "en" });
    expect(toCustomer.params[0]).toBe("The Shop");
    expect(DevWhatsAppProvider.sent.find((m) => m.to === "+201099999999")!.template).toBe("owner_created");
    expect(DevSmsProvider.sent).toHaveLength(0); // WhatsApp succeeded: no SMS
    expect(await db.notification.count({ where: { userId: custId, channel: "IN_APP" } })).toBe(1);
  });
  it("falls back to SMS when WhatsApp fails and records the channel", async () => {
    const down: WhatsAppProvider = { send: vi.fn().mockRejectedValue(new Error("403")) };
    setWhatsAppProvider(down);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await book();
    expect(DevSmsProvider.sent.map((s) => s.to)).toContain("+201012345678");
    expect(DevSmsProvider.sent[0].text).toContain("The Shop");
    expect(await db.notification.count({ where: { userId: custId, channel: "SMS" } })).toBe(1);
  });
  it("never fails the booking when every channel is down", async () => {
    setWhatsAppProvider({ send: async () => { throw new Error("x"); } });
    setSmsProvider({ send: async () => { throw new Error("y"); } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const a = await book();
    expect(await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "CONFIRMED" });
    expect(await db.notification.count({ where: { body: { startsWith: "[failed]" } } })).toBe(2) // one failed row per channel tried;
  });
  it("uses Arabic for customers whose locale is ar", async () => {
    await db.user.update({ where: { id: custId }, data: { locale: "ar" } });
    await book();
    const m = DevWhatsAppProvider.sent.find((x) => x.to === "+201012345678")!;
    expect(m.language).toBe("ar");
  });
});
