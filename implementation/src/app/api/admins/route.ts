import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ADULT_ROLES, adminsWhere } from "@/lib/admin-rights";
import { prisma } from "@/lib/prisma";
import { forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";

const person = { id: true, firstName: true, lastName: true, role: true } as const;

/** The administrators, the adults who could become one, and the history. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const [admins, candidates, history] = await Promise.all([
      prisma.user.findMany({
        where: adminsWhere,
        select: person,
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
      prisma.user.findMany({
        where: { active: true, isAdmin: false, role: { in: [...ADULT_ROLES] } },
        select: person,
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
      prisma.adminRightChange.findMany({
        select: {
          id: true,
          granted: true,
          createdAt: true,
          user: { select: person },
          changedBy: { select: person },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);
    return NextResponse.json({ admins, candidates, history });
  } catch (error) {
    return serverError(error);
  }
}
