import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { visibleCoursesWhere } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { planSessions } from "@/lib/session-plan";
import {
  badRequest,
  forbidden,
  getActiveSchoolYearId,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { PlanningError, savePlanning } from "@/lib/planning";
import { courseScheduleSchema } from "@/lib/validations";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const classId = searchParams.get("classId");
    const teacherId = searchParams.get("teacherId");
    const dayOfWeekParam = searchParams.get("dayOfWeek");

    const where: Prisma.CourseScheduleWhereInput = {
      AND: [{ active: true }, visibleCoursesWhere(session.user)],
    };

    if (classId) where.classId = classId;
    if (teacherId) where.teacherId = teacherId;
    if (dayOfWeekParam !== null && dayOfWeekParam !== "") {
      where.dayOfWeek = parseInt(dayOfWeekParam, 10);
    }

    const courses = await prisma.courseSchedule.findMany({
      where,
      include: {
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
      },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });

    return NextResponse.json(courses);
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const body = await request.json();
    const parsed = courseScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const data = parsed.data;
    const schoolYearId = await getActiveSchoolYearId();
    if (!schoolYearId) {
      return badRequest("No active school year found");
    }

    const slot = { ...data, schoolYearId };
    const course = await savePlanning(slot, undefined, (tx) =>
      tx.courseSchedule.create({
        data: {
          classId: data.classId,
          teacherId: data.teacherId,
          roomId: data.roomId,
          dayOfWeek: data.dayOfWeek,
          startTime: data.startTime,
          endTime: data.endTime,
          isCollective: data.isCollective,
          schoolYearId,
        },
        include: {
          class: { include: { discipline: true } },
          teacher: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
          room: true,
          schoolYear: true,
        },
      })
    );

    await planSessions(course.id);

    return NextResponse.json(course, { status: 201 });
  } catch (error) {
    if (error instanceof PlanningError) return error.response;
    return serverError(error);
  }
}
