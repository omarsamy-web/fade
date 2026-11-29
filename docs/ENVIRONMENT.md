# Environment variables

| Name | Required | Description |
|---|---|---|
| DATABASE_URL | yes | PostgreSQL URL. Needs the `btree_gist` extension (created by migrations; the DB role must be allowed to create it, or create it beforehand). |
| AUTH_SECRET | prod: yes | ≥32 random chars; keys OTP hashing. Rotating it invalidates outstanding OTPs. |
| APP_URL | recommended | Public origin; mutating API requests with a different `Origin` header are rejected. |
| SMS_PROVIDER | no | `dev` (logs OTP to server console). No real SMS gateway is implemented yet. |
| SEED_DEMO / SEED_PASSWORD | no | Seed controls: `SEED_DEMO=1` forces demo data; `SEED_PASSWORD` sets demo password. Never seed demo data in production. |

| STORAGE_PROVIDER | no | `local` (default, files under `UPLOAD_DIR`, served by `/uploads/*`; single server only) or `s3`. |
| UPLOAD_DIR | no | Directory for local uploads (default `./.uploads`). Must be persistent storage. |
| S3_BUCKET, S3_PUBLIC_URL, S3_ENDPOINT, S3_REGION | with `s3` | S3-compatible storage (AWS S3, R2, MinIO). AWS credentials come from the standard `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`. The S3 adapter is unit-tested with a fake client only; it has not been run against a live bucket. |

Secrets are read server-side only (`src/server/env.ts`) and never exposed to client bundles.
