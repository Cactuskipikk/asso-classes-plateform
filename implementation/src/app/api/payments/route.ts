import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { viewedYear } from "@/lib/school-year";
import {
  badRequest,
  forbidden,
  getActiveSchoolYearId,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { paymentValues } from "@/lib/payments";
import { paymentSchema } from "@/lib/validations";

/** An erased child's payment shows the name frozen at erasure. */
function withFrozenName<T extends { studentName: string | null; student: object }>(payment: T) {
  if (!payment.studentName) return payment;
  return { ...payment, student: { ...payment.student, firstName: payment.studentName, lastName: "" } };
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const studentId = searchParams.get("studentId");
    const type = searchParams.get("type");

    const where: Record<string, unknown> = {};

    if (studentId) where.studentId = studentId;
    where.schoolYear = viewedYear(session.user, searchParams);
    if (type) where.type = type;

    if (session.user.role === "PARENT") {
      where.student = { parentId: session.user.id };
    } else if (session.user.role === "STUDENT") {
      where.studentId = session.user.id;
    } else if (session.user.role === "TEACHER") {
      return forbidden();
    } else if (session.user.role !== "ADMIN") {
      return forbidden();
    }

    const payments = await prisma.payment.findMany({
      where,
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        schoolYear: true,
      },
      orderBy: { date: "desc" },
    });

    return NextResponse.json(payments.map(withFrozenName));
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const data = parsed.data;
    const schoolYearId = await getActiveSchoolYearId();
    if (!schoolYearId) {
      return badRequest("No active school year found");
    }

    const student = await prisma.user.findFirst({
      where: { id: data.studentId, role: "STUDENT", active: true },
    });
    if (!student) {
      return badRequest("Student not found");
    }

    const values = await paymentValues(data, schoolYearId);
    if (!values) return badRequest("Amount must be greater than zero");

    const payment = await prisma.payment.create({
      data: {
        studentId: data.studentId,
        ...values,
        date: data.date,
        notes: data.notes,
        schoolYearId,
      },
      include: {
        student: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
        schoolYear: true,
      },
    });

    return NextResponse.json(payment, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
