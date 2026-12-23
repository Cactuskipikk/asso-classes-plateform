import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Single place for "who can see what":
 * - administrators see everything;
 * - teachers see their own courses, plus the sessions where they substitute,
 *   from the assignment until SUBSTITUTE_ACCESS_DAYS after the session;
 *   a collective course concerns every student, so its teacher sees them all;
 * - parents see their active children, students see themselves;
 * - only administrators see closed school years.
 */
export type Viewer = { id: string; role: string };

const activeYear = { active: true } satisfies Prisma.SchoolYearWhereInput;

/** Days after a session during which its substitute may still correct it. */
export const SUBSTITUTE_ACCESS_DAYS = 7;

function substituteSince() {
  return new Date(Date.now() - SUBSTITUTE_ACCESS_DAYS * 24 * 3600 * 1000);
}

/** Sessions a teacher replaces someone for, and may still work on. */
export function substitutionsWhere(
  teacherId: string
): Prisma.CourseSessionWhereInput {
  return { substituteId: teacherId, date: { gte: substituteSince() } };
}

/** Whether a teacher may take attendance and fill in this session. */
export function teachesSession(
  viewer: Viewer,
  session: { date: Date; substituteId: string | null; courseSchedule: { teacherId: string } }
) {
  if (viewer.role !== "TEACHER") return false;
  if (session.courseSchedule.teacherId === viewer.id) return true;
  return session.substituteId === viewer.id && session.date >= substituteSince();
}

/**
 * The students a course is for: its class, or, for a collective course,
 * every active student enrolled in a class of the course's school year.
 */
export function courseStudentsWhere(course: {
  classId: string | null;
  isCollective: boolean;
  schoolYearId: string;
}): Prisma.UserWhereInput {
  if (course.isCollective) {
    return { role: "STUDENT", active: true, class: { schoolYearId: course.schoolYearId } };
  }
  return course.classId
    ? { role: "STUDENT", active: true, classId: course.classId }
    : { id: { in: [] } };
}

export function visibleStudentsWhere(viewer: Viewer): Prisma.UserWhereInput {
  switch (viewer.role) {
    case "ADMIN":
      return { role: "STUDENT" };
    case "TEACHER": {
      const teaches = {
        active: true,
        OR: [
          { teacherId: viewer.id },
          { sessions: { some: substitutionsWhere(viewer.id) } },
        ],
      } satisfies Prisma.CourseScheduleWhereInput;
      return {
        role: "STUDENT",
        OR: [
          { class: { courseSchedules: { some: teaches } } },
          // Same register as courseStudentsWhere for a collective course.
          {
            active: true,
            class: {
              schoolYear: {
                active: true,
                courseSchedules: { some: { ...teaches, isCollective: true } },
              },
            },
          },
        ],
      };
    }
    case "PARENT":
      return { role: "STUDENT", active: true, parentId: viewer.id };
    case "STUDENT":
      return { role: "STUDENT", id: viewer.id };
    default:
      return { id: { in: [] } };
  }
}

export function visibleClassesWhere(viewer: Viewer): Prisma.ClassWhereInput {
  switch (viewer.role) {
    case "ADMIN":
      return {};
    case "TEACHER":
      return {
        schoolYear: activeYear,
        courseSchedules: { some: { active: true, teacherId: viewer.id } },
      };
    case "PARENT":
    case "STUDENT":
      return {
        schoolYear: activeYear,
        students: { some: visibleStudentsWhere(viewer) },
      };
    default:
      return { id: { in: [] } };
  }
}

export function visibleCoursesWhere(
  viewer: Viewer
): Prisma.CourseScheduleWhereInput {
  switch (viewer.role) {
    case "ADMIN":
      return {};
    case "TEACHER":
      return { teacherId: viewer.id, schoolYear: activeYear };
    case "PARENT":
    case "STUDENT":
      return {
        schoolYear: activeYear,
        OR: [{ isCollective: true }, { class: visibleClassesWhere(viewer) }],
      };
    default:
      return { id: { in: [] } };
  }
}

export function visibleSessionsWhere(
  viewer: Viewer
): Prisma.CourseSessionWhereInput {
  if (viewer.role === "TEACHER") {
    return {
      courseSchedule: { schoolYear: activeYear },
      OR: [
        { courseSchedule: { teacherId: viewer.id } },
        substitutionsWhere(viewer.id),
      ],
    };
  }
  return { courseSchedule: visibleCoursesWhere(viewer) };
}

export async function canAccessStudent(viewer: Viewer, studentId: string) {
  const count = await prisma.user.count({
    where: { AND: [{ id: studentId }, visibleStudentsWhere(viewer)] },
  });
  return count > 0;
}

/** Only staff may read the list of students in a class or a session. */
export function canSeeClassmates(viewer: Viewer) {
  return viewer.role === "ADMIN" || viewer.role === "TEACHER";
}
