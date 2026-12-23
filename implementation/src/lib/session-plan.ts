import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { centerDateKey, centerDateTime, shiftDay as addDays } from "@/lib/center-time";

/** School year dates are stored as midnight UTC. */
const yearDay = (date: Date) => date.toISOString().slice(0, 10);


/** Sessions nobody has worked on yet, after today: safe to remove or move. */
export function untouchedFutureSessions(): Prisma.CourseSessionWhereInput {
  return {
    date: { gt: centerDateTime(centerDateKey(new Date()), "23:59") },
    status: "SCHEDULED",
    content: null,
    homework: null,
    substituteId: null,
    checkInAt: null,
    attendances: { none: {} },
  };
}

/**
 * Creates the sessions of a course from today to the end of its school year,
 * except on closures. Running it again creates nothing more.
 */
export async function planSessions(courseScheduleId: string) {
  const course = await prisma.courseSchedule.findUnique({
    where: { id: courseScheduleId },
    include: { schoolYear: true },
  });
  if (!course?.active) return 0;

  const today = centerDateKey(new Date());
  const start = [today, yearDay(course.schoolYear.startDate)].sort()[1];
  const end = yearDay(course.schoolYear.endDate);
  const closures = await prisma.closure.findMany({
    where: { endDay: { gte: start }, startDay: { lte: end } },
  });

  const offset =
    (course.dayOfWeek - new Date(`${start}T00:00:00Z`).getUTCDay() + 7) % 7;
  const days: string[] = [];
  for (let day = addDays(start, offset); day <= end; day = addDays(day, 7)) {
    if (!closures.some((c) => c.startDay <= day && day <= c.endDay))
      days.push(day);
  }

  const { count } = await prisma.courseSession.createMany({
    data: days.map((day) => ({
      courseScheduleId,
      date: centerDateTime(day, "12:00"),
    })),
    skipDuplicates: true,
  });
  return count;
}

export async function planAllSessions() {
  const courses = await prisma.courseSchedule.findMany({
    where: { active: true, schoolYear: { active: true } },
    select: { id: true },
  });
  let count = 0;
  for (const { id } of courses) count += await planSessions(id);
  return count;
}

/** Removes the untouched future sessions of a course, e.g. when it moves. */
export async function removeFutureSessions(courseScheduleId: string) {
  const { count } = await prisma.courseSession.deleteMany({
    where: { courseScheduleId, ...untouchedFutureSessions() },
  });
  return count;
}
