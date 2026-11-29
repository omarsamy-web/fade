# Environment variables

| Name | Required | Description |
|---|---|---|
| DATABASE_URL | yes | PostgreSQL URL. Needs the `btree_gist` extension (created by migrations; the DB role must be allowed to create it, or create it beforehand). |
| AUTH_SECRET | prod: yes | ≥32 random chars; keys OTP hashing. Rotating it invalidates outstanding OTPs. |
| APP_URL | recommended | Public origin; mutating API requests with a different `Origin` header are rejected. |
| SMS_PROVIDER | no | `dev` (logs OTP to server console). No real SMS gateway is implemented yet. |
| SEED_DEMO / SEED_PASSWORD | no | Seed controls: `SEED_DEMO=1` forces demo data; `SEED_PASSWORD` sets demo password. Never seed demo data in production. |

Secrets are read server-side only (`src/server/env.ts`) and never exposed to client bundles.
