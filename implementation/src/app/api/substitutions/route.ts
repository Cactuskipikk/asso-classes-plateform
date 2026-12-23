import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { substitutionsWhere } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import {
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

/** The sessions where the signed-in teacher replaces a colleague. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["TEACHER"])) return forbidden();

    const sessions = await prisma.courseSession.findMany({
      where: { ...substitutionsWhere(session.user.id), status: { not: "CANCELLED" } },
      select: {
        id: true,
        date: true,
        status: true,
        courseSchedule: {
          select: {
            id: true,
            startTime: true,
            isCollective: true,
            endTime: true,
            class: { select: { id: true, name: true } },
            room: { select: { name: true } },
            teacher: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { date: "asc" },
    });

    return NextResponse.json(sessions);
  } catch (error) {
    return serverError(error);
  }
}
