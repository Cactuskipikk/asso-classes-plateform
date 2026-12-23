import { prisma } from "@/lib/prisma";
import { centerDateTime } from "@/lib/center-time";

/** Sessions of a day are stored at noon, centre time. */
export function dayRange(dayKey: string) {
  return {
    gte: centerDateTime(dayKey, "00:00"),
    lte: centerDateTime(dayKey, "23:59"),
  };
}

type Slot = { dayKey: string; dayOfWeek: number; startTime: string; endTime: string };

/**
 * Teachers already teaching at that time: their own courses, unless that
 * day's session is cancelled or given to someone else, and other substitutions.
 */
export async function busyTeacherIds(slot: Slot, exceptScheduleId: string) {
  const overlaps = { startTime: { lt: slot.endTime }, endTime: { gt: slot.startTime } };
  const [own, replacing] = await Promise.all([
    prisma.courseSchedule.findMany({
      where: {
        id: { not: exceptScheduleId },
        active: true,
        dayOfWeek: slot.dayOfWeek,
        ...overlaps,
        sessions: {
          none: {
            date: dayRange(slot.dayKey),
            OR: [{ status: "CANCELLED" }, { substituteId: { not: null } }],
          },
        },
      },
      select: { teacherId: true },
    }),
    prisma.courseSession.findMany({
      where: {
        date: dayRange(slot.dayKey),
        status: { not: "CANCELLED" },
        substituteId: { not: null },
        courseScheduleId: { not: exceptScheduleId },
        courseSchedule: overlaps,
      },
      select: { substituteId: true },
    }),
  ]);
  return new Set([
    ...own.map((c) => c.teacherId),
    ...replacing.map((s) => s.substituteId as string),
  ]);
}
