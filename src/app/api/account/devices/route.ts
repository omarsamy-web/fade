import { activeSessionId, requireUser } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import { currentUser, route, sessionToken } from "@/server/http";
import { deviceRemoveSchema, deviceSchema } from "@/server/schemas";
import { registerDevice, unregisterDevice } from "@/server/services/devices";

/** Register this app install's push token (FCM). Bound to the caller's session: signing out stops pushes. */
export const POST = route({ schema: deviceSchema, limit: { key: "device", max: 30, windowMs: 3600_000 } }, async (i) => {
  const user = requireUser(await currentUser());
  const sessionId = await activeSessionId(await sessionToken());
  if (!sessionId) throw new AppError("UNAUTHENTICATED");
  await registerDevice(user.id, sessionId, i.token, i.platform);
});

/** Stop pushes to this install (called by the app before signing out). */
export const DELETE = route({ schema: deviceRemoveSchema }, async (i) => {
  await unregisterDevice(requireUser(await currentUser()).id, i.token);
});
