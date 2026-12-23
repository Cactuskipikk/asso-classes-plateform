import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { teachesSession } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { isCourseArchived, yearClosed } from "@/lib/school-year";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { getCenterSettings } from "@/lib/center-settings";
import {
  calculateLateMinutes,
  centerDateKey,
  centerDateTime,
  centerTime,
} from "@/lib/center-time";
import { checkInCorrectionSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

const select = {
  checkInAt: true,
  lateMinutes: true,
  checkInBy: { select: { id: true, firstName: true, lastName: true } },
} as const;

function findSession(id: string) {
  return prisma.courseSession.findUnique({
    where: { id },
    include: { courseSchedule: true },
  });
}

async function lateness(
  session: { date: Date; courseSchedule: { startTime: string } },
  at: Date
) {
  const { lateToleranceMinutes } = await getCenterSettings();
  return calculateLateMinutes(
    session.date,
    session.courseSchedule.startTime,
    at,
    lateToleranceMinutes
  );
}

/**
 * The teacher badges once, at the server's time, on the day of the session and
 * before it ends. A forgotten badge is entered by an administrator.
 */
export async function POST(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["TEACHER"])) return forbidden();

    const { id } = await params;
    const existing = await findSession(id);
    if (!existing || !teachesSession(session.user, existing)) return forbidden();
    if (await isCourseArchived(existing.courseScheduleId)) return yearClosed();
    if (existing.status === "CANCELLED") {
      return badRequest("This session is cancelled");
    }

    const now = new Date();
    if (centerDateKey(now) !== centerDateKey(existing.date)) {
      return badRequest("Badging is only possible on the day of the session");
    }
    if (centerTime(now) > existing.courseSchedule.endTime) {
      return badRequest("The course is over");
    }

    // Only the first badge counts, even with two quick taps.
    const { count } = await prisma.courseSession.updateMany({
      where: { id, checkInAt: null },
      data: {
        checkInAt: now,
        checkInById: session.user.id,
        lateMinutes: await lateness(existing, now),
      },
    });
    if (count === 0) {
      return NextResponse.json({ error: "already_checked_in" }, { status: 409 });
    }

    return NextResponse.json(
      await prisma.courseSession.findUnique({ where: { id }, select }),
      { status: 201 }
    );
  } catch (error) {
    return serverError(error);
  }
}

/** An administrator corrects or removes a badge, for example when forgotten. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const parsed = checkInCorrectionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const { id } = await params;
    const existing = await findSession(id);
    if (!existing) return notFound("Session not found");
    if (await isCourseArchived(existing.courseScheduleId)) return yearClosed();

    const { time } = parsed.data;
    const at = time ? centerDateTime(centerDateKey(existing.date), time) : null;
    const updated = await prisma.courseSession.update({
      where: { id },
      data: at
        ? {
            checkInAt: at,
            // A substitute replaces the usual teacher for the whole session.
            checkInById:
              existing.checkInById ??
              existing.substituteId ??
              existing.courseSchedule.teacherId,
            lateMinutes: await lateness(existing, at),
          }
        : { checkInAt: null, checkInById: null, lateMinutes: 0 },
      select,
    });

    return NextResponse.json(updated);
  } catch (error) {
    return serverError(error);
  }
}
