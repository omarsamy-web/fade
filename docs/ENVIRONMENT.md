# Environment variables

| Name | Required | Description |
|---|---|---|
| DATABASE_URL | yes | PostgreSQL URL. Needs the `btree_gist` extension (created by migrations; the DB role must be allowed to create it, or create it beforehand). |
| AUTH_SECRET | prod: yes | ≥32 random chars; keys OTP hashing. Rotating it invalidates outstanding OTPs. |
| APP_URL | recommended | Public origin; mutating API requests with a different `Origin` header are rejected. |
| SMS_PROVIDER | no | `dev` (logs to server console; refused in production) or `http` (generic JSON gateway). |
| SMS_API_URL, SMS_API_KEY, SMS_SENDER | with `http` | POSTs `{to,text,sender?}` with a bearer key. Egyptian gateways differ: adapt `HttpSmsProvider` to your gateway. Tested with mocked HTTP only. |
| WHATSAPP_PROVIDER | no | `dev` (default outside production), `cloud` (Meta WhatsApp Business Cloud API) or `none`. Messages are template-based, so templates `booking_created`, `booking_pending`, `booking_confirmed`, `booking_cancelled`, `booking_rejected`, `booking_rescheduled`, `booking_completed`, `owner_created`, `owner_pending`, `owner_cancelled`, `owner_rescheduled` (body params: shop, time / customer, time) must be approved in your Meta account. Failures fall back to SMS. |
| WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TOKEN | with `cloud` | Meta credentials. Unverified against a live account. |
| APP_MIN_VERSION[_ANDROID/_IOS], APP_LATEST_VERSION, APP_STORE_URL_ANDROID/_IOS | no | Mobile force-update gate, served by `GET /api/app-config`. Builds older than the minimum show a blocking "update the app" screen with a link to the store. Unset = no gate. |
| CRON_SECRET | for cron | Also protects `POST /api/notifications/reminders` (call every ~10 min): push + in-app reminder for confirmed bookings starting within 3 hours, once per booking. |
| PUSH_PROVIDER | no | Mobile push: `none` (default in production), `dev` (default elsewhere; logs to console, refused in production) or `fcm` (Firebase Cloud Messaging HTTP v1). Every in-app notification is also pushed to the user's signed-in devices. |
| FCM_SERVICE_ACCOUNT | with `fcm` | Firebase service-account JSON (raw or base64) with the *Firebase Cloud Messaging API* enabled: Firebase console → Project settings → Service accounts → Generate new private key. Tested with mocked HTTP and a generated key only. |
| PAYMENT_PROVIDER | no | `none` (default in production: cash only), `mock` (dev/test only, refused in production), `paymob`, `fawry`. |
| PAYMOB_API_KEY, PAYMOB_INTEGRATION_ID, PAYMOB_IFRAME_ID, PAYMOB_HMAC_SECRET | with `paymob` | Card checkout. Set the Paymob transaction-processed callback to `{APP_URL}/api/payments/webhook/paymob`. Unverified against Paymob's sandbox. |
| FAWRY_MERCHANT_CODE, FAWRY_SECURE_KEY, FAWRY_BASE_URL | with `fawry` | Pay-at-Fawry reference flow (default base is Fawry staging). Webhook URL: `{APP_URL}/api/payments/webhook/fawry`. Unverified against Fawry staging. |
| CRON_SECRET | for expiry cron | `POST /api/payments/expire` with `Authorization: Bearer $CRON_SECRET` (run every minute) releases slots held by unpaid online bookings. Holds are also released opportunistically when someone books. |
| SEED_DEMO / SEED_PASSWORD | no | Seed controls: `SEED_DEMO=1` forces demo data; `SEED_PASSWORD` sets demo password. Never seed demo data in production. |

| STORAGE_PROVIDER | no | `local` (default, files under `UPLOAD_DIR`, served by `/uploads/*`; single server only) or `s3`. |
| UPLOAD_DIR | no | Directory for local uploads (default `./.uploads`). Must be persistent storage. |
| S3_BUCKET, S3_PUBLIC_URL, S3_ENDPOINT, S3_REGION | with `s3` | S3-compatible storage (AWS S3, R2, MinIO). AWS credentials come from the standard `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`. The S3 adapter is unit-tested with a fake client only; it has not been run against a live bucket. |

Secrets are read server-side only (`src/server/env.ts`) and never exposed to client bundles.
