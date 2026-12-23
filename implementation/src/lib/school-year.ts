import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import type { Viewer } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { planAllSessions, untouchedFutureSessions } from "@/lib/session-plan";

/**
 * A closed year is archived: read-only and kept with its year. Counters,
 * progress and planning only look at the active year.
 */
export const activeYear = { active: true } satisfies Prisma.SchoolYearWhereInput;

/** Attendances that count this year, e.g. towards the 70 courses. */
export const thisYearAttendances = {
  courseSession: { courseSchedule: { schoolYear: activeYear } },
} satisfies Prisma.AttendanceWhereInput;

/**
 * The year a screen shows. Administrators may look at any year with
 * `?schoolYearId=`; everyone else only ever sees the active year.
 */
export function viewedYear(
  viewer: Viewer,
  searchParams: URLSearchParams
): Prisma.SchoolYearWhereInput {
  const asked = searchParams.get("schoolYearId");
  return viewer.role === "ADMIN" && asked ? { id: asked } : activeYear;
}

/** For administrator screens: the year asked for, or the active one. */
export async function viewedYearId(searchParams: URLSearchParams) {
  const asked = searchParams.get("schoolYearId");
  if (asked) return asked;
  const year = await prisma.schoolYear.findFirst({ where: activeYear, select: { id: true } });
  return year?.id ?? null;
}

export function yearClosed() {
  return NextResponse.json({ error: "year_closed" }, { status: 409 });
}

export async function isYearClosed(schoolYearId: string) {
  return (await prisma.schoolYear.count({ where: { id: schoolYearId, closedAt: { not: null } } })) > 0;
}

export async function isCourseArchived(courseScheduleId: string) {
  return (
    (await prisma.courseSchedule.count({
      where: { id: courseScheduleId, schoolYear: { closedAt: { not: null } } },
    })) > 0
  );
}

export async function isClassArchived(classId: string) {
  return (
    (await prisma.class.count({
      where: { id: classId, schoolYear: { closedAt: { not: null } } },
    })) > 0
  );
}

export type ClosureOptions = {
  nextYearId: string;
  /** Start the next year with the same classes and weekly planning. */
  copyPlanning: boolean;
  /** Keep each student in the copy of their class (otherwise: no class). */
  keepStudents: boolean;
};

/** What closing the year will do, shown before the administrator confirms. */
export async function closureSummary(schoolYearId: string) {
  const inYear = { courseSchedule: { schoolYearId } };
  const [classes, courses, students, sessionsHeld, attendances, payments, futureSessions] =
    await Promise.all([
      prisma.class.count({ where: { schoolYearId, active: true } }),
      prisma.courseSchedule.count({ where: { schoolYearId, active: true } }),
      prisma.user.count({ where: { role: "STUDENT", class: { schoolYearId } } }),
      prisma.courseSession.count({ where: { ...inYear, date: { lte: new Date() } } }),
      prisma.attendance.count({ where: { courseSession: inYear } }),
      prisma.payment.count({ where: { schoolYearId } }),
      prisma.courseSession.count({ where: { ...inYear, ...untouchedFutureSessions() } }),
    ]);
  return { classes, courses, students, sessionsHeld, attendances, payments, futureSessions };
}

export class ClosureError extends Error {}

/**
 * Closes the active year and opens the next one, in one transaction. Nothing
 * of the closed year is deleted or moved, except sessions planned after
 * today that nobody has worked on.
 */
export async function closeSchoolYear(schoolYearId: string, options: ClosureOptions) {
  const [year, next] = await Promise.all([
    prisma.schoolYear.findUnique({ where: { id: schoolYearId } }),
    prisma.schoolYear.findUnique({ where: { id: options.nextYearId } }),
  ]);
  if (!year?.active || year.closedAt) throw new ClosureError("not_active");
  if (!next || next.closedAt || next.id === year.id) throw new ClosureError("invalid_next_year");
  if (next.startDate <= year.startDate) throw new ClosureError("next_year_before");

  await prisma.$transaction(async (tx) => {
    const classes = await tx.class.findMany({
      where: { schoolYearId },
      include: { students: { where: { role: "STUDENT" }, select: { id: true } } },
    });

    // Keep each student's class with the closed year.
    await tx.studentYear.createMany({
      data: classes.flatMap((c) =>
        c.students.map((s) => ({ studentId: s.id, schoolYearId, classId: c.id }))
      ),
      skipDuplicates: true,
    });

    const copies = new Map<string, string>();
    if (options.copyPlanning) {
      for (const c of classes.filter((c) => c.active)) {
        const copy = await tx.class.create({
          data: {
            name: c.name,
            organizationType: c.organizationType,
            ageMin: c.ageMin,
            ageMax: c.ageMax,
            disciplineId: c.disciplineId,
            schoolYearId: next.id,
          },
        });
        copies.set(c.id, copy.id);
      }
      const courses = await tx.courseSchedule.findMany({
        where: { schoolYearId, active: true },
      });
      await tx.courseSchedule.createMany({
        // A collective course has no class and is copied as such.
        data: courses
          .filter((c) => c.isCollective || (c.classId && copies.has(c.classId)))
          .map((c) => ({
            classId: (c.classId && copies.get(c.classId)) || null,
            teacherId: c.teacherId,
            roomId: c.roomId,
            dayOfWeek: c.dayOfWeek,
            startTime: c.startTime,
            endTime: c.endTime,
            isCollective: c.isCollective,
            schoolYearId: next.id,
          })),
      });
    }

    for (const c of classes) {
      await tx.user.updateMany({
        where: { classId: c.id, role: "STUDENT" },
        data: { classId: (options.keepStudents && copies.get(c.id)) || null },
      });
    }

    await tx.courseSession.deleteMany({
      where: { courseSchedule: { schoolYearId }, ...untouchedFutureSessions() },
    });
    await tx.courseSchedule.updateMany({ where: { schoolYearId }, data: { active: false } });
    await tx.schoolYear.update({
      where: { id: schoolYearId },
      data: { active: false, closedAt: new Date() },
    });
    await tx.schoolYear.update({ where: { id: next.id }, data: { active: true } });
  });

  await planAllSessions();
}
