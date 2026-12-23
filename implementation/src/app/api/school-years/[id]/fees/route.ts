import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isYearClosed, yearClosed } from "@/lib/school-year";
import { yearFeesSchema } from "@/lib/validations";
import { badRequest, forbidden, notFound, serverError, unauthorized } from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

/** How the year's fees are paid: rhythm, normal amount, months due (022). */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const { id } = await params;
    if (!(await prisma.schoolYear.count({ where: { id } }))) return notFound("School year not found");
    if (await isYearClosed(id)) return yearClosed();

    const parsed = yearFeesSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());

    const year = await prisma.schoolYear.update({
      where: { id },
      data: parsed.data,
      select: { id: true, feeRhythm: true, feeAmount: true, feeMonths: true },
    });
    return NextResponse.json(year);
  } catch (error) {
    return serverError(error);
  }
}
