import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/notify";

/** The parents are alerted from this many absences in a row. */
export const ABSENCES_IN_A_ROW = 3;

/** A cancelled session did not take place: it neither counts nor breaks a run. */
const held = { courseSession: { status: { not: "CANCELLED" } } };

const byDate = (order: "asc" | "desc") => [
  { courseSession: { date: order } },
  { courseSessionId: order },
];

/**
 * The student's current run of absences, oldest first: the held sessions
 * missed since the last one attended (present or late).
 */
export async function currentAbsenceRun(studentId: string) {
  const lastAttended = await prisma.attendance.findFirst({
    where: { studentId, status: { not: "ABSENT" }, ...held },
    orderBy: byDate("desc"),
    select: { courseSession: { select: { date: true } } },
  });
  return prisma.attendance.findMany({
    where: {
      studentId,
      status: "ABSENT",
      courseSession: {
        status: { not: "CANCELLED" },
        ...(lastAttended ? { date: { gt: lastAttended.courseSession.date } } : {}),
      },
    },
    orderBy: byDate("asc"),
    select: { courseSessionId: true },
  });
}

const keyPrefix = (studentId: string) => `absences:${studentId}:`;

/** A run is identified by its first session, so a 4th absence alerts no one. */
const runKey = (studentId: string, firstSessionId: string) =>
  `${keyPrefix(studentId)}${firstSessionId}`;

/** Whether the run starting at this session still has enough absences. */
async function runStillStands(studentId: string, firstSessionId: string) {
  const first = await prisma.courseSession.findUnique({
    where: { id: firstSessionId },
    select: { date: true },
  });
  if (!first) return false;
  const next = await prisma.attendance.findMany({
    where: {
      studentId,
      courseSession: { status: { not: "CANCELLED" }, date: { gte: first.date } },
    },
    orderBy: byDate("asc"),
    take: ABSENCES_IN_A_ROW + 1,
    select: { courseSessionId: true, status: true },
  });
  // Sessions of the same day before the first one are not part of the run.
  const from = next.findIndex((a) => a.courseSessionId === firstSessionId);
  if (from < 0) return false;
  const run = next.slice(from, from + ABSENCES_IN_A_ROW);
  return run.length === ABSENCES_IN_A_ROW && run.every((a) => a.status === "ABSENT");
}

/**
 * Brings the parent's alert in line with the register, after a save or a
 * cancellation: one alert per run of absences, removed if a correction or a
 * cancellation breaks the run.
 */
export async function checkConsecutiveAbsences(studentId: string) {
  const existing = await prisma.notification.findMany({
    where: { type: "ABSENCE_ALERT", dedupeKey: { startsWith: keyPrefix(studentId) } },
    select: { id: true, dedupeKey: true },
  });
  const stale: string[] = [];
  for (const alert of existing) {
    const firstSessionId = alert.dedupeKey!.slice(keyPrefix(studentId).length);
    if (!(await runStillStands(studentId, firstSessionId))) stale.push(alert.id);
  }
  if (stale.length > 0) {
    await prisma.notification.deleteMany({ where: { id: { in: stale } } });
  }

  const run = await currentAbsenceRun(studentId);
  if (run.length < ABSENCES_IN_A_ROW) return;
  const student = await prisma.user.findUnique({
    where: { id: studentId },
    select: { firstName: true, parentId: true, active: true },
  });
  // The administrator follows students without a parent on the dashboard.
  if (!student?.parentId || !student.active) return;
  await notify([student.parentId], {
    type: "ABSENCE_ALERT",
    params: { name: student.firstName },
    link: `/dashboard/children/${studentId}`,
    key: runKey(studentId, run[0].courseSessionId),
  });
}
