import type { JWT } from "next-auth/jwt";
import { canAdminister, effectiveRole } from "@/lib/admin-rights";
import { prisma } from "@/lib/prisma";

/** Inactive sessions expire after 24 hours; using the app extends them. */
export const SESSION_MAX_AGE_SECONDS = 24 * 60 * 60;

/**
 * Checks a session against the database on every use. Returns null, which signs
 * the user out, when the account was disabled or its password changed. The role
 * and name always come from the database, so changes apply immediately: a
 * withdrawn administration right ends the administration space at once.
 */
export async function refreshSessionToken(token: JWT): Promise<JWT | null> {
  if (!token.id) return null;

  const user = await prisma.user.findUnique({
    where: { id: token.id },
    select: {
      active: true,
      role: true,
      isAdmin: true,
      firstName: true,
      lastName: true,
      sessionVersion: true,
    },
  });

  if (!user?.active || user.sessionVersion !== token.sessionVersion) {
    return null;
  }

  return {
    ...token,
    role: effectiveRole(user, token.space),
    baseRole: user.role,
    canAdmin: canAdminister(user),
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`,
  };
}
