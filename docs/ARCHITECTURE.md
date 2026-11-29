# fade — Architecture, ERD, Folder Structure, Roadmap

Status: the repository was empty at the start of this work (no commits), so this is a greenfield build. Nothing was preserved or removed.

## 1. System architecture

**Style:** a modular monolith. One Next.js (App Router, TypeScript) deployable serves the UI (server components), route handlers (`/api/*`), and server actions. Business logic lives in a framework-independent `src/server` layer so it can later be extracted to NestJS without rewriting rules.

```
Browser (RTL/LTR, mobile-first)
   │  RSC pages + client components (shadcn-style UI, Tailwind)
   ▼
Next.js app (src/app)
   ├─ middleware: locale, security headers, auth gate by route prefix
   ├─ route handlers /api/*  ── zod validation ── rate limit ── RBAC guard
   │        ▼
   │   src/server/services   (booking, availability, auth, business, admin, reviews…)
   │        ▼
   │   src/server/repositories (Prisma)  ── PostgreSQL (transactions, constraints)
   └─ src/server/providers (ports + adapters)
          sms/ otp       → dev console adapter, Twilio-style HTTP adapter (interface)
          whatsapp       → dev console adapter, WhatsApp Cloud API adapter (interface)
          payments       → cash, mock, Paymob adapter, Fawry adapter (interface)
          storage        → local-disk dev adapter, S3-compatible adapter
          maps           → Google Maps embed/links; geocoding behind interface
```

### Layers and rules
- **UI** never imports Prisma or provider code. It calls server actions / API.
- **Services** own business rules (availability, cancellation policy, state machine) and are unit-testable with a Prisma test DB.
- **Providers** are ports. Real adapters are only marked "implemented" when exercised by tests (with HTTP mocked). Without credentials the dev/mock adapter is used and the app says so in its env docs.
- **Auth:** server-side sessions. Opaque random token → SHA-256 hash stored in `Session`; HTTP-only, `SameSite=Lax`, `Secure` in prod cookie. Argon2id/scrypt password hashing. Phone OTP (hashed code, expiry, attempt limit). CSRF: SameSite cookies + Origin check on mutating requests.
- **RBAC:** roles `CUSTOMER | BARBER | OWNER | ADMIN`. A central `requireRole` / `assertBusinessAccess` guard; every dashboard query is scoped by business membership.
- **Double-booking protection:** booking creation runs in a `SERIALIZABLE`/row-locked transaction: lock the barber row (`SELECT … FOR UPDATE`), re-check overlap and availability, insert. A PostgreSQL exclusion constraint (`btree_gist`, `tstzrange` per barber for active statuses) is the final database-level guarantee.
- **Time:** all instants stored UTC; business rules evaluated in `Africa/Cairo`.
- **i18n:** Arabic default (`ar`, RTL) and English (`en`, LTR) via locale path prefix; message catalogs; EGP via `Intl.NumberFormat`.
- **Security:** zod everywhere, rate limiting (in-memory with Redis-swappable interface), CSP and security headers, upload validation (magic-byte MIME check, size cap), audit log for privileged actions, no secrets client-side (`env` validated at boot).

## 2. Database ERD (PostgreSQL / Prisma)

```mermaid
erDiagram
  User ||--o| CustomerProfile : has
  User ||--o{ Session : has
  User ||--o{ OtpCode : requests
  User ||--o{ Business : owns
  User ||--o| Barber : "is"
  User ||--o{ Favorite : saves
  User ||--o{ Review : writes
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : acts
  Governorate ||--o{ City : contains
  City ||--o{ Area : contains
  Business ||--|| BusinessLocation : at
  Area ||--o{ BusinessLocation : in
  Business ||--o| BusinessVerification : verified_by
  Business ||--o{ Barber : employs
  Business ||--o{ Service : offers
  ServiceCategory ||--o{ Service : groups
  Barber ||--o{ BarberService : performs
  Service ||--o{ BarberService : assigned
  Business ||--o{ WorkingHours : "business hours"
  Barber ||--o{ WorkingHours : "barber hours"
  Barber ||--o{ Break : takes
  Barber ||--o{ DayOff : takes
  Business ||--o{ Holiday : closes
  Business ||--o{ Appointment : receives
  Barber ||--o{ Appointment : serves
  User ||--o{ Appointment : books
  Appointment ||--|{ AppointmentItem : contains
  Service ||--o{ AppointmentItem : priced_as
  Appointment ||--o{ Payment : paid_by
  Payment ||--o{ Transaction : records
  Appointment ||--o| Review : reviewed_by
  Business ||--o{ Review : rated
  Business ||--o{ Favorite : favorited
  Coupon ||--o{ Appointment : discounts
  Business ||--o{ BusinessImage : gallery
```

Core tables (see `prisma/schema.prisma`): User, CustomerProfile, Session, OtpCode, PasswordReset, Governorate, City, Area, Business, BusinessLocation, BusinessImage, BusinessVerification, Barber, ServiceCategory, Service, BarberService, WorkingHours, Break, DayOff, Holiday, Appointment, AppointmentItem, Payment, Transaction, Review, ReviewReport, Complaint, Favorite, Notification, Coupon, PlatformSetting (commission), AuditLog.

Key constraints/indexes: unique phone/email on User; `(barberId, startAt)` and `(businessId, startAt)` indexes on Appointment; exclusion constraint preventing overlapping active appointments per barber; `(userId, businessId)` unique on Favorite; one Review per Appointment; `(areaId)`, `(rating)` indexes on Business for search; money as integer piastres/`Decimal(10,2)`.

## 3. Folder structure

```
fade/
├─ docs/                    architecture, API, env, deployment, security
├─ prisma/                  schema.prisma, migrations/, seed.ts
├─ public/                  static assets
├─ src/
│  ├─ app/
│  │  ├─ [locale]/          (marketing), explore, b/[slug], book, account, auth
│  │  ├─ [locale]/dashboard/   business dashboard
│  │  ├─ [locale]/admin/       admin dashboard
│  │  ├─ api/                  route handlers
│  │  ├─ sitemap.ts, robots.ts
│  ├─ components/ui/       design-system primitives
│  ├─ components/…         feature components
│  ├─ i18n/                config, messages/{ar,en}.json
│  ├─ lib/                 utils, formatters, phone, env
│  ├─ server/
│  │  ├─ auth/ db/ services/ repositories/ providers/ security/
│  └─ middleware.ts
├─ tests/                  unit, integration, e2e (Playwright)
├─ .github/workflows/ci.yml
└─ Dockerfile, docker-compose.yml
```

## 4. Roadmap (one PR per phase)

| # | Phase | Exit criteria |
|---|-------|---------------|
| 0 | Architecture docs | this document merged |
| 1 | Setup + design system | Next.js/TS/Tailwind, RTL/LTR, tokens, UI kit; build + lint pass |
| 2 | DB + auth | Prisma schema + migration + seed; phone OTP, email/password, sessions, RBAC; auth tests |
| 3 | Customer site | home, profile pages, account area backed by DB |
| 4 | Search | explore with filters/sort/pagination, nearby |
| 5 | Booking engine | availability + transactional booking + cancel/reschedule + conflict tests |
| 6 | Business dashboard | overview, calendar, services, team, settings, analytics |
| 7 | Admin dashboard | users, verification, categories/locations, reviews, coupons, commission, audit |
| 8 | Notifications + payments | provider ports, dev adapters, WhatsApp/SMS/Paymob/Fawry adapters (tested with mocked HTTP) |
| 9 | Security/testing/perf | hardening, full test matrix, Playwright booking journey, SEO |
| 10 | Deployment | Dockerfile, compose, CI, runbook |

## 5. Integration honesty policy
Google Maps, WhatsApp, SMS, Paymob and Fawry require external credentials/approvals that are not available here. Each is built behind an interface with a dev/mock adapter. A real adapter is described as "implemented, unverified against live provider" unless run against the provider's sandbox.
