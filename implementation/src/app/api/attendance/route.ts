import { NextRequest, NextResponse } from "next/server";
import { checkConsecutiveAbsences } from "@/lib/absences";
import { checkCourseGoal } from "@/lib/course-goal";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isCourseArchived, viewedYear, yearClosed } from "@/lib/school-year";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { courseStudentsWhere, teachesSession } from "@/lib/access";
import { recordAttendanceBatchSchema } from "@/lib/validations";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { searchParams } = new URL(request.url);
    const classId = searchParams.get("classId");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const where: Record<string, unknown> = {};

    if (classId) {
      where.student = { classId };
    }

    where.courseSession = {
      courseSchedule: { schoolYear: viewedYear(session.user, searchParams) },
      ...(startDate || endDate
        ? {
            date: {
              ...(startDate ? { gte: new Date(startDate) } : {}),
              ...(endDate ? { lte: new Date(endDate) } : {}),
            },
          }
        : {}),
    };

    const records = await prisma.attendance.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            class: { select: { id: true, name: true } },
          },
        },
        courseSession: {
          select: {
            id: true,
            date: true,
            courseSchedule: {
              select: {
                class: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { courseSession: { date: "desc" } },
    });

    return NextResponse.json(records);
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    // Attendance is taken by the teacher in charge, never by the office.
    if (!requireRoles(session.user.role, ["TEACHER"])) return forbidden();

    const body = await request.json();
    const parsed = recordAttendanceBatchSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const { courseSessionId, attendances } = parsed.data;

    const courseSession = await prisma.courseSession.findUnique({
      where: { id: courseSessionId },
      include: {
        courseSchedule: true,
      },
    });
    if (!courseSession) return notFound("Course session not found");
    if (await isCourseArchived(courseSession.courseScheduleId)) return yearClosed();

    if (!teachesSession(session.user, courseSession)) return forbidden();

    if (courseSession.status === "CANCELLED") {
      return badRequest("This session is cancelled");
    }

    const studentIds = Array.from(new Set(attendances.map((a) => a.studentId)));
    const allowed = await prisma.user.count({
      where: {
        id: { in: studentIds },
        role: "STUDENT",
        OR: [
          courseStudentsWhere(courseSession.courseSchedule),
          // Corrections stay possible after a student leaves the class.
          { attendances: { some: { courseSessionId } } },
        ],
      },
    });
    if (allowed !== studentIds.length) {
      return badRequest("Some students do not belong to this session");
    }

    const results = [];

    for (const attendance of attendances) {
      const { status } = attendance;
      // Lateness is only measured for teachers, who badge on arrival.
      const values = { status, arrivalTime: null, lateMinutes: 0 };

      const record = await prisma.attendance.upsert({
        where: {
          courseSessionId_studentId: {
            courseSessionId,
            studentId: attendance.studentId,
          },
        },
        update: values,
        create: { courseSessionId, studentId: attendance.studentId, ...values },
        include: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      results.push(record);

      // A correction to "present" can also withdraw an alert.
      await checkConsecutiveAbsences(attendance.studentId);
      await checkCourseGoal(attendance.studentId);
    }

    return NextResponse.json(results, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
