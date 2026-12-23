import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ADULT_ROLES, adminsWhere } from "@/lib/admin-rights";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

const schema = z.object({ granted: z.boolean(), confirm: z.literal(true) });

/** Serialises changes of rights, so that two removals cannot both pass. */
const ADMIN_RIGHTS_LOCK = 41_041;

class Refused extends Error {
  constructor(readonly response: NextResponse) {
    super("refused");
  }
}

/** Gives or withdraws administration rights; the change is recorded. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Confirmation required", parsed.error.flatten());
    const { granted } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, active: true, isAdmin: true },
    });
    if (!user) return notFound("User not found");
    // Students never; an "ADMIN" account is one by nature.
    if (!user.active || !(ADULT_ROLES as readonly string[]).includes(user.role)) {
      return NextResponse.json({ error: "adults_only" }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${ADMIN_RIGHTS_LOCK})::text`;
      const current = await tx.user.findUniqueOrThrow({ where: { id }, select: { isAdmin: true } });
      if (current.isAdmin === granted) return current;
      if (!granted) {
        const others = await tx.user.count({ where: { ...adminsWhere, id: { not: id } } });
        if (others === 0) {
          throw new Refused(NextResponse.json({ error: "last_admin" }, { status: 409 }));
        }
      }
      await tx.adminRightChange.create({
        data: { userId: id, changedById: session.user.id, granted },
      });
      return tx.user.update({ where: { id }, data: { isAdmin: granted }, select: { isAdmin: true } });
    });

    return NextResponse.json({ id, isAdmin: result.isAdmin });
  } catch (error) {
    if (error instanceof Refused) return error.response;
    return serverError(error);
  }
}
