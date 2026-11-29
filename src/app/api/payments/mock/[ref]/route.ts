import { z } from "zod";
import { route } from "@/server/http";
import { getPaymentProvider } from "@/server/providers/payments";
import { MockPaymentProvider } from "@/server/providers/payments/mock";
import { applyPaymentEvent } from "@/server/services/payments";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";

/** Dev/test only: lets a developer succeed or fail a mock payment. Does not exist in production. */
export const POST = route({ schema: z.object({ status: z.enum(["PAID", "FAILED"]) }) }, async (i, _req, { ref }: { ref: string }) => {
  if (process.env.NODE_ENV === "production" || getPaymentProvider()?.name !== "mock") throw new AppError("NOT_FOUND");
  const pay = await db.payment.findFirst({ where: { provider: "mock", providerRef: ref } });
  if (!pay) throw new AppError("NOT_FOUND");
  const body = JSON.stringify({ providerRef: ref, status: i.status, amount: Number(pay.amount) });
  const ev = getPaymentProvider()!.parseWebhook(body, new URLSearchParams(), new Headers({ "x-mock-signature": MockPaymentProvider.sign(body) }));
  return { result: await applyPaymentEvent("mock", ev) };
});
export const dynamic = "force-dynamic";
