import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { centerDateTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { isYearClosed, yearClosed } from "@/lib/school-year";
import { studentFeeSchema } from "@/lib/validations";
import {
  badRequest,
  forbidden,
  getActiveSchoolYearId,
  notFound,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

/** The office sets a student's rate for a year, and from when it is owed (022). */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const { id } = await params;

    const parsed = studentFeeSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    const data = parsed.data;

    if (!(await prisma.user.count({ where: { id, role: "STUDENT" } }))) {
      return notFound("Student not found");
    }
    const schoolYearId = data.schoolYearId ?? (await getActiveSchoolYearId());
    if (!schoolYearId) return badRequest("No active school year found");
    if (!(await prisma.schoolYear.count({ where: { id: schoolYearId } }))) {
      return notFound("School year not found");
    }
    if (await isYearClosed(schoolYearId)) return yearClosed();

    const values = {
      tariff: data.tariff,
      reducedAmount: data.tariff === "REDUCED" ? data.reducedAmount! : null,
      startDate: data.startDate ? centerDateTime(data.startDate, "00:00") : null,
    };
    const fee = await prisma.studentFee.upsert({
      where: { studentId_schoolYearId: { studentId: id, schoolYearId } },
      create: { studentId: id, schoolYearId, ...values },
      update: values,
    });
    return NextResponse.json(fee);
  } catch (error) {
    return serverError(error);
  }
}
