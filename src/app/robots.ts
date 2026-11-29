import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/ar/dashboard", "/en/dashboard", "/ar/admin", "/en/admin", "/ar/account", "/en/account", "/ar/pay/", "/en/pay/"] }],
    sitemap: `${process.env.APP_URL ?? "http://localhost:3000"}/sitemap.xml`,
  };
}
