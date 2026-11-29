import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { addFavorite, getAccountData, removeFavorite, updateProfile } from "@/server/services/account";
import { getBusinessBySlug } from "@/server/services/catalog";

let userId = "", bizId = "";
beforeEach(async () => {
  await db.$executeRawUnsafe(`TRUNCATE "User","Business" RESTART IDENTITY CASCADE`);
  userId = (await db.user.create({ data: { name: "C", email: "c@x.co" } })).id;
  const owner = await db.user.create({ data: { name: "O", email: "o@x.co", role: "OWNER" } });
  const mk = (slug: string, extra = {}) => db.business.create({ data: { ownerId: owner.id, slug, nameAr: "ص", nameEn: slug, phone: "+201012345678", verification: "APPROVED", ...extra } });
  bizId = (await mk("ok")).id;
  await mk("pending", { verification: "PENDING" });
  await mk("inactive", { isActive: false });
});

describe("catalog visibility", () => {
  it("exposes only approved, active businesses", async () => {
    expect(await getBusinessBySlug("ok")).not.toBeNull();
    expect(await getBusinessBySlug("pending")).toBeNull();
    expect(await getBusinessBySlug("inactive")).toBeNull();
  });
});

describe("favorites and profile", () => {
  it("adds/removes favorites idempotently and refuses hidden businesses", async () => {
    await addFavorite(userId, bizId);
    await addFavorite(userId, bizId);
    expect((await getAccountData(userId)).favorites).toHaveLength(1);
    const hidden = await db.business.findFirstOrThrow({ where: { slug: "pending" } });
    await expect(addFavorite(userId, hidden.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await removeFavorite(userId, bizId);
    expect((await getAccountData(userId)).favorites).toHaveLength(0);
  });
  it("saves normalized phone and rejects invalid", async () => {
    await updateProfile(userId, { name: " Mona ", savedPhone: "01012345678" });
    const d = await getAccountData(userId);
    expect(d.profile?.savedPhone).toBe("+201012345678");
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).name).toBe("Mona");
    await expect(updateProfile(userId, { name: "Mona", savedPhone: "999" })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});
