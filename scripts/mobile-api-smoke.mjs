// End-to-end smoke test of the mobile API against a running dev server + seeded DB.
const BASE = process.argv[2] ?? "http://localhost:3000";
let failures = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) failures++; };
async function call(method, path, { token, body, mobile = true } = {}) {
  const headers = { "content-type": "application/json", ...(mobile ? { "x-client": "mobile" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
}
const login = async (email) => (await call("POST", "/api/auth/login", { body: { email, password: "Password123!" } }));

// --- auth
const web = await call("POST", "/api/auth/login", { body: { email: "customer@fade.test", password: "Password123!" }, mobile: false });
ok(web.status === 200 && !web.data.token, "web login does NOT expose token in body");
const c = await login("customer@fade.test");
ok(c.status === 200 && typeof c.data.token === "string" && c.data.token.length > 20, "mobile login returns token");
const T = c.data.token;
const me = await call("GET", "/api/auth/me", { token: T });
ok(me.data?.user?.email === "customer@fade.test", "Bearer /api/auth/me resolves user");
ok((await call("GET", "/api/auth/me", { token: "x".repeat(43) })).data?.user === null, "bogus bearer → null user");
ok((await login("nobody@fade.test")).data?.error === "INVALID_CREDENTIALS", "bad login → INVALID_CREDENTIALS");

// --- public catalog
const home = await call("GET", "/api/catalog/home");
ok(home.status === 200 && Array.isArray(home.data.featured) && Array.isArray(home.data.categories), `home: ${home.data.featured?.length} featured, ${home.data.categories?.length} categories`);
const meta = await call("GET", "/api/catalog/meta");
ok(meta.status === 200 && meta.data.areas.length > 0 && meta.data.areas[0].city, `meta: ${meta.data.areas?.length} areas`);
const search = await call("GET", "/api/businesses?sort=rating&page=1");
ok(search.status === 200 && search.data.total > 0 && search.data.pageSize === 12, `search: total ${search.data.total}`);
const bad = await call("GET", "/api/businesses?minRating=abc&sort=zzz");
ok(bad.status === 200, "search tolerates invalid params");
const slug = search.data.items[0].slug;
const biz = await call("GET", `/api/businesses/${slug}`, { token: T });
ok(biz.status === 200 && Array.isArray(biz.data.barbers) && Array.isArray(biz.data.barbers[0]?.serviceIds) && typeof biz.data.isFavorite === "boolean", `business detail ${slug}: ${biz.data.services?.length} services, ${biz.data.barbers?.length} barbers`);
ok((await call("GET", "/api/businesses/does-not-exist")).status === 404, "unknown slug → 404");

// --- favorites
ok((await call("POST", "/api/favorites", { token: T, body: { businessId: biz.data.id } })).status === 200, "add favorite");
ok((await call("GET", `/api/businesses/${slug}`, { token: T })).data.isFavorite === true, "isFavorite reflects state");

// --- booking: find a slot in the next days
const svc = biz.data.services[0];
let slot = null, date = null;
for (let d = 0; d < 10 && !slot; d++) {
  date = new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
  const av = await call("GET", `/api/businesses/${slug}/availability?date=${date}&serviceIds=${svc.id}&barberId=any`);
  if (av.data?.slots?.length) slot = av.data.slots[Math.min(2, av.data.slots.length - 1)];
}
ok(!!slot, `availability found slot ${slot?.startAt}`);
const book = await call("POST", "/api/bookings", { token: T, body: { businessId: biz.data.id, serviceIds: [svc.id], barberId: "any", startAt: slot.startAt, customerName: "Smoke Test", customerPhone: "01012345678", paymentMethod: "CASH" } });
ok(book.status === 200 && ["CONFIRMED", "PENDING"].includes(book.data.status), `booking created: ${book.data.status ?? JSON.stringify(book.data)}`);
const dup = await call("POST", "/api/bookings", { token: T, body: { businessId: biz.data.id, serviceIds: [svc.id], barberId: slot.barberIds[0], startAt: slot.startAt, customerName: "Smoke Test", customerPhone: "01012345678" } });
ok(dup.status === 409 || dup.status === 200, `same-slot second booking → ${dup.status} ${dup.data?.message ?? ""}`);
ok((await call("POST", "/api/bookings", { body: { businessId: biz.data.id, serviceIds: [svc.id], barberId: "any", startAt: slot.startAt, customerName: "X Y", customerPhone: "01012345678" } })).status === 401, "booking without token → 401");

// --- account
const acc = await call("GET", "/api/account", { token: T });
ok(acc.status === 200 && acc.data.upcoming.some((a) => a.id === book.data.id) && acc.data.favorites.length > 0, `account: ${acc.data.upcoming?.length} upcoming, ${acc.data.favorites?.length} favorites, ${acc.data.notifications?.length} notifications`);
ok((await call("POST", "/api/account/notifications", { token: T })).status === 200, "mark notifications read");
const acc2 = await call("GET", "/api/account", { token: T });
ok(acc2.data.notifications.every((n) => n.readAt), "all notifications now read");
ok((await call("PATCH", "/api/account/profile", { token: T, body: { name: "Customer Demo", locale: "en" } })).status === 200, "update profile/locale");
const cancel = await call("POST", `/api/bookings/${book.data.id}/cancel`, { token: T, body: {} });
ok(cancel.status === 200 || cancel.data?.message === "WITHIN_CANCEL_WINDOW", `cancel booking → ${cancel.status} ${cancel.data?.message ?? ""}`);
ok((await call("DELETE", "/api/favorites", { token: T, body: { businessId: biz.data.id } })).status === 200, "remove favorite");
ok((await call("GET", "/api/dashboard/overview", { token: T })).status === 403, "customer → dashboard 403");
ok((await call("GET", "/api/admin/stats", { token: T })).status === 403, "customer → admin 403");

// --- owner dashboard
const o = (await login("owner1@fade.test")).data.token;
const ov = await call("GET", "/api/dashboard/overview", { token: o });
ok(ov.status === 200 && ov.data.business?.id && typeof ov.data.overview?.totalBookings === "number", `owner overview: ${ov.data.business?.nameEn}, ${ov.data.overview?.totalBookings} bookings`);
const today = new Date().toISOString().slice(0, 10);
const appts = await call("GET", `/api/dashboard/appointments?from=${today}&to=2099-01-01`, { token: o });
ok(appts.status === 200 && Array.isArray(appts.data.items), `owner appointments (range capped to ${appts.data.from}→${appts.data.to}): ${appts.data.items?.length}`);
const svcs = await call("GET", "/api/dashboard/services", { token: o });
ok(svcs.status === 200 && svcs.data.services.length > 0 && svcs.data.categories.length > 0, `owner services: ${svcs.data.services?.length}`);
const team = await call("GET", "/api/dashboard/barbers", { token: o });
ok(team.status === 200 && Array.isArray(team.data.barbers[0]?.serviceIds) && Array.isArray(team.data.barbers[0]?.workingHours), `owner team: ${team.data.barbers?.length}`);
const bz = await call("GET", "/api/dashboard/business", { token: o });
ok(bz.status === 200 && bz.data.business && Array.isArray(bz.data.hours), "owner business settings");
const an = await call("GET", "/api/dashboard/analytics?days=30", { token: o });
ok(an.status === 200 && Array.isArray(an.data.daily) && an.data.days === 30, "owner analytics");

// --- admin
const a = (await login("admin@fade.test")).data.token;
const st = await call("GET", "/api/admin/stats", { token: a });
ok(st.status === 200 && typeof st.data.customers === "number" && typeof st.data.commissionPercent === "number", `admin stats: ${st.data.customers} customers, commission ${st.data.commissionPercent}%`);
for (const p of ["/api/admin/users?page=1", "/api/admin/businesses?verification=APPROVED", "/api/admin/reviews?reported=1", "/api/admin/complaints", "/api/admin/coupons", "/api/admin/transactions", "/api/admin/audit"]) {
  const r = await call("GET", p, { token: a });
  ok(r.status === 200 && Array.isArray(r.data.items), `admin GET ${p}: ${r.data.items?.length} items`);
}
const adminDash = await call("GET", `/api/dashboard/overview?businessId=${ov.data.business.id}`, { token: a });
ok(adminDash.status === 200 && adminDash.data.business.id === ov.data.business.id, "admin opens a shop dashboard via ?businessId");

// --- push device registration (bound to the session)
const devTok = "smoke-fcm-token-" + "x".repeat(40);
ok((await call("POST", "/api/account/devices", { token: T, body: { token: devTok, platform: "android" } })).status === 200, "register push device");
ok((await call("POST", "/api/account/devices", { token: T, body: { token: "short", platform: "android" } })).status === 400, "invalid device token → 400");
ok((await call("POST", "/api/account/devices", { body: { token: devTok, platform: "android" } })).status === 401, "device registration without session → 401");
ok((await call("DELETE", "/api/account/devices", { token: T, body: { token: devTok } })).status === 200, "unregister push device");
ok((await call("POST", "/api/account/devices", { token: T, body: { token: devTok, platform: "ios" } })).status === 200, "re-register push device before logout");

// --- logout kills the bearer session
ok((await call("POST", "/api/auth/logout", { token: T })).status === 200, "logout");
ok((await call("GET", "/api/auth/me", { token: T })).data.user === null, "token invalid after logout");
ok((await call("GET", "/api/account", { token: T })).status === 401, "account after logout → 401");

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
