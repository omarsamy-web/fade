# Deployment runbook

> Status: the Dockerfile and compose file were written but **could not be built in the authoring environment** (no Docker daemon). The standalone Next.js server they package was run and checked directly (`/api/health` and pages respond). Do a first `docker compose build` on a staging host before relying on this.

## Requirements
- PostgreSQL 16 (extension `btree_gist`; the migrations create it, so the DB role needs permission, or run `CREATE EXTENSION btree_gist;` as a superuser first).
- Node 22 (or the Docker image), a TLS-terminating reverse proxy, persistent storage for uploads or an S3-compatible bucket.

## Option A: single host with Docker Compose
1. `cp .env.example .env` and set at least `AUTH_SECRET` (`openssl rand -base64 48`), `POSTGRES_PASSWORD`, `APP_URL` (public https origin), `SMS_PROVIDER`, `PAYMENT_PROVIDER`, `WHATSAPP_PROVIDER` as needed. Remove the dev values (`SMS_PROVIDER=dev`, `PAYMENT_PROVIDER=mock`): the app refuses the dev SMS and mock payment providers in production.
2. `docker compose up -d --build`. The one-off `migrate` service applies migrations and seeds reference data only (governorates, cities, areas, categories, default commission); it never creates demo users in production.
3. Put a reverse proxy in front of `127.0.0.1:3000`. Caddy example:
   ```
   fade.example.com {
     reverse_proxy 127.0.0.1:3000
   }
   ```
   The proxy must set `X-Forwarded-For` (Caddy and nginx `proxy_set_header X-Forwarded-For $remote_addr` do); rate limiting keys on it.
4. Create the first admin (no public sign-up path for admins):
   ```
   docker compose exec db psql -U fade -c "UPDATE \"User\" SET role='ADMIN' WHERE email='you@example.com';"
   ```
   after registering that account normally.
5. Schedule the payment-expiry job every minute (host cron or any scheduler) if you enable online payment:
   `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://fade.example.com/api/payments/expire`

## Option B: managed platform / no Docker
`npm ci && npx prisma generate && npm run build`, then `npx prisma migrate deploy` and `SEED_DEMO=0 npx tsx prisma/seed.ts` once per release, and run `node .next/standalone/server.js` (copy `.next/static` and `public` next to it) with the environment variables from `docs/ENVIRONMENT.md`. Health check: `GET /api/health`.

## Provider setup
- **Paymob / Fawry**: set the credentials from `docs/ENVIRONMENT.md` and register the webhook URLs `{APP_URL}/api/payments/webhook/paymob` and `.../fawry`. Test in each provider's sandbox before enabling `acceptsOnlinePayment` for any business; these adapters are not yet verified against live or sandbox services.
- **WhatsApp**: create and get approval for the templates listed in `docs/ENVIRONMENT.md`; failures fall back to SMS.
- **Storage**: with several app instances use `STORAGE_PROVIDER=s3`; local disk only suits one server (the compose volume `uploads`).

## Operations
- **Release**: build the new image, run `docker compose run --rm migrate`, then `docker compose up -d app`. Migrations are forward-only; take a backup first.
- **Backups**: `docker compose exec db pg_dump -U fade fade | gzip > fade-$(date +%F).sql.gz` daily, plus the `uploads` volume (or bucket versioning). Test a restore.
- **Rollback**: redeploy the previous image. Because migrations are forward-only, only roll back across releases that added no incompatible migration; otherwise restore the pre-release backup.
- **Monitoring**: poll `/api/health`; watch container logs for `payment webhook failed`, `refund.manual_required` audit entries (admin → audit log) and `notification task failed`.
- **Scaling**: the app is stateless except the in-memory rate limiter and local uploads; see `docs/SECURITY.md` before running more than one instance.

## Pre-launch checklist
- [ ] `AUTH_SECRET` set and stored in a secret manager; HTTPS working; `APP_URL` matches the public origin.
- [ ] No demo data (`SEED_DEMO` unset), no demo passwords in the database.
- [ ] A real SMS gateway configured and an OTP tested end to end.
- [ ] Payment webhooks tested in the provider sandbox, including a failed payment and a refund (manual for Paymob/Fawry).
- [ ] WhatsApp templates approved, or SMS-only accepted.
- [ ] Backup and restore tested; admin account created; commission % set in the admin dashboard.
