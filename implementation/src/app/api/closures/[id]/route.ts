import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planAllSessions } from "@/lib/session-plan";
import {
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

/** Removes a closure: its days get their sessions back. */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const { count } = await prisma.closure.deleteMany({ where: { id } });
    if (count === 0) return notFound("Closure not found");

    return NextResponse.json({ created: await planAllSessions() });
  } catch (error) {
    return serverError(error);
  }
}
