import { NextResponse } from "next/server";
import { ABSENCES_IN_A_ROW, currentAbsenceRun } from "@/lib/absences";
import { courseStudentsWhere } from "@/lib/access";
import { auth } from "@/lib/auth";
import { centerDateKey, centerDayOfWeek } from "@/lib/center-time";
import { nextSessionOf } from "@/lib/course-reminders";
import { dueDecisionsWhere } from "@/lib/decisions";
import { sessionsHeldWhere } from "@/lib/reports";
import { todaySummary } from "@/lib/today";
import { activeYearFees } from "@/lib/fees";
import { prisma } from "@/lib/prisma";
import { activeYear, thisYearAttendances } from "@/lib/school-year";
import { dayRange } from "@/lib/substitutions";
import {
  forbidden,
  getActiveSchoolYearId,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

async function findConsecutiveAbsenceAlerts(studentIds?: string[]) {
  const students = await prisma.user.findMany({
    where: {
      role: "STUDENT",
      active: true,
      ...(studentIds ? { id: { in: studentIds } } : {}),
    },
    select: { id: true, firstName: true, lastName: true },
  });

  const alerts: Array<{
    studentId: string;
    studentName: string;
    consecutiveAbsences: number;
  }> = [];

  for (const student of students) {
    const run = await currentAbsenceRun(student.id);
    if (run.length >= ABSENCES_IN_A_ROW) {
      alerts.push({
        studentId: student.id,
        studentName: `${student.firstName} ${student.lastName}`,
        consecutiveAbsences: run.length,
      });
    }
  }

  return alerts;
}

/** The reminder list: students late by 2 months due or more (022, same as the payments page). */
async function findUnpaidAlerts(studentIds?: string[]) {
  const fees = await activeYearFees({ studentIds });
  return (fees?.late ?? []).map((row) => ({
    studentId: row.studentId,
    studentName: `${row.firstName} ${row.lastName}`,
    unpaidMonths: row.monthsLate,
    amountDue: row.amountDue,
  }));
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const role = session.user.role;
    const today = new Date();
    const dayOfWeek = centerDayOfWeek(today);

    const schoolYearId = await getActiveSchoolYearId();

    if (role === "ADMIN") {
      const [
        totalStudents,
        totalTeachers,
        todayCourses,
        attendances,
        recentActivity,
        unpaidAlerts,
        consecutiveAbsenceAlerts,
        pendingRegistrations,
        nextErasure,
        todayFigures,
        decisionsDue,
      ] = await Promise.all([
        prisma.user.count({ where: { role: "STUDENT", active: true } }),
        prisma.user.count({ where: { role: "TEACHER", active: true } }),
        prisma.courseSchedule.count({
          where: {
            dayOfWeek,
            active: true,
            ...(schoolYearId ? { schoolYearId } : {}),
          },
        }),
        // The trend of the year: registers of the sessions that took place.
        prisma.attendance.findMany({
          where: { courseSession: { ...sessionsHeldWhere, courseSchedule: { schoolYear: activeYear } } },
          select: { status: true },
        }),
        prisma.courseSession.findMany({
          // Sessions are planned ahead: only show those that took place.
          where: { date: { lte: new Date() } },
          take: 10,
          orderBy: { date: "desc" },
          include: {
            courseSchedule: {
              include: {
                class: { select: { name: true } },
                teacher: {
                  select: { firstName: true, lastName: true },
                },
              },
            },
            _count: { select: { attendances: true } },
          },
        }),
        findUnpaidAlerts(),
        findConsecutiveAbsenceAlerts(),
        prisma.user.count({
          where: { role: "STUDENT", registrationStatus: "PENDING" },
        }),
        prisma.erasureRequest.aggregate({
          where: { status: "PENDING" },
          _count: true,
          _min: { dueAt: true },
        }),
        todaySummary(today),
        prisma.boardDecision.count({ where: dueDecisionsWhere(centerDateKey(today)) }),
      ]);

      const presentOrLate = attendances.filter(
        (a) => a.status === "PRESENT" || a.status === "LATE"
      ).length;
      const attendanceRate =
        attendances.length > 0
          ? Math.round((presentOrLate / attendances.length) * 100)
          : 0;

      return NextResponse.json({
        totalStudents,
        totalTeachers,
        todayCourses,
        unpaidAlerts,
        attendanceRate,
        recentActivity,
        consecutiveAbsenceAlerts,
        pendingRegistrations,
        pendingErasures: nextErasure._count,
        nextErasureDue: nextErasure._min.dueAt,
        today: todayFigures,
        decisionsDue,
      });
    }

    if (role === "TEACHER") {
      const teacherId = session.user.id;
      const courses = await prisma.courseSchedule.findMany({
        where: { teacherId, active: true, schoolYear: activeYear },
        select: { classId: true, isCollective: true, schoolYearId: true },
      });

      const studentIds = courses.length
        ? (
            await prisma.user.findMany({
              where: { OR: courses.map(courseStudentsWhere) },
              select: { id: true },
            })
          ).map((s) => s.id)
        : [];

      const [todayCourses, recentActivity, consecutiveAbsenceAlerts] =
        await Promise.all([
          Promise.all([
            prisma.courseSchedule.count({
              where: { teacherId, dayOfWeek, active: true },
            }),
            prisma.courseSession.count({
              where: {
                substituteId: teacherId,
                status: { not: "CANCELLED" },
                date: dayRange(centerDateKey(today)),
              },
            }),
          ]).then(([own, replacing]) => own + replacing),
          prisma.courseSession.findMany({
            where: {
              courseSchedule: { teacherId, schoolYear: activeYear },
              date: { lte: new Date() },
            },
            take: 10,
            orderBy: { date: "desc" },
            include: {
              courseSchedule: {
                include: {
                  class: { select: { name: true } },
                },
              },
              _count: { select: { attendances: true } },
            },
          }),
          findConsecutiveAbsenceAlerts(studentIds),
        ]);

      const teacherAttendances = studentIds.length
        ? await prisma.attendance.findMany({
            where: { studentId: { in: studentIds } },
            select: { status: true },
          })
        : [];

      const presentOrLate = teacherAttendances.filter(
        (a) => a.status === "PRESENT" || a.status === "LATE"
      ).length;
      const attendanceRate =
        teacherAttendances.length > 0
          ? Math.round((presentOrLate / teacherAttendances.length) * 100)
          : 0;

      return NextResponse.json({
        totalStudents: studentIds.length,
        totalTeachers: 1,
        todayCourses,
        unpaidAlerts: [],
        attendanceRate,
        recentActivity,
        consecutiveAbsenceAlerts,
      });
    }

    if (role === "PARENT") {
      const children = await prisma.user.findMany({
        where: { parentId: session.user.id, role: "STUDENT", active: true },
        select: { id: true },
      });
      const childIds = children.map((c) => c.id);

      const [recentActivity, unpaidAlerts, consecutiveAbsenceAlerts] =
        await Promise.all([
          childIds.length
            ? prisma.courseSession.findMany({
                where: {
                  courseSchedule: { schoolYear: activeYear },
                  attendances: {
                    some: { studentId: { in: childIds } },
                  },
                },
                take: 10,
                orderBy: { date: "desc" },
                include: {
                  courseSchedule: {
                    include: {
                      class: { select: { name: true } },
                    },
                  },
                  attendances: {
                    where: { studentId: { in: childIds } },
                    include: {
                      student: {
                        select: { firstName: true, lastName: true },
                      },
                    },
                  },
                },
              })
            : Promise.resolve([]),
          findUnpaidAlerts(childIds),
          findConsecutiveAbsenceAlerts(childIds),
        ]);

      const childAttendances = childIds.length
        ? await prisma.attendance.findMany({
            where: { studentId: { in: childIds }, ...thisYearAttendances },
            select: { status: true },
          })
        : [];

      const presentOrLate = childAttendances.filter(
        (a) => a.status === "PRESENT" || a.status === "LATE"
      ).length;
      const attendanceRate =
        childAttendances.length > 0
          ? Math.round((presentOrLate / childAttendances.length) * 100)
          : 0;

      const todayCourses = childIds.length
        ? await prisma.courseSchedule.count({
            where: {
              dayOfWeek,
              active: true,
              class: {
                students: {
                  some: { id: { in: childIds } },
                },
              },
            },
          })
        : 0;

      return NextResponse.json({
        totalStudents: childIds.length,
        totalTeachers: 0,
        todayCourses,
        unpaidAlerts,
        attendanceRate,
        recentActivity,
        consecutiveAbsenceAlerts,
      });
    }

    if (role === "STUDENT") {
      const student = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { classId: true },
      });

      const [recentActivity, unpaidAlerts, consecutiveAbsenceAlerts] =
        await Promise.all([
          prisma.courseSession.findMany({
            where: {
              courseSchedule: { schoolYear: activeYear },
              attendances: {
                some: { studentId: session.user.id },
              },
            },
            take: 10,
            orderBy: { date: "desc" },
            include: {
              courseSchedule: {
                include: {
                  class: { select: { name: true } },
                  teacher: {
                    select: { firstName: true, lastName: true },
                  },
                },
              },
              attendances: {
                where: { studentId: session.user.id },
              },
            },
          }),
          findUnpaidAlerts([session.user.id]),
          findConsecutiveAbsenceAlerts([session.user.id]),
        ]);

      const studentAttendances = await prisma.attendance.findMany({
        where: { studentId: session.user.id, ...thisYearAttendances },
        select: { status: true },
      });

      const presentOrLate = studentAttendances.filter(
        (a) => a.status === "PRESENT" || a.status === "LATE"
      ).length;
      const attendanceRate =
        studentAttendances.length > 0
          ? Math.round((presentOrLate / studentAttendances.length) * 100)
          : 0;

      const todayCourses = student?.classId
        ? await prisma.courseSchedule.count({
            where: {
              classId: student.classId,
              dayOfWeek,
              active: true,
            },
          })
        : 0;

      return NextResponse.json({
        totalStudents: 1,
        totalTeachers: 0,
        todayCourses,
        unpaidAlerts,
        attendanceRate,
        recentActivity,
        consecutiveAbsenceAlerts,
        nextSession: await nextSessionOf(session.user.id),
      });
    }

    return forbidden();
  } catch (error) {
    return serverError(error);
  }
}
