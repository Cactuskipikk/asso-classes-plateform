import type { Prisma } from "@prisma/client";
import { COURSE_GOAL } from "@/lib/dashboard-helpers";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { activeYear } from "@/lib/school-year";

/**
 * The courses that count towards the reward: present or late, in a session
 * of the student's class that was held, during the given year. Collective
 * courses do not count (Q8, 059).
 */
export function countedCoursesIn(year: Prisma.SchoolYearWhereInput) {
  return {
    status: { in: ["PRESENT", "LATE"] },
    courseSession: {
      status: { not: "CANCELLED" },
      courseSchedule: { schoolYear: year, isCollective: false },
    },
  } satisfies Prisma.AttendanceWhereInput;
}

/** Replaces the raw counts read with a student by `coursesAttended` and `rewardGivenAt`. */
export function withCourseGoal<
  T extends { _count: { attendances: number }; courseRewards: Array<{ givenAt: Date }> },
>({ _count, courseRewards, ...student }: T) {
  return {
    ...student,
    coursesAttended: _count.attendances,
    rewardGivenAt: courseRewards[0]?.givenAt ?? null,
  };
}

export function countCourses(studentId: string) {
  return prisma.attendance.count({
    where: { studentId, ...countedCoursesIn(activeYear) },
  });
}

/**
 * Congratulates the student and their parent the first time they reach the
 * goal in the active year. A later correction below the goal sends nothing.
 */
export async function checkCourseGoal(studentId: string) {
  const [count, year, student] = await Promise.all([
    countCourses(studentId),
    prisma.schoolYear.findFirst({ where: activeYear, select: { id: true } }),
    prisma.user.findUnique({
      where: { id: studentId },
      select: { firstName: true, parentId: true },
    }),
  ]);
  if (!year || !student || count < COURSE_GOAL) return;
  await notify([studentId, ...(student.parentId ? [student.parentId] : [])], {
    type: "COURSE_GOAL_REACHED",
    params: { name: student.firstName, goal: COURSE_GOAL },
    link: "/dashboard",
    key: `course-goal:${studentId}:${year.id}`,
  });
}

/** Students who reached the goal this year, with the reward if handed over. */
export async function rewardList() {
  const year = await prisma.schoolYear.findFirst({ where: activeYear, select: { id: true } });
  if (!year) return [];
  const counts = await prisma.attendance.groupBy({
    by: ["studentId"],
    where: { ...countedCoursesIn({ id: year.id }), student: { role: "STUDENT", active: true } },
    _count: { _all: true },
    having: { studentId: { _count: { gte: COURSE_GOAL } } },
  });
  const students = await prisma.user.findMany({
    where: { id: { in: counts.map((c) => c.studentId) } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      class: { select: { name: true } },
      courseRewards: { where: { schoolYearId: year.id }, select: { givenAt: true } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const attended = new Map(counts.map((c) => [c.studentId, c._count._all]));
  return students.map(({ courseRewards, ...student }) => ({
    ...student,
    attended: attended.get(student.id) ?? 0,
    rewardGivenAt: courseRewards[0]?.givenAt ?? null,
  }));
}

export class RewardError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

/** Records that the office handed over the reward: once per year. */
export async function giveReward(studentId: string, adminId: string) {
  const year = await prisma.schoolYear.findFirst({ where: activeYear, select: { id: true } });
  if (!year) throw new RewardError("no_active_year", 409);
  if ((await countCourses(studentId)) < COURSE_GOAL) {
    throw new RewardError("goal_not_reached", 409);
  }
  const { count } = await prisma.courseReward.createMany({
    data: [{ studentId, schoolYearId: year.id, givenById: adminId }],
    skipDuplicates: true,
  });
  if (count === 0) throw new RewardError("already_given", 409);
  return prisma.courseReward.findUniqueOrThrow({
    where: { studentId_schoolYearId: { studentId, schoolYearId: year.id } },
  });
}

/** Undoes a reward ticked by mistake. */
export async function cancelReward(studentId: string) {
  const year = await prisma.schoolYear.findFirst({ where: activeYear, select: { id: true } });
  if (!year) throw new RewardError("no_active_year", 409);
  const { count } = await prisma.courseReward.deleteMany({
    where: { studentId, schoolYearId: year.id },
  });
  if (count === 0) throw new RewardError("not_found", 404);
}
