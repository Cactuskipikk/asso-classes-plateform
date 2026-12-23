import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessStudent } from "@/lib/access";
import { forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";
import { ErasureError, requestErasure } from "@/lib/erasure";

type RouteParams = { params: Promise<{ id: string }> };

/** Where the erasure request about this child stands, if any. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN", "PARENT"])) return forbidden();

    const { id } = await params;
    if (!(await canAccessStudent(session.user, id))) return forbidden();

    const request = await prisma.erasureRequest.findFirst({
      where: { studentId: id, status: "PENDING" },
      select: { id: true, status: true, requestedAt: true, dueAt: true },
    });
    return NextResponse.json(request);
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["PARENT"])) return forbidden();

    const { id } = await params;
    const request = await requestErasure(id, session.user.id);
    return NextResponse.json(
      { id: request.id, status: request.status, requestedAt: request.requestedAt, dueAt: request.dueAt },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ErasureError) {
      return error.message === "not_found"
        ? forbidden()
        : NextResponse.json({ error: error.message }, { status: 409 });
    }
    return serverError(error);
  }
}
