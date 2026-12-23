import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessStudent, visibleCoursesWhere } from "@/lib/access";
import { appraisalSelect } from "@/lib/appraisals";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";
import { centerDateKey, centerDateTime, shiftDay, weekOf } from "@/lib/center-time";

type RouteParams = { params: Promise<{ id: string }> };

const select = {
  id: true,
  date: true,
  content: true,
  homework: true,
  courseScheduleId: true,
  courseSchedule: {
    select: { class: { select: { name: true, discipline: { select: { name: true } } } } },
  },
} satisfies Prisma.CourseSessionSelect;

type Row = Prisma.CourseSessionGetPayload<{ select: typeof select }>;

const view = (s: Row) => ({
  id: s.id,
  date: s.date,
  content: s.content,
  homework: s.homework,
  // Null for a collective course, named in the reader's language.
  className: s.courseSchedule.class?.name ?? null,
  discipline: s.courseSchedule.class?.discipline.name ?? null,
});

/**
 * What one child learned this week and has to do next, from the sessions of
 * their own courses, whether or not their attendance was taken.
 */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { id } = await params;
    if (!(await canAccessStudent(session.user, id))) return forbidden();

    const courses = visibleCoursesWhere({ id, role: "STUDENT" });
    const held: Prisma.CourseSessionWhereInput = {
      courseSchedule: courses,
      status: { not: "CANCELLED" },
    };
    const today = centerDateKey(new Date());
    const endOfToday = centerDateTime(today, "23:59");
    const { monday, sunday } = weekOf(today);

    const [week, recent, withHomework, appraisal] = await Promise.all([
      prisma.courseSession.findMany({
        where: {
          ...held,
          date: { gte: centerDateTime(monday, "00:00"), lte: centerDateTime(sunday, "23:59") },
        },
        select,
        orderBy: { date: "asc" },
      }),
      prisma.courseSession.findMany({
        where: {
          ...held,
          date: { lte: endOfToday },
          OR: [{ content: { not: null } }, { homework: { not: null } }],
        },
        select,
        orderBy: { date: "desc" },
        take: 20,
      }),
      prisma.courseSession.findMany({
        where: { ...held, date: { lte: endOfToday }, homework: { not: null } },
        select,
        orderBy: { date: "desc" },
        distinct: ["courseScheduleId"],
      }),
      // Only the last general appraisal, with its date (020).
      prisma.studentAppraisal.findFirst({
        where: { studentId: id },
        select: appraisalSelect,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    // Homework is due at the next session of the same course.
    const homework = [];
    for (const given of withHomework) {
      const next = await prisma.courseSession.findFirst({
        where: { ...held, courseScheduleId: given.courseScheduleId, date: { gt: given.date } },
        select: { date: true },
        orderBy: { date: "asc" },
      });
      if (next && centerDateKey(next.date) < today) continue;
      // Without a next session (holidays, end of year), it stays a week.
      if (!next && centerDateKey(given.date) < shiftDay(today, -7)) continue;
      homework.push({ ...view(given), dueOn: next?.date ?? null });
    }

    return NextResponse.json({
      week: { monday, sunday, sessions: week.map(view) },
      recent: recent.map(view),
      homework,
      appraisal,
    });
  } catch (error) {
    return serverError(error);
  }
}
