import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendReminders } from "@/server/notifications";

/** Cron hook (every ~10 min): reminder pushes for bookings starting within 3 hours. Requires `Authorization: Bearer $CRON_SECRET`. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret ?? ""}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  return NextResponse.json({ sent: await sendReminders() });
}
