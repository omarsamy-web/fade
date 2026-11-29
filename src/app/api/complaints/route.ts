import { currentUser, route } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { complaintSchema } from "@/server/schemas";
import { createComplaint } from "@/server/services/reviews";

export const POST = route({ schema: complaintSchema, limit: { key: "complaint", max: 10, windowMs: 3600_000 } }, async (i) => ({ id: (await createComplaint(requireUser(await currentUser()), i)).id }));
