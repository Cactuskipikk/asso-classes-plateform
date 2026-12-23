import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dayParam, familiesOfCourse, notify } from "@/lib/notify";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import {
  centerDateKey,
  centerDateTime,
  centerDayOfWeek,
} from "@/lib/center-time";
import { busyTeacherIds, dayRange } from "@/lib/substitutions";
import { substitutionSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

/** Checks shared by reading and changing the substitute of one day. */
async function findSlot(courseId: string, dayKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return { error: badRequest("Invalid date") };
  const course = await prisma.courseSchedule.findFirst({
    where: { id: courseId, active: true },
  });
  if (!course) return { error: notFound("Course schedule not found") };
  if (centerDayOfWeek(centerDateTime(dayKey, "12:00")) !== course.dayOfWeek) {
    return { error: badRequest("The course does not take place on that day") };
  }
  if (dayKey < centerDateKey(new Date())) {
    return { error: badRequest("This day is over") };
  }
  const slot = { dayKey, ...course };
  return { course, slot };
}

/** Teachers who could replace the course teacher on that day. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const dayKey = new URL(request.url).searchParams.get("date") ?? "";
    const found = await findSlot(id, dayKey);
    if (found.error) return found.error;

    const [teachers, busy, current] = await Promise.all([
      prisma.user.findMany({
        where: { role: "TEACHER", active: true, id: { not: found.course.teacherId } },
        select: { id: true, firstName: true, lastName: true, teacherType: true },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      }),
      busyTeacherIds(found.slot, id),
      prisma.courseSession.findFirst({
        where: { courseScheduleId: id, date: dayRange(dayKey) },
        select: { id: true, status: true, substituteId: true },
      }),
    ]);

    return NextResponse.json({
      session: current,
      teachers: teachers.map((t) => ({ ...t, available: !busy.has(t.id) })),
    });
  } catch (error) {
    return serverError(error);
  }
}

/** Gives one day of a course to a substitute, or back to its teacher. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const parsed = substitutionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }
    const { date: dayKey, substituteId } = parsed.data;
    const { id } = await params;
    const found = await findSlot(id, dayKey);
    if (found.error) return found.error;

    if (substituteId) {
      const teacher = await prisma.user.findFirst({
        where: { id: substituteId, role: "TEACHER", active: true },
      });
      if (!teacher || substituteId === found.course.teacherId) {
        return badRequest("Substitute teacher not found");
      }
      if ((await busyTeacherIds(found.slot, id)).has(substituteId)) {
        return NextResponse.json({ error: "teacher_busy" }, { status: 409 });
      }
    }

    const existing = await prisma.courseSession.findFirst({
      where: { courseScheduleId: id, date: dayRange(dayKey) },
    });
    if (existing?.status === "CANCELLED") {
      return badRequest("This session is cancelled");
    }
    if (!existing && !substituteId) return NextResponse.json(null);

    const select = {
      id: true,
      date: true,
      updatedAt: true,
      status: true,
      substitute: { select: { id: true, firstName: true, lastName: true } },
    };
    const before = existing?.substituteId ?? null;
    const result = existing
      ? await prisma.courseSession.update({
          where: { id: existing.id },
          data: { substituteId },
          select,
        })
      : await prisma.courseSession.create({
          data: {
            courseScheduleId: id,
            date: centerDateTime(dayKey, "12:00"),
            substituteId,
          },
          select,
        });

    if (before !== substituteId) {
      await notifySubstitution(found.course, result, before, substituteId);
    }

    return NextResponse.json(result);
  } catch (error) {
    return serverError(error);
  }
}

async function notifySubstitution(
  course: {
    id: string;
    teacherId: string;
    classId: string | null;
    isCollective: boolean;
    schoolYearId: string;
    startTime: string;
  },
  session: { id: string; date: Date; updatedAt: Date },
  before: string | null,
  after: string | null
) {
  const [cls, people] = await Promise.all([
    course.classId
      ? prisma.class.findUnique({ where: { id: course.classId }, select: { name: true } })
      : null,
    prisma.user.findMany({
      where: { id: { in: [course.teacherId, before, after].filter((x): x is string => !!x) } },
      select: { id: true, firstName: true, lastName: true },
    }),
  ]);
  const name = (id: string | null) => {
    const person = people.find((p) => p.id === id);
    return person ? `${person.firstName} ${person.lastName}` : "";
  };
  const params = {
    // Empty for a collective course: the reader's language names it.
    className: cls?.name ?? "",
    date: dayParam(session.date),
    time: course.startTime,
    teacher: name(course.teacherId),
  };
  const key = `substitution:${session.id}:${session.updatedAt.getTime()}`;
  const link = `/dashboard/sessions/${session.id}`;

  if (before) {
    await notify([before], { type: "SUBSTITUTE_REMOVED", params, key });
  }
  if (after) {
    await notify([after], { type: "SUBSTITUTE_ASSIGNED", params, link, key });
  }
  await notify([course.teacherId, ...(await familiesOfCourse(course))], {
    type: "SUBSTITUTION_IN_CLASS",
    params: { ...params, substitute: after ? name(after) : params.teacher },
    link: "/dashboard/courses",
    key,
  });
}
