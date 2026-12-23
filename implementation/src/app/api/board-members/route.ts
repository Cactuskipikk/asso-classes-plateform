import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { presenceOf } from "@/lib/board";
import { prisma } from "@/lib/prisma";
import { viewedYear } from "@/lib/school-year";
import { badRequest, forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";
import { boardMemberSchema } from "@/lib/validations";
import { boardMemberData } from "@/lib/board-members";

/**
 * Every board member, past ones too, with their presence at the meetings of
 * the year viewed that were held while in office.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { searchParams } = new URL(request.url);
    const [members, meetings] = await Promise.all([
      prisma.boardMember.findMany({
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { attendances: true } },
        },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
      prisma.boardMeeting.findMany({
        where: { schoolYear: viewedYear(session.user, searchParams), date: { lte: new Date() } },
        select: { date: true, attendances: { select: { memberId: true, present: true } } },
      }),
    ]);

    return NextResponse.json(
      members.map(({ _count, ...member }) => ({
        ...member,
        marked: _count.attendances,
        presence: presenceOf(member, meetings),
      }))
    );
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const parsed = boardMemberSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    const data = await boardMemberData(parsed.data);
    if (!data) return badRequest("Unknown account");

    const member = await prisma.boardMember.create({ data });
    return NextResponse.json(member, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
