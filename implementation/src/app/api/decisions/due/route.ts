import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { dueDecisionsWhere } from "@/lib/decisions";
import { prisma } from "@/lib/prisma";
import {
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

/** The decisions awaiting their review, whatever their school year. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const decisions = await prisma.boardDecision.findMany({
      where: dueDecisionsWhere(),
      include: { boardMeeting: { select: { date: true } } },
      orderBy: { reviewDate: "asc" },
    });
    return NextResponse.json(decisions);
  } catch (error) {
    return serverError(error);
  }
}
