import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { markNotificationsRead } from "@/server/services/read";

/** Mark all of the caller's notifications as read. */
export const POST = route({}, async () => { await markNotificationsRead(requireUser(await currentUser()).id); });
