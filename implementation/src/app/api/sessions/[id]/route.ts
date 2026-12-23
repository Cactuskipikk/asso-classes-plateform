import { NextRequest, NextResponse } from "next/server";
import { checkConsecutiveAbsences } from "@/lib/absences";
import { auth } from "@/lib/auth";
import {
  teachesSession,
  visibleSessionsWhere,
  visibleStudentsWhere,
} from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isCourseArchived, yearClosed } from "@/lib/school-year";
import { dayParam, familiesOfCourse, notify } from "@/lib/notify";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { updateCourseSessionSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { id } = await params;

    const courseSession = await prisma.courseSession.findFirst({
      where: { AND: [{ id }, visibleSessionsWhere(session.user)] },
      include: {
        courseSchedule: {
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
          },
        },
        substitute: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        checkInBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        attendances: {
          // Access to the session already covers a teacher's whole register.
          where:
            session.user.role === "TEACHER"
              ? undefined
              : { student: visibleStudentsWhere(session.user) },
          include: {
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
              },
            },
          },
          orderBy: {
            student: { lastName: "asc" },
          },
        },
      },
    });

    if (!courseSession) {
      return session.user.role === "ADMIN"
        ? notFound("Session not found")
        : forbidden();
    }

    return NextResponse.json(courseSession);
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN", "TEACHER"])) {
      return forbidden();
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = updateCourseSessionSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const existing = await prisma.courseSession.findUnique({
      where: { id },
      include: { courseSchedule: true },
    });
    if (!existing) return notFound("Session not found");
    if (await isCourseArchived(existing.courseScheduleId)) return yearClosed();

    if (session.user.role === "TEACHER" && !teachesSession(session.user, existing)) {
      return forbidden();
    }

    const isReactivation =
      session.user.role === "ADMIN" && parsed.data.status === "SCHEDULED";
    if (existing.status === "CANCELLED" && !isReactivation) {
      return badRequest("This session is cancelled");
    }

    const courseSession = await prisma.courseSession.update({
      where: { id },
      data: parsed.data,
      include: {
        courseSchedule: {
          include: {
            class: true,
            teacher: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
        substitute: {
          select: { id: true, firstName: true, lastName: true },
        },
        attendances: {
          include: {
            student: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        },
      },
    });

    if (parsed.data.status === "CANCELLED" && existing.status !== "CANCELLED") {
      const schedule = existing.courseSchedule;
      await notify(
        [
          ...(await familiesOfCourse(schedule)),
          schedule.teacherId,
          ...(existing.substituteId ? [existing.substituteId] : []),
        ],
        {
          type: "COURSE_CANCELLED",
          params: {
            // Empty for a collective course: the reader's language names it.
            className: courseSession.courseSchedule.class?.name ?? "",
            date: dayParam(existing.date),
            time: schedule.startTime,
            reason: parsed.data.cancelReason ?? "",
          },
          link: "/dashboard/courses",
          key: `cancelled:${id}:${courseSession.updatedAt.getTime()}`,
        }
      );
    }

    // A session that did not take place no longer counts in a run of absences.
    if (parsed.data.status && parsed.data.status !== existing.status) {
      for (const { studentId } of courseSession.attendances) {
        await checkConsecutiveAbsences(studentId);
      }
    }

    return NextResponse.json(courseSession);
  } catch (error) {
    return serverError(error);
  }
}
