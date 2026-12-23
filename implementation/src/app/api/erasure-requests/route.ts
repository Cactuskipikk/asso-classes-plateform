import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";

/** Requests to handle, nearest deadline first, then the last ones handled. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const [pending, done] = await Promise.all([
      prisma.erasureRequest.findMany({
        where: { status: "PENDING" },
        include: {
          student: { select: { id: true, firstName: true, lastName: true } },
          requestedBy: { select: { firstName: true, lastName: true } },
        },
        orderBy: { dueAt: "asc" },
      }),
      prisma.erasureRequest.findMany({
        where: { status: "DONE" },
        select: { id: true, requestedAt: true, processedAt: true },
        orderBy: { processedAt: "desc" },
        take: 20,
      }),
    ]);
    return NextResponse.json({ pending, done });
  } catch (error) {
    return serverError(error);
  }
}
