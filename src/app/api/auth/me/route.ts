import { route, currentUser } from "@/server/http";

export const GET = route({ mutating: false }, async () => ({ user: await currentUser() }));
