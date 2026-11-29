# Security notes

## Controls in place
- **AuthN/Z**: opaque server-side sessions (SHA-256 of the token stored), HTTP-only, SameSite=Lax, `Secure` in production; scrypt password hashes; HMAC-hashed OTPs with expiry, attempt limits and resend throttle. RBAC (CUSTOMER / OWNER / ADMIN) enforced in services and routes; owners are scoped to their own business, and other tenants' records return 404.
- **CSRF**: SameSite cookies plus an `Origin` check against `APP_URL` on every mutating route. Provider webhooks are exempt from the Origin check because they authenticate by signature.
- **Input**: every JSON body is validated with zod; Prisma parameterises all queries; uploads are validated by magic bytes and size, never trusted by extension.
- **Double booking**: row locks plus a PostgreSQL exclusion constraint.
- **Payments**: signed webhooks, amount verification, idempotent state changes, no card data touches this server (hosted checkout).
- **Headers** (`next.config.ts`): CSP (no framing, no plugins, same-origin connections/forms), HSTS in production, nosniff, frame denial, referrer and permissions policies, no `X-Powered-By`.
- **Rate limits**: login, OTP, booking, review, complaint and webhook routes.
- **Audit log** for privileged actions; refunds needing manual handling are flagged there.

## Known limits (be aware before launch)
- The rate limiter is **in-memory per process**. With several instances use a shared store (Redis) or enforce limits at the proxy. `x-forwarded-for` is trusted, so deploy behind a proxy that sets it.
- CSP allows `'unsafe-inline'` scripts (Next.js hydration data). A nonce-based CSP would remove this at the cost of dynamic rendering.
- `npm audit --omit=dev` reports advisories in build-time/dev-tool transitive packages (PostCSS bundled inside Next.js, `effect`/`deepmerge-ts` inside the Prisma CLI). They are not reachable from request handling here; upgrade Next.js/Prisma when fixed releases are available.
- Local-disk uploads only suit a single server; use S3-compatible storage when scaling out.
- WhatsApp, SMS, Paymob, Fawry and S3 adapters are not verified against live services (see README).
