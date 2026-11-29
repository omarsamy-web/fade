import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
let s3Origin = "";
try { if (process.env.S3_PUBLIC_URL) s3Origin = new URL(process.env.S3_PUBLIC_URL).origin; } catch { /* ignore invalid URL */ }

/**
 * CSP without nonces keeps pages statically cacheable; Next.js needs inline scripts for hydration data,
 * so script-src allows 'unsafe-inline'. Everything else is locked down (no framing, no plugins, same-origin
 * forms/connections, images only from self/data/blob and the configured storage origin).
 * Google Maps is link-out only, so no third-party origin is allowed.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${s3Origin}`.trim(),
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone", // minimal self-contained server for the Docker image
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
