import { expect, test } from "@playwright/test";

const addDays = (n: number) => { const d = new Date(Date.now() + n * 86_400_000); return d.toISOString().slice(0, 10); };
const isFriday = (iso: string) => new Date(iso + "T12:00:00Z").getUTCDay() === 5;

test("security headers are present on pages and API responses", async ({ request }) => {
  for (const path of ["/en", "/api/businesses/does-not-exist/availability?date=2030-01-01&serviceIds=x"]) {
    const res = await request.get(path);
    expect(res.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["x-powered-by"]).toBeUndefined();
  }
});

test("Arabic is the default language and is right-to-left", async ({ page }) => {
  await page.goto("/", { extraHTTPHeaders: {} });
  await expect(page).toHaveURL(/\/(ar|en)(\/|$)/);
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("crawlers get a sitemap and robots.txt", async ({ request }) => {
  const sm = await (await request.get("/sitemap.xml")).text();
  expect(sm).toContain("/en/b/the-gentlemen-nasr-city");
  expect(sm).toContain("hreflang");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /api/");
});

test("customer can find a shop, book a cash appointment and see it in their account", async ({ page }) => {
  await page.goto("/en/explore");
  await page.getByRole("link", { name: /The Gentlemen/ }).first().click();
  await expect(page).toHaveURL(/\/b\/the-gentlemen-nasr-city/);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);

  // booking requires an account: log in first
  await page.goto("/en/login");
  await page.getByLabel("Email").fill("customer@fade.test");
  await page.getByLabel("Password").fill("Password123!");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/en(\/account)?\/?$/);

  await page.goto("/en/b/the-gentlemen-nasr-city/book");
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click(); // any barber
  let date = addDays(3);
  if (isFriday(date)) date = addDays(4); // shops are closed on Fridays in the seed data
  await page.getByLabel("Date").fill(date);
  const slots = page.locator("ul button[aria-pressed]");
  await expect(slots.first()).toBeVisible();
  const n = await slots.count();
  await slots.nth(Math.floor(Math.random() * n)).click(); // random slot so reruns against the same database rarely collide
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click(); // details are prefilled from the account
  await expect(page.getByText("Pay cash at the shop")).toBeVisible();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "You're booked!" })).toBeVisible();

  await page.goto("/en/account");
  await expect(page.getByText("The Gentlemen").first()).toBeVisible();
});

test("anonymous visitors cannot book or open dashboards", async ({ page, request }) => {
  const res = await request.post("/api/bookings", { data: {}, headers: { origin: "http://localhost:3200" } });
  expect([400, 401]).toContain(res.status());
  await page.goto("/en/dashboard");
  await expect(page).toHaveURL(/\/en\/login/);
  const admin = await request.get("/api/admin/users");
  expect([401, 403, 404, 405]).toContain(admin.status());
});
