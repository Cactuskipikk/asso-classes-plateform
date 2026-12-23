import { NextResponse } from "next/server";
import { timesOverlap } from "@/lib/api-utils";
import { prisma, type Tx } from "@/lib/prisma";

/** A weekly slot: one room and one teacher, on one day, in one school year. */
export type PlanningSlot = {
  classId: string | null;
  teacherId: string;
  roomId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  schoolYearId: string;
};

/** The course already holding the room or the teacher. */
export type PlanningConflict = {
  error: "room_taken" | "teacher_busy";
  /** Empty for a collective course: the interface names it. */
  course: string;
  teacher: string;
  room: string;
  startTime: string;
  endTime: string;
};

export class PlanningError extends Error {
  constructor(readonly response: NextResponse) {
    super("planning");
  }
}

/** Any lock number works, as long as every planning change uses it. */
const PLANNING_LOCK = 4207;

/** Why the class, teacher or room cannot be used, or null. */
async function checkReferences(tx: Tx, slot: PlanningSlot) {
  const [cls, teacher, room] = await Promise.all([
    slot.classId ? tx.class.findFirst({ where: { id: slot.classId, active: true } }) : null,
    tx.user.findFirst({ where: { id: slot.teacherId, role: "TEACHER", active: true } }),
    tx.room.findFirst({ where: { id: slot.roomId, active: true } }),
  ]);
  if (slot.classId && !cls) return "Class not found";
  if (cls && cls.schoolYearId !== slot.schoolYearId) {
    return "The class belongs to another school year";
  }
  if (!teacher) return "Teacher not found";
  if (!room) return "Room not found";
  return null;
}

/**
 * The first course of the same school year that uses the room, then the
 * teacher, at an overlapping time. Back-to-back courses do not overlap.
 */
export async function findPlanningConflict(
  tx: Tx,
  slot: PlanningSlot,
  excludeId?: string
): Promise<PlanningConflict | null> {
  const others = await tx.courseSchedule.findMany({
    where: {
      active: true,
      schoolYearId: slot.schoolYearId,
      dayOfWeek: slot.dayOfWeek,
      OR: [{ roomId: slot.roomId }, { teacherId: slot.teacherId }],
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    include: {
      class: { select: { name: true } },
      teacher: { select: { firstName: true, lastName: true } },
      room: { select: { name: true } },
    },
    orderBy: { startTime: "asc" },
  });
  const overlapping = others.filter((o) =>
    timesOverlap(slot.startTime, slot.endTime, o.startTime, o.endTime)
  );
  const inRoom = overlapping.find((o) => o.roomId === slot.roomId);
  const clash = inRoom ?? overlapping.find((o) => o.teacherId === slot.teacherId);
  if (!clash) return null;
  return {
    error: inRoom ? "room_taken" : "teacher_busy",
    course: clash.class?.name ?? "",
    teacher: `${clash.teacher.firstName} ${clash.teacher.lastName}`,
    room: clash.room.name,
    startTime: clash.startTime,
    endTime: clash.endTime,
  };
}

/**
 * Checks the slot and writes the course in one transaction. The lock makes
 * two simultaneous changes wait for each other, so both cannot pass.
 */
export function savePlanning<T>(
  slot: PlanningSlot,
  excludeId: string | undefined,
  write: (tx: Tx) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(${PLANNING_LOCK})::text`;
    const invalid = await checkReferences(tx, slot);
    if (invalid) {
      throw new PlanningError(NextResponse.json({ error: invalid }, { status: 400 }));
    }
    const conflict = await findPlanningConflict(tx, slot, excludeId);
    if (conflict) throw new PlanningError(NextResponse.json(conflict, { status: 409 }));
    return write(tx);
  });
}
