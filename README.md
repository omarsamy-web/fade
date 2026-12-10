# fade

Barber booking platform for Egypt (Arabic-first, RTL/LTR, EGP). Plan and design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Environment variables: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).

## Local setup
```bash
npm ci
cp .env.example .env          # edit DATABASE_URL / AUTH_SECRET
createdb fade && psql fade -c "create extension if not exists btree_gist"
npx prisma migrate deploy
npx prisma db seed            # reference data + demo data (non-production)
npm run dev
```
Demo logins (dev seed only, password `Password123!`): `admin@fade.test`, `customer@fade.test`, `owner1@fade.test`.

## Scripts
`npm run lint` · `npm run typecheck` · `npm test` (needs a Postgres test DB via `DATABASE_URL`) · `npm run build`

## Auth API (phase 2)
| Method | Path | Body |
|---|---|---|
| POST | /api/auth/register | name, email, password, phone?, role? (CUSTOMER/OWNER) |
| POST | /api/auth/login | email, password |
| POST | /api/auth/otp/request | phone (+20 mobile) |
| POST | /api/auth/otp/verify | phone, code, name? (required for new accounts) |
| POST | /api/auth/password/forgot | email (always 200) |
| POST | /api/auth/password/reset | token, password |
| POST | /api/auth/logout | — |
| GET | /api/auth/me | — |

Search: `GET /{locale}/explore?q=&city=&area=&category=&minPrice=&maxPrice=&minRating=&sort=popularity|rating|price_asc|price_desc|distance&lat=&lng=&page=`. `available=today|week` filters by real availability and cards show the next open slot.

## Booking API (phase 5)
| Method | Path | Notes |
|---|---|---|
| GET | /api/businesses/{slug}/availability?date=YYYY-MM-DD&serviceIds=a,b&barberId=any\|id | public; times are UTC ISO, rules evaluated in Africa/Cairo |
| POST | /api/bookings | login required; body: businessId, serviceIds[], barberId (or "any"), startAt, customerName, customerPhone, notes?, couponCode? |
| POST | /api/bookings/{id}/cancel | customer (within policy window), owner/admin any time |
| POST | /api/bookings/{id}/reschedule | body: startAt; keeps the same barber |

Double-booking protection: barber rows are locked (`SELECT … FOR UPDATE`) inside a transaction, availability is re-checked there, and a PostgreSQL exclusion constraint rejects overlapping active appointments as a last resort. Cash at the shop is the default; online payment is described under phase 8.

## Business dashboard (phase 6)
Pages under `/{locale}/dashboard` (OWNER or ADMIN): overview, appointments (day/week/month, filters, confirm/reject/cancel/complete/no-show, walk-ins), services, team (services per barber, weekly hours + one break per weekday in the UI, days off), settings (info, policies, weekly hours, holidays, logo/cover/gallery uploads), analytics.
API under `/api/dashboard/*` (all scoped to the caller's own business; admins pass `?businessId=`). Completing an appointment settles the cash payment and records platform commission (`commission_percent` setting).
Limits: the weekly-hours UI edits one range per weekday (the API accepts several). Notification channel settings arrive in phase 8.

## Admin dashboard and community (phase 7)
`/{locale}/admin` (ADMIN only; other roles are redirected, APIs return 403): platform stats, users (search, suspend/activate; suspending ends their sessions), business verification queue (approve/reject/suspend), categories and governorate/city/area management, review moderation and reported reviews, complaints, coupons, commission %, transaction monitoring, audit log. All admin actions are written to the audit log.
Owners register a business at `/{locale}/dashboard` (`POST /api/businesses`); it stays hidden until an admin approves it. Customers can review completed bookings (`POST /api/reviews`) and file complaints (`POST /api/complaints`); a business owner can report a review (`POST /api/reviews/{id}/report`).
Limits: verification has no document upload yet (status and notes only); coupons are entered by customers at booking but the booking UI shows no discount preview.

## Notifications and payments (phase 8)
**Notifications**: every booking event (created, pending, confirmed, rejected, cancelled, rescheduled, completed) creates an in-app notice and sends WhatsApp to the customer, with SMS fallback if WhatsApp fails; the owner is notified of online bookings. Copy is Arabic or English by the customer's locale. Delivery is best effort: a failed message never fails or rolls back a booking, and each delivery is stored as a `Notification` row (`[failed]` prefix when it failed).
**Online payment** (opt-in per business: dashboard → settings → *Accept online payment*, and only when `PAYMENT_PROVIDER` is configured): the customer chooses cash or online at the last booking step. Online bookings hold the slot as `PENDING` for 15 minutes and redirect to the provider's checkout. A signed webhook (`/api/payments/webhook/{provider}`) confirms the booking, records `CHARGE` and platform `COMMISSION`, and notifies everyone; failure or expiry cancels the booking and frees the slot. Webhooks are idempotent, verify the signature and check the amount. A payment arriving after expiry is refunded. Cancelling a paid booking refunds through providers with a refund API (mock); for Paymob and Fawry the audit log gets a `refund.manual_required` entry and the refund is done in the provider dashboard.

**Honest status of integrations**: the provider ports, the mock provider and the whole booking/payment workflow are tested against a real database. The WhatsApp Cloud, HTTP SMS, Paymob and Fawry adapters are written from the providers' public documentation and tested with mocked HTTP and self-generated signatures only. None has been run against a live or sandbox account, so verify them with real credentials before launch (field names and signature field order in particular).

## Testing, security and deployment (phases 9–10)
`npm test` (unit + integration against PostgreSQL, 102 tests), `npm run e2e` (Playwright against a production build and a seeded database). See `docs/SECURITY.md`, `docs/DEPLOYMENT.md` (Docker Compose, proxy, backups, runbook) and `docs/ENVIRONMENT.md`.

## Mobile app API
The Flutter app (`../fade_app`) uses the same `/api/*` with `Authorization: Bearer` sessions (`x-client: mobile` makes login/register/OTP return the token), read endpoints (`/api/catalog/*`, `GET /api/businesses`, `/api/businesses/{slug}`, `/api/account`, `/api/dashboard/*`, `/api/admin/*`) and push registration: `POST /api/account/devices {token, platform}` / `DELETE /api/account/devices {token}`. Device tokens are bound to the session that registered them, so logout, suspension and password reset stop pushes. Every in-app notification is also pushed (`PUSH_PROVIDER`, see `docs/ENVIRONMENT.md`). Smoke test: `node scripts/mobile-api-smoke.mjs http://localhost:3000` against a seeded dev server.

Also for mobile: `POST /api/account/delete` (store-required account deletion: personal data wiped, bookings cancelled, financial records kept anonymised), `GET /api/app-config` (force update), `POST /api/notifications/reminders` (cron), and `GET /api/payments/return` (hands phones back to the app via `fade://app/bookings` after online payment).

Not yet implemented: Google login, email delivery.
