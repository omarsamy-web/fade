import { NextResponse } from "next/server";

/**
 * Public. Lets the mobile app force an update: older builds cannot be fixed server-side, so the app compares its
 * version with `minVersion` and blocks use below it. Configure with APP_MIN_VERSION / APP_LATEST_VERSION /
 * APP_STORE_URL_ANDROID / APP_STORE_URL_IOS (all optional; no minimum means no gate).
 */
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  const platform = new URL(req.url).searchParams.get("platform") === "ios" ? "ios" : "android";
  const e = process.env;
  const suffix = platform === "ios" ? "IOS" : "ANDROID";
  return NextResponse.json({
    minVersion: e[`APP_MIN_VERSION_${suffix}`] ?? e.APP_MIN_VERSION ?? null,
    latestVersion: e[`APP_LATEST_VERSION_${suffix}`] ?? e.APP_LATEST_VERSION ?? null,
    storeUrl: e[`APP_STORE_URL_${suffix}`] ?? null,
  }, { headers: { "cache-control": "no-store" } });
}
