import { beforeEach, describe, expect, it } from "vitest";
import { cairoToUtcMs } from "@/lib/time";
import { db } from "@/server/db";
import { activeSessionId, createSession, destroyAllSessions, destroySession } from "@/server/auth/session";
import { DevPushProvider, setPushProvider, type PushProvider } from "@/server/providers/push";
import { DevSmsProvider, setSmsProvider } from "@/server/providers/sms";
import { DevWhatsAppProvider, setWhatsAppProvider } from "@/server/providers/whatsapp";
import { createBooking } from "@/server/services/booking";
import { pushToUser, registerDevice, unregisterDevice } from "@/server/services/devices";
import { reviewVerification } from "@/server/services/admin";

const NOW = Date.parse("2030-01-01T00:00:00Z");
const TOKEN = (n: string) => `fcm-token-${n}-${"x".repeat(20)}`;
let biz: string, svc: string, barber: string, custId: string, ownerId: string;

async function login(userId: string) {
  const s = await createSession(userId);
  return { raw: s.token, id: (await activeSessionId(s.token))! };
}

beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business","ServiceCategory","Session" RESTART IDENTITY CASCADE`);
  DevPushProvider.sent.length = 0;
  setPushProvider(new DevPushProvider());
  setSmsProvider(new DevSmsProvider());
  setWhatsAppProvider(new DevWhatsAppProvider());
  custId = (await db.user.create({ data: { name: "c", email: "c@x.co", locale: "ar" } })).id;
  ownerId = (await db.user.create({ data: { name: "o", email: "o@x.co", role: "OWNER" } })).id;
  const cat = await db.serviceCategory.create({ data: { slug: "c", nameAr: "ق", nameEn: "C" } });
  biz = (await db.business.create({ data: { ownerId, slug: "b", nameAr: "الصالون", nameEn: "The Shop", phone: "+201099999999", verification: "APPROVED", minNoticeMinutes: 60 } })).id;
  for (const wd of [0, 1, 2, 3, 4]) await db.workingHours.create({ data: { businessId: biz, weekday: wd, startMin: 600, endMin: 1080 } });
  svc = (await db.service.create({ data: { businessId: biz, categoryId: cat.id, nameAr: "خ", nameEn: "Cut", price: 100, durationMin: 30 } })).id;
  barber = (await db.barber.create({ data: { businessId: biz, nameAr: "A", nameEn: "A", services: { create: [{ serviceId: svc }] } } })).id;
});

const book = () => createBooking({ businessId: biz, serviceIds: [svc], barberId: barber, startAt: new Date(cairoToUtcMs("2030-01-07", 600)), customerName: "Mona", customerPhone: "01012345678", customerId: custId, nowMs: NOW });

describe("push notifications", () => {
  it("pushes booking events to the customer (in their language) and the owner, with the screen to open", async () => {
    await registerDevice(custId, (await login(custId)).id, TOKEN("cust"), "android");
    await registerDevice(ownerId, (await login(ownerId)).id, TOKEN("owner"), "ios");
    const a = await book();
    const toCust = DevPushProvider.sent.find((p) => p.token === TOKEN("cust"))!;
    expect(toCust.msg).toMatchObject({ title: "فيد", data: { route: "/bookings", appointmentId: a.id } });
    expect(toCust.msg.body).toContain("الصالون");
    const toOwner = DevPushProvider.sent.find((p) => p.token === TOKEN("owner"))!;
    expect(toOwner.msg.data).toMatchObject({ route: "/dashboard" });
    expect(toOwner.msg.body).toContain("Mona");
  });

  it("stops pushing when the session ends (logout, suspension, password reset) or the device unregisters", async () => {
    const s = await login(custId);
    await registerDevice(custId, s.id, TOKEN("a"), "android");
    await pushToUser(custId, { title: "t", body: "1" });
    expect(DevPushProvider.sent).toHaveLength(1);
    await destroySession(s.raw);
    expect(await db.deviceToken.count()).toBe(0); // cascaded with the session
    const s2 = await login(custId);
    await registerDevice(custId, s2.id, TOKEN("b"), "android");
    await destroyAllSessions(custId);
    expect(await db.deviceToken.count()).toBe(0);
    const s3 = await login(custId);
    await registerDevice(custId, s3.id, TOKEN("c"), "android");
    await unregisterDevice(custId, TOKEN("c"));
    await pushToUser(custId, { title: "t", body: "2" });
    expect(DevPushProvider.sent).toHaveLength(1);
  });

  it("skips expired sessions and moves a token to whoever signs in on the device", async () => {
    const s = await login(custId);
    await registerDevice(custId, s.id, TOKEN("shared"), "android");
    await registerDevice(ownerId, (await login(ownerId)).id, TOKEN("shared"), "android");
    expect(await db.deviceToken.findUniqueOrThrow({ where: { token: TOKEN("shared") } })).toMatchObject({ userId: ownerId });
    await pushToUser(custId, { title: "t", body: "x" });
    expect(DevPushProvider.sent).toHaveLength(0);
    const s2 = await login(custId);
    await registerDevice(custId, s2.id, TOKEN("old"), "android");
    await db.session.update({ where: { id: s2.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await pushToUser(custId, { title: "t", body: "y" });
    expect(DevPushProvider.sent).toHaveLength(0);
  });

  it("removes tokens the provider reports as dead, and a push failure never breaks the booking", async () => {
    await registerDevice(custId, (await login(custId)).id, TOKEN("dead"), "android");
    setPushProvider({ name: "x", send: async (tokens) => ({ invalidTokens: tokens }) } satisfies PushProvider);
    await pushToUser(custId, { title: "t", body: "z" });
    expect(await db.deviceToken.count()).toBe(0);
    await registerDevice(custId, (await login(custId)).id, TOKEN("e"), "android");
    setPushProvider({ name: "x", send: async () => { throw new Error("fcm down"); } });
    const orig = console.error; console.error = () => {};
    try {
      const a = await book();
      expect(a.status).toBe("CONFIRMED");
    } finally { console.error = orig; }
  });

  it("pushes the business approval to the owner", async () => {
    await registerDevice(ownerId, (await login(ownerId)).id, TOKEN("own"), "android");
    const admin = await db.user.create({ data: { name: "a", email: "a@x.co", role: "ADMIN" } });
    await reviewVerification({ id: admin.id, name: "a", email: "a@x.co", phone: null, role: "ADMIN", status: "ACTIVE", locale: "ar" }, biz, "APPROVED");
    expect(DevPushProvider.sent.at(-1)!.msg.data).toEqual({ route: "/dashboard" });
  });

  it("caps devices per user", async () => {
    const s = await login(custId);
    for (let i = 0; i < 12; i++) await registerDevice(custId, s.id, TOKEN(`n${i}`), "android");
    expect(await db.deviceToken.count({ where: { userId: custId } })).toBe(10);
  });
});
