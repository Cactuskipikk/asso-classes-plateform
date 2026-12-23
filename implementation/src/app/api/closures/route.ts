import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { centerDateTime } from "@/lib/center-time";
import { untouchedFutureSessions } from "@/lib/session-plan";
import {
  badRequest,
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { closureSchema } from "@/lib/validations";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const closures = await prisma.closure.findMany({
      orderBy: { startDay: "asc" },
    });
    return NextResponse.json(closures);
  } catch (error) {
    return serverError(error);
  }
}

/** Adds a closure and removes the sessions planned during it. */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const parsed = closureSchema.safeParse(await request.json());
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }
    const { startDay, endDay } = parsed.data;

    const closure = await prisma.closure.create({ data: parsed.data });
    const { count: removed } = await prisma.courseSession.deleteMany({
      where: {
        AND: [
          untouchedFutureSessions(),
          {
            date: {
              gte: centerDateTime(startDay, "00:00"),
              lte: centerDateTime(endDay, "23:59"),
            },
          },
        ],
      },
    });
    // Sessions already prepared (substitute, content...) are left to the office.
    const kept = await prisma.courseSession.count({
      where: {
        status: { not: "CANCELLED" },
        date: {
          gte: centerDateTime(startDay, "00:00"),
          lte: centerDateTime(endDay, "23:59"),
        },
      },
    });

    return NextResponse.json({ ...closure, removed, kept }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
