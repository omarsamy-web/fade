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

Double-booking protection: barber rows are locked (`SELECT … FOR UPDATE`) inside a transaction, availability is re-checked there, and a PostgreSQL exclusion constraint rejects overlapping active appointments as a last resort. Payment at this stage is cash at the shop only; online payment providers arrive in phase 8.

## Business dashboard (phase 6)
Pages under `/{locale}/dashboard` (OWNER or ADMIN): overview, appointments (day/week/month, filters, confirm/reject/cancel/complete/no-show, walk-ins), services, team (services per barber, weekly hours + one break per weekday in the UI, days off), settings (info, policies, weekly hours, holidays, logo/cover/gallery uploads), analytics.
API under `/api/dashboard/*` (all scoped to the caller's own business; admins pass `?businessId=`). Completing an appointment settles the cash payment and records platform commission (`commission_percent` setting).
Limits: the weekly-hours UI edits one range per weekday (the API accepts several). Notification channel settings arrive in phase 8.

## Admin dashboard and community (phase 7)
`/{locale}/admin` (ADMIN only; other roles are redirected, APIs return 403): platform stats, users (search, suspend/activate; suspending ends their sessions), business verification queue (approve/reject/suspend), categories and governorate/city/area management, review moderation and reported reviews, complaints, coupons, commission %, transaction monitoring, audit log. All admin actions are written to the audit log.
Owners register a business at `/{locale}/dashboard` (`POST /api/businesses`); it stays hidden until an admin approves it. Customers can review completed bookings (`POST /api/reviews`) and file complaints (`POST /api/complaints`); a business owner can report a review (`POST /api/reviews/{id}/report`).
Limits: verification has no document upload yet (status and notes only); coupons are entered by customers at booking but the booking UI shows no discount preview.

Not yet implemented: Google login, real SMS/email delivery (dev adapters log to the server console).
