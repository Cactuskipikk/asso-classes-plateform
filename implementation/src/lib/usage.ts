import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * What still uses a room, a class or a discipline (023). Only the present
 * counts: courses and classes of a closed year are archives, not uses.
 */
const currentCourses = { active: true, schoolYear: { closedAt: null } };

export type Usage = { courses: number; students: number; classes: number };

export async function roomUsage(roomId: string): Promise<Usage> {
  const courses = await prisma.courseSchedule.count({ where: { roomId, ...currentCourses } });
  return { courses, students: 0, classes: 0 };
}

export async function classUsage(classId: string): Promise<Usage> {
  const [courses, students] = await Promise.all([
    prisma.courseSchedule.count({ where: { classId, ...currentCourses } }),
    prisma.user.count({ where: { classId, role: "STUDENT", active: true } }),
  ]);
  return { courses, students, classes: 0 };
}

/** A discipline is kept as long as any class, even archived, refers to it. */
export async function disciplineUsage(disciplineId: string): Promise<Usage> {
  const classes = await prisma.class.count({ where: { disciplineId } });
  return { courses: 0, students: 0, classes };
}

export const isUsed = (usage: Usage) => usage.courses + usage.students + usage.classes > 0;

/** 409 with what still uses it, for the screen to say so. */
export const inUse = (usage: Usage) =>
  NextResponse.json({ error: "in_use", ...usage }, { status: 409 });

export const nameTaken = () => NextResponse.json({ error: "name_taken" }, { status: 409 });
