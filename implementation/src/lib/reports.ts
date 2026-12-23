import type { Prisma } from "@prisma/client";
import { centerDateKey, weekOf } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";

/**
 * The figures of the reports (§4.12), computed once for every export.
 * A session counts once it took place: not cancelled, and closed, badged
 * by its teacher or with a register.
 */
export const sessionsHeldWhere = {
  status: { not: "CANCELLED" },
  OR: [
    { status: "COMPLETED" },
    { checkInAt: { not: null } },
    { attendances: { some: {} } },
  ],
} satisfies Prisma.CourseSessionWhereInput;

const ATTENDED = new Set(["PRESENT", "LATE"]);

export function durationHours(startTime: string, endTime: string) {
  const minutes = (time: string) => {
    const [h, m] = time.split(":").map(Number);
    return h * 60 + m;
  };
  return Math.max(0, minutes(endTime) - minutes(startTime)) / 60;
}

/** The months of the school year, in order: "2026-09" to "2027-06". */
export function schoolMonths(startDate: Date, endDate: Date) {
  const months: string[] = [];
  let [year, month] = centerDateKey(startDate).slice(0, 7).split("-").map(Number);
  const last = centerDateKey(endDate).slice(0, 7);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (key > last) break;
    months.push(key);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

export type CourseLine = {
  id: string;
  /** The class, or null for a collective course. */
  className: string | null;
  dayOfWeek: number;
  startTime: string;
};

export type YearReport = Awaited<ReturnType<typeof buildYearReport>>;

/**
 * One discipline, or the collective courses, which belong to none (055).
 * Every course is in exactly one of them: their totals add up to the whole.
 */
export type ReportFilter = { disciplineId?: string; collective?: boolean };

/** `?discipline=<id>` or `?discipline=collective`; nothing for everything. */
export function reportFilter(searchParams: URLSearchParams): ReportFilter {
  const value = searchParams.get("discipline");
  if (!value) return {};
  return value === "collective" ? { collective: true } : { disciplineId: value };
}

export function coursesWhere(filter: ReportFilter): Prisma.CourseScheduleWhereInput {
  if (filter.collective) return { isCollective: true };
  if (filter.disciplineId) return { isCollective: false, class: { disciplineId: filter.disciplineId } };
  return {};
}

/** The name of the part shown, for the exported files; null for everything. */
export async function filterLabel(filter: ReportFilter) {
  if (filter.collective) return "Cours collectifs";
  if (!filter.disciplineId) return null;
  const discipline = await prisma.discipline.findUnique({ where: { id: filter.disciplineId } });
  return discipline?.name ?? null;
}

export async function buildYearReport(schoolYearId: string, filter: ReportFilter = {}) {
  const year = await prisma.schoolYear.findUniqueOrThrow({ where: { id: schoolYearId } });
  const courses = { schoolYearId, ...coursesWhere(filter) };

  const sessions = await prisma.courseSession.findMany({
    where: { ...sessionsHeldWhere, courseSchedule: courses },
    select: {
      date: true,
      substitute: { select: { id: true, firstName: true, lastName: true } },
      courseSchedule: {
        select: {
          id: true,
          dayOfWeek: true,
          startTime: true,
          endTime: true,
          class: { select: { name: true } },
          teacher: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      attendances: { select: { studentId: true, status: true } },
    },
    orderBy: { date: "asc" },
  });

  // Every student of the year, those who never came included. For a
  // discipline: its classes; for collective courses: those who came.
  const attended = { attendances: { some: { courseSession: { courseSchedule: courses } } } };
  const students = await prisma.user.findMany({
    where: {
      role: "STUDENT",
      OR: filter.collective
        ? [attended]
        : [
            {
              class: {
                schoolYearId,
                ...(filter.disciplineId ? { disciplineId: filter.disciplineId } : {}),
              },
            },
            attended,
          ],
    },
    select: { id: true, firstName: true, lastName: true, class: { select: { name: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  const months = schoolMonths(year.startDate, year.endDate);
  const courseLines = new Map<string, CourseLine>();
  /** Presences per course: by week (its Monday) and by month. */
  const byWeek = new Map<string, Map<string, number>>();
  const byMonth = new Map<string, Map<string, number>>();
  const studentTotals = new Map(students.map((s) => [s.id, { courses: 0, hours: 0 }]));
  const teachers = new Map<string, { name: string; months: Map<string, number> }>();
  const add = (map: Map<string, number>, key: string, value: number) =>
    map.set(key, (map.get(key) ?? 0) + value);

  for (const session of sessions) {
    const course = session.courseSchedule;
    const day = centerDateKey(session.date);
    const week = weekOf(day).monday;
    const month = day.slice(0, 7);
    const hours = durationHours(course.startTime, course.endTime);
    const attended = session.attendances.filter((a) => ATTENDED.has(a.status));

    if (!courseLines.has(course.id)) {
      courseLines.set(course.id, {
        id: course.id,
        className: course.class?.name ?? null,
        dayOfWeek: course.dayOfWeek,
        startTime: course.startTime,
      });
      byWeek.set(course.id, new Map());
      byMonth.set(course.id, new Map());
    }
    add(byWeek.get(course.id)!, week, attended.length);
    add(byMonth.get(course.id)!, month, attended.length);

    for (const { studentId } of attended) {
      const totals = studentTotals.get(studentId);
      if (totals) {
        totals.courses += 1;
        totals.hours += hours;
      }
    }

    // The hours go to whoever actually gave the course.
    const teacher = session.substitute ?? course.teacher;
    if (!teachers.has(teacher.id)) {
      teachers.set(teacher.id, {
        name: `${teacher.firstName} ${teacher.lastName}`,
        months: new Map(),
      });
    }
    add(teachers.get(teacher.id)!.months, month, hours);
  }

  const weeks = Array.from(
    new Set(Array.from(byWeek.values()).flatMap((m) => Array.from(m.keys())))
  ).sort();

  const courseList = Array.from(courseLines.values()).sort(
    (a, b) =>
      (a.className ?? "").localeCompare(b.className ?? "") ||
      a.dayOfWeek - b.dayOfWeek ||
      a.startTime.localeCompare(b.startTime)
  );

  const studentList = students.map((s) => ({
    id: s.id,
    name: `${s.firstName} ${s.lastName}`,
    className: s.class?.name ?? null,
    ...studentTotals.get(s.id)!,
  }));
  const teacherList = Array.from(teachers.entries())
    .map(([id, t]) => {
      const perMonth = months.map((m) => t.months.get(m) ?? 0);
      return { id, name: t.name, months: perMonth, total: perMonth.reduce((a, b) => a + b, 0) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    year: { id: year.id, name: year.name },
    part: await filterLabel(filter),
    months,
    weeks,
    /** The same totals on screen, in Excel and in PowerPoint (040). */
    totals: {
      sessionsHeld: sessions.length,
      presences: studentList.reduce((sum, s) => sum + s.courses, 0),
      studentHours: studentList.reduce((sum, s) => sum + s.hours, 0),
      teacherHours: teacherList.reduce((sum, t) => sum + t.total, 0),
    },
    attendance: courseList.map((course) => ({
      course,
      weeks: weeks.map((w) => byWeek.get(course.id)!.get(w) ?? 0),
      months: months.map((m) => byMonth.get(course.id)!.get(m) ?? 0),
    })),
    students: studentList,
    teachers: teacherList,
  };
}

/** The totals with their French names, for the exported files. */
export function totalLines(report: YearReport): Array<[string, number | string]> {
  return [
    ...(report.part ? [["Discipline", report.part] as [string, string]] : []),
    ["Séances tenues", report.totals.sessionsHeld],
    ["Présences d'élèves", report.totals.presences],
    ["Heures suivies par les élèves", report.totals.studentHours],
    ["Heures de cours données", report.totals.teacherHours],
  ];
}
