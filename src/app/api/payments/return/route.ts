import { NextResponse } from "next/server";
import { env } from "@/server/env";

/**
 * Where payment providers send the customer's browser afterwards. Phones are handed back to the app through its
 * `fade://` link (falling back to the website if the app is not installed); everyone else goes to /account.
 */
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const web = new URL("/account", env().APP_URL).toString();
  if (!/Android|iPhone|iPad/i.test(req.headers.get("user-agent") ?? "")) return NextResponse.redirect(web);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>fade</title></head>
<body style="font-family:system-ui;text-align:center;padding:48px 16px"><p>Returning to the app… / جارٍ العودة للتطبيق…</p><p><a href="fade://app/bookings">Open the app / افتح التطبيق</a></p>
<script>location.href="fade://app/bookings";setTimeout(function(){location.href=${JSON.stringify(web)}},2500)</script></body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
