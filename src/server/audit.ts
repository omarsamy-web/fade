import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { pushToUser } from "./services/devices";

/** Record a privileged action. Never throws: auditing must not break the user-visible operation. */
export async function audit(actorId: string | null, action: string, entity: string, entityId?: string, meta?: Prisma.InputJsonValue) {
  try {
    await db.auditLog.create({ data: { actorId, action, entity, entityId, meta } });
  } catch (e) {
    console.error("audit failed", e);
  }
}

/** Create an in-app notification (channel delivery such as WhatsApp/SMS is layered on in the notifications phase). */
export async function notifyUser(userId: string | null | undefined, title: string, body: string) {
  if (!userId) return;
  await db.notification.create({ data: { userId, title, body } }).catch((e) => console.error("notify failed", e));
  await pushToUser(userId, { title, body, data: { route: "/dashboard" } });
}
