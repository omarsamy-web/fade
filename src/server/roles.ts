import type { Role } from "@prisma/client";

/** Each role has exactly one portal; this is where they land after login and where they are bounced back to. */
export const homePath = (role: Role | undefined | null, locale: string) =>
  role === "ADMIN" ? `/${locale}/admin` : role === "OWNER" ? `/${locale}/dashboard` : role ? `/${locale}/account` : `/${locale}`;

export const isStaff = (role: Role | undefined | null) => role === "OWNER" || role === "ADMIN";
