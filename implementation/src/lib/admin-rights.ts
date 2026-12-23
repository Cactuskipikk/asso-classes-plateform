import type { Prisma } from "@prisma/client";

/**
 * Administration rights (041). An "ADMIN" account is always an administrator.
 * A teacher or a parent may also be granted the rights: they keep their own
 * space and switch to the administration space from the menu. In each space
 * the application treats them exactly as that role, so every role check
 * keeps working unchanged.
 */
export const ADULT_ROLES = ["TEACHER", "PARENT"] as const;

export type Space = "ADMIN" | "OWN";

export const adminsWhere = {
  active: true,
  OR: [{ role: "ADMIN" }, { isAdmin: true }],
} satisfies Prisma.UserWhereInput;

export function canAdminister(user: { role: string; isAdmin: boolean }) {
  return user.role === "ADMIN" || user.isAdmin;
}

/** The role the application sees, from the account and the space chosen. */
export function effectiveRole(user: { role: string; isAdmin: boolean }, space?: Space) {
  if (user.role === "ADMIN") return "ADMIN";
  return user.isAdmin && space === "ADMIN" ? "ADMIN" : user.role;
}
