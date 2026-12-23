import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { openCampaign, ReEnrollmentError } from "@/lib/re-enrollment";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";

const STATUSES = ["PENDING", "CONFIRMED", "APPROVED", "DECLINED", "NO_ANSWER"] as const;

/**
 * The re-enrolment of the active year: every request for the office, the
 * family's own children for a parent.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const { role, id } = session.user;
    if (role !== "ADMIN" && role !== "PARENT") return forbidden();

    const year = await prisma.schoolYear.findFirst({ where: { active: true } });
    if (!year) return NextResponse.json({ year: null, requests: [], summary: null });

    const requests = await prisma.reEnrollment.findMany({
      where: {
        schoolYearId: year.id,
        ...(role === "PARENT" ? { student: { parentId: id } } : {}),
      },
      select: {
        id: true,
        status: true,
        answeredAt: true,
        reviewedAt: true,
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            birthDate: true,
            class: { select: { id: true, name: true, schoolYearId: true } },
            ...(role === "ADMIN"
              ? { parent: { select: { firstName: true, lastName: true, phone: true } } }
              : {}),
          },
        },
      },
      orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }],
    });

    const summary = Object.fromEntries(
      STATUSES.map((s) => [s, requests.filter((r) => r.status === s).length])
    );
    return NextResponse.json({
      year: { id: year.id, name: year.name },
      requests,
      summary: role === "ADMIN" ? summary : null,
    });
  } catch (error) {
    return serverError(error);
  }
}

/** Opens the campaign of the active year, or adds the children registered since. */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    return NextResponse.json(await openCampaign(), { status: 201 });
  } catch (error) {
    if (error instanceof ReEnrollmentError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return serverError(error);
  }
}
