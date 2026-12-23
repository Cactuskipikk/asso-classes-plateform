import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { visibleCoursesWhere } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isYearClosed, yearClosed } from "@/lib/school-year";
import { planSessions, removeFutureSessions } from "@/lib/session-plan";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { PlanningError, savePlanning } from "@/lib/planning";
import { courseScheduleSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

const courseInclude = {
  class: {
    include: {
      discipline: true,
      schoolYear: true,
    },
  },
  teacher: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
    },
  },
  room: true,
  schoolYear: true,
  sessions: {
    orderBy: { date: "desc" as const },
    take: 10,
  },
};

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { id } = await params;

    const course = await prisma.courseSchedule.findFirst({
      where: { AND: [{ id }, visibleCoursesWhere(session.user)] },
      include: courseInclude,
    });

    if (!course) {
      return session.user.role === "ADMIN"
        ? notFound("Course schedule not found")
        : forbidden();
    }

    return NextResponse.json(course);
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const body = await request.json();
    const parsed = courseScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const existing = await prisma.courseSchedule.findUnique({ where: { id } });
    if (!existing) return notFound("Course schedule not found");
    if (await isYearClosed(existing.schoolYearId)) return yearClosed();

    const data = parsed.data;
    const slot = { ...data, schoolYearId: existing.schoolYearId };
    const course = await savePlanning(slot, id, (tx) =>
      tx.courseSchedule.update({
        where: { id },
        data: {
          classId: data.classId,
          teacherId: data.teacherId,
          roomId: data.roomId,
          dayOfWeek: data.dayOfWeek,
          startTime: data.startTime,
          endTime: data.endTime,
          isCollective: data.isCollective,
        },
        include: courseInclude,
      })
    );

    if (existing.dayOfWeek !== data.dayOfWeek) {
      // Sessions already worked on stay where they are.
      await removeFutureSessions(id);
    }
    await planSessions(id);

    return NextResponse.json(course);
  } catch (error) {
    if (error instanceof PlanningError) return error.response;
    return serverError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;

    const existing = await prisma.courseSchedule.findUnique({ where: { id } });
    if (!existing) return notFound("Course schedule not found");
    if (await isYearClosed(existing.schoolYearId)) return yearClosed();

    const course = await prisma.courseSchedule.update({
      where: { id },
      data: { active: false },
      include: {
        class: true,
        teacher: {
          select: { id: true, firstName: true, lastName: true },
        },
        room: true,
      },
    });

    await removeFutureSessions(id);

    return NextResponse.json(course);
  } catch (error) {
    return serverError(error);
  }
}
