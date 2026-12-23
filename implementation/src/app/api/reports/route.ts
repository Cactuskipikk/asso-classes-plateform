import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { centerDateKey, centerDayOfWeek } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { buildYearReport, coursesWhere, reportFilter, sessionsHeldWhere } from "@/lib/reports";
import { viewedYearId } from "@/lib/school-year";
import { forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";

const ATTENDED = new Set(["PRESENT", "LATE"]);
const rate = ({ present, total }: { present: number; total: number }) =>
  total > 0 ? Math.round((present / total) * 100) : 0;

/** The figures of the Reports page, from the same computation as the exports. */
export async function GET(request: Request) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const searchParams = new URL(request.url).searchParams;
    const schoolYearId = await viewedYearId(searchParams);
    const filter = reportFilter(searchParams);
    if (!schoolYearId) {
      // No school year yet: empty charts rather than an error on the dashboard.
      return NextResponse.json({
        year: null,
        totals: null,
        attendanceByMonth: [],
        attendanceByDay: Array.from({ length: 7 }, (_, day) => ({ day, rate: 0, count: 0 })),
        hoursPerTeacher: [],
        studentsPerClass: [],
      });
    }

    const [report, attendances, classes] = await Promise.all([
      buildYearReport(schoolYearId, filter),
      // Registers of sessions that took place, as in the report.
      prisma.attendance.findMany({
        where: {
          courseSession: {
            ...sessionsHeldWhere,
            courseSchedule: { schoolYearId, ...coursesWhere(filter) },
          },
        },
        select: { status: true, courseSession: { select: { date: true } } },
      }),
      prisma.class.findMany({
        // Collective courses have no class of their own.
        where: filter.collective
          ? { id: { in: [] } }
          : {
              active: true,
              schoolYearId,
              ...(filter.disciplineId ? { disciplineId: filter.disciplineId } : {}),
            },
        select: {
          name: true,
          _count: { select: { students: { where: { role: "STUDENT", active: true } } } },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    const byMonth = new Map(report.months.map((m) => [m, { present: 0, total: 0 }]));
    const byDay = new Map(Array.from({ length: 7 }, (_, d) => [d, { present: 0, total: 0 }]));
    for (const { status, courseSession } of attendances) {
      const present = ATTENDED.has(status) ? 1 : 0;
      for (const entry of [
        byMonth.get(centerDateKey(courseSession.date).slice(0, 7)),
        byDay.get(centerDayOfWeek(courseSession.date)),
      ]) {
        if (!entry) continue;
        entry.total += 1;
        entry.present += present;
      }
    }

    return NextResponse.json({
      year: report.year,
      totals: report.totals,
      attendanceByMonth: Array.from(byMonth, ([month, data]) => ({ month, rate: rate(data) })),
      attendanceByDay: Array.from(byDay, ([day, data]) => ({ day, rate: rate(data), count: data.total })),
      // Hours actually given, by whoever gave the course (substitutes included).
      hoursPerTeacher: report.teachers.map((t) => ({ name: t.name, hours: t.total })),
      studentsPerClass: classes.map((c) => ({ name: c.name, value: c._count.students })),
    });
  } catch (error) {
    return serverError(error);
  }
}
