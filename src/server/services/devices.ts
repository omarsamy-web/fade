import { db } from "../db";
import { getPushProvider, type PushMessage } from "../providers/push";

const MAX_DEVICES_PER_USER = 10;

/**
 * Register (or move) an app install's push token. A token belongs to one session at a time: if another account
 * signed in on the same phone, the token moves to the current session.
 */
export async function registerDevice(userId: string, sessionId: string, token: string, platform: string) {
  await db.deviceToken.upsert({
    where: { token },
    update: { userId, sessionId, platform },
    create: { token, platform, userId, sessionId },
  });
  // keep the newest few per user; old installs that never unregistered are dropped
  const stale = await db.deviceToken.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, skip: MAX_DEVICES_PER_USER, select: { id: true } });
  if (stale.length) await db.deviceToken.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
}

export async function unregisterDevice(userId: string, token: string) {
  await db.deviceToken.deleteMany({ where: { userId, token } });
}

/** Best effort: never throws. Only devices whose session is still valid are targeted; dead tokens are removed. */
export async function pushToUser(userId: string, msg: PushMessage) {
  try {
    const provider = getPushProvider();
    if (!provider) return;
    const rows = await db.deviceToken.findMany({ where: { userId, session: { expiresAt: { gt: new Date() } } }, select: { token: true } });
    if (!rows.length) return;
    const { invalidTokens } = await provider.send(rows.map((r) => r.token), msg);
    if (invalidTokens.length) await db.deviceToken.deleteMany({ where: { token: { in: invalidTokens } } });
  } catch (e) {
    console.error("push failed", e);
  }
}
