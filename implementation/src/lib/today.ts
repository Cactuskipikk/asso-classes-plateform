import { centerDateKey, centerDateTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { activeYear } from "@/lib/school-year";
import { dayRange } from "@/lib/substitutions";

const ATTENDED = new Set(["PRESENT", "LATE"]);

/**
 * The day at the centre for the office (§5.3, 054): who came, which teachers
 * were late, and which courses that have started still have no register.
 */
export async function todaySummary(now = new Date()) {
  const day = centerDateKey(now);
  const sessions = await prisma.courseSession.findMany({
    where: { date: dayRange(day), courseSchedule: { schoolYear: activeYear } },
    include: {
      courseSchedule: {
        select: {
          startTime: true,
          class: { select: { name: true } },
          teacher: { select: { firstName: true, lastName: true } },
        },
      },
      substitute: { select: { firstName: true, lastName: true } },
      attendances: { select: { status: true } },
    },
  });

  const held = sessions.filter((s) => s.status !== "CANCELLED");
  const registers = held.flatMap((s) => s.attendances);
  const started = (s: (typeof held)[number]) => centerDateTime(day, s.courseSchedule.startTime) <= now;

  return {
    sessions: held.length,
    cancelled: sessions.length - held.length,
    present: registers.filter((a) => ATTENDED.has(a.status)).length,
    absent: registers.filter((a) => !ATTENDED.has(a.status)).length,
    teachersLate: held.filter((s) => s.lateMinutes > 0).length,
    notTaken: held
      .filter((s) => started(s) && s.attendances.length === 0)
      .sort((a, b) => a.courseSchedule.startTime.localeCompare(b.courseSchedule.startTime))
      .map((s) => {
        const teacher = s.substitute ?? s.courseSchedule.teacher;
        return {
          id: s.id,
          className: s.courseSchedule.class?.name ?? null,
          startTime: s.courseSchedule.startTime,
          teacher: `${teacher.firstName} ${teacher.lastName}`,
        };
      }),
  };
}
