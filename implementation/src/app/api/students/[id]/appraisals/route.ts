import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canAccessStudent } from "@/lib/access";
import { appraisalSelect } from "@/lib/appraisals";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  getActiveSchoolYearId,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { appraisalSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * The general appraisals of a student, newest first (020). Teachers and the
 * office see the history; the family sees the last one only (Q6).
 */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { id } = await params;
    if (!(await canAccessStudent(session.user, id))) return forbidden();

    const staff = requireRoles(session.user.role, ["ADMIN", "TEACHER"]);
    const appraisals = await prisma.studentAppraisal.findMany({
      where: { studentId: id },
      select: appraisalSelect,
      orderBy: { createdAt: "desc" },
      take: staff ? 50 : 1,
    });
    return NextResponse.json(appraisals);
  } catch (error) {
    return serverError(error);
  }
}

/** A new appraisal: the earlier ones stay as its history. */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN", "TEACHER"])) return forbidden();

    const { id } = await params;
    if (!(await canAccessStudent(session.user, id))) return forbidden();

    const parsed = appraisalSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());

    const student = await prisma.user.findFirst({ where: { id, role: "STUDENT", active: true } });
    if (!student) return badRequest("Student not found");
    const schoolYearId = await getActiveSchoolYearId();
    if (!schoolYearId) return badRequest("No active school year found");

    const appraisal = await prisma.studentAppraisal.create({
      data: { ...parsed.data, studentId: id, authorId: session.user.id, schoolYearId },
      select: appraisalSelect,
    });
    return NextResponse.json(appraisal, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
