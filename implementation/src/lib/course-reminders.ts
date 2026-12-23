import type { Prisma } from "@prisma/client";
import { courseStudentsWhere } from "@/lib/access";
import { centerDateKey, centerDateTime, shiftDay } from "@/lib/center-time";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { activeYear } from "@/lib/school-year";

/** How many days before a course each person may be reminded of it; 0 is none. */
export const REMINDER_CHOICES = [1, 2, 0] as const;

/** The sessions of the active year a student takes part in. */
export function studentSessionsWhere(student: {
  classId: string | null;
  class: { schoolYearId: string } | null;
}): Prisma.CourseSessionWhereInput {
  const courses: Prisma.CourseScheduleWhereInput[] = [];
  if (student.classId) courses.push({ classId: student.classId });
  if (student.class) courses.push({ isCollective: true, schoolYearId: student.class.schoolYearId });
  return {
    status: { not: "CANCELLED" },
    courseSchedule: { active: true, schoolYear: activeYear, OR: courses.length ? courses : [{ id: "" }] },
  };
}

/** The homework given at the previous session of the course, to prepare. */
async function homeworkBefore(courseScheduleId: string, date: Date) {
  const previous = await prisma.courseSession.findFirst({
    where: { courseScheduleId, date: { lt: date }, status: { not: "CANCELLED" }, homework: { not: null } },
    orderBy: { date: "desc" },
    select: { homework: true },
  });
  return previous?.homework?.trim().slice(0, 300) ?? "";
}

/** The next session of a student, from now, with what to prepare. */
export async function nextSessionOf(studentId: string, now = new Date()) {
  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { classId: true, class: { select: { schoolYearId: true } } },
  });
  if (!student) return null;
  const today = centerDateKey(now);
  const sessions = await prisma.courseSession.findMany({
    where: { ...studentSessionsWhere(student), date: { gte: centerDateTime(today, "00:00") } },
    orderBy: { date: "asc" },
    take: 20,
    include: {
      courseSchedule: {
        include: {
          class: { select: { name: true, discipline: { select: { name: true } } } },
          room: { select: { name: true } },
        },
      },
    },
  });
  // Several courses may share a day: the earliest one that has not started.
  const next = sessions
    .filter((s) => centerDateTime(centerDateKey(s.date), s.courseSchedule.endTime) > now)
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() ||
        a.courseSchedule.startTime.localeCompare(b.courseSchedule.startTime)
    )[0];
  if (!next) return null;
  const course = next.courseSchedule;
  return {
    id: next.id,
    day: centerDateKey(next.date),
    startTime: course.startTime,
    endTime: course.endTime,
    room: course.room.name,
    className: course.class?.name ?? null,
    discipline: course.class?.discipline.name ?? null,
    isCollective: course.isCollective,
    homework: (await homeworkBefore(course.id, next.date)) || null,
  };
}

/**
 * Reminds students, and their parents, of the sessions 1 or 2 days ahead,
 * as each of them chose. Nothing is sent late: a missed day stays missed.
 */
export async function sendCourseReminders(day: string, today = centerDateKey(new Date())) {
  if (day < today) return { skipped: "late" };
  const closures = await prisma.closure.findMany({ where: { endDay: { gte: day } } });
  let sessions = 0;
  let reminded = 0;

  for (const daysBefore of [1, 2]) {
    const target = shiftDay(day, daysBefore);
    if (closures.some((c) => c.startDay <= target && target <= c.endDay)) continue;
    const held = await prisma.courseSession.findMany({
      where: {
        date: { gte: centerDateTime(target, "00:00"), lte: centerDateTime(target, "23:59") },
        status: { not: "CANCELLED" },
        courseSchedule: { active: true, schoolYear: activeYear },
      },
      include: { courseSchedule: { include: { class: true, room: true } } },
    });
    sessions += held.length;

    for (const session of held) {
      const course = session.courseSchedule;
      const students = await prisma.user.findMany({
        where: courseStudentsWhere(course),
        select: {
          id: true,
          firstName: true,
          courseReminderDays: true,
          parent: { select: { id: true, courseReminderDays: true, active: true } },
        },
      });
      if (students.length === 0) continue;
      const homework = await homeworkBefore(course.id, session.date);
      for (const student of students) {
        const recipients = [
          ...(student.courseReminderDays === daysBefore ? [student.id] : []),
          ...(student.parent?.active && student.parent.courseReminderDays === daysBefore
            ? [student.parent.id]
            : []),
        ];
        reminded += await notify(recipients, {
          type: "COURSE_REMINDER",
          params: {
            name: student.firstName,
            // Empty for a collective course: the reader's language names it.
            className: course.class?.name ?? "",
            date: target,
            time: course.startTime,
            room: course.room.name,
            homework,
          },
          link: "/dashboard",
          key: `course-reminder:${session.id}:${student.id}`,
        });
      }
    }
  }
  return { sessions, reminded };
}
