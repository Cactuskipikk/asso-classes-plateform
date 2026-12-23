import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { boardMemberSchema } from "@/lib/validations";
import { boardMemberData } from "@/lib/board-members";

type RouteParams = { params: Promise<{ id: string }> };

/** Past meetings keep their attendances whatever the new mandate says. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const parsed = boardMemberSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    if (!(await prisma.boardMember.findUnique({ where: { id } }))) return notFound("Board member not found");
    const data = await boardMemberData(parsed.data);
    if (!data) return badRequest("Unknown account");

    const member = await prisma.boardMember.update({ where: { id }, data });
    return NextResponse.json(member);
  } catch (error) {
    return serverError(error);
  }
}

/** Only a member entered by mistake: one marked at a meeting ends a mandate instead. */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    if (!(await prisma.boardMember.findUnique({ where: { id } }))) return notFound("Board member not found");
    const marked = await prisma.boardAttendance.count({ where: { memberId: id } });
    if (marked > 0) return NextResponse.json({ error: "in_use", marked }, { status: 409 });

    await prisma.boardMember.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError(error);
  }
}
