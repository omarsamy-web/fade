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

Search: `GET /{locale}/explore?q=&city=&area=&category=&minPrice=&maxPrice=&minRating=&sort=popularity|rating|price_asc|price_desc|distance&lat=&lng=&page=`. Filtering by "has available appointments" and showing the next available slot arrive with the availability engine (phase 5).

Not yet implemented: Google login, real SMS/email delivery (dev adapters log to the server console).
