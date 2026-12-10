import { route, clearSessionCookie, sessionToken } from "@/server/http";
import { destroySession } from "@/server/auth/session";

export const POST = route({}, async () => {
  await destroySession(await sessionToken());
  await clearSessionCookie();
});
