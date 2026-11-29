import { cookies } from "next/headers";
import { route, clearSessionCookie } from "@/server/http";
import { destroySession, SESSION_COOKIE } from "@/server/auth/session";

export const POST = route({}, async () => {
  await destroySession((await cookies()).get(SESSION_COOKIE)?.value);
  await clearSessionCookie();
});
