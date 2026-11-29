import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { expireUnpaidBookings } from "@/server/services/payments";

/** Cron hook (e.g. every minute): releases slots held by unpaid online bookings. Requires `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret ?? ""}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  return NextResponse.json({ expired: await expireUnpaidBookings() });
}
