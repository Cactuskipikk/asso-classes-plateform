import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/lib/auth";
import { visibleStudentsWhere } from "@/lib/access";
import { countedCoursesIn, withCourseGoal } from "@/lib/course-goal";
import { prisma } from "@/lib/prisma";
import { isClassArchived, viewedYear, yearClosed } from "@/lib/school-year";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { childProfileSchema, updateStudentSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { id } = await params;

    const isTeacher = session.user.role === "TEACHER";
    const year = viewedYear(session.user, new URL(request.url).searchParams);
    const student = await prisma.user.findFirst({
      where: { AND: [{ id }, visibleStudentsWhere(session.user)] },
      include: {
        parent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        class: {
          include: {
            discipline: true,
            schoolYear: true,
          },
        },
        payments: !isTeacher && {
          where: { schoolYear: year },
          orderBy: { date: "desc" },
          include: { schoolYear: true },
        },
        progressItems: {
          where: { schoolYear: year },
          orderBy: { order: "asc" },
          include: { schoolYear: true },
        },
        _count: { select: { attendances: { where: countedCoursesIn(year) } } },
        courseRewards: { where: { schoolYear: year }, select: { givenAt: true } },
        attendances: {
          where: { courseSession: { courseSchedule: { schoolYear: year } } },
          orderBy: { createdAt: "desc" },
          include: {
            courseSession: {
              include: {
                courseSchedule: {
                  include: {
                    class: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!student) {
      return session.user.role === "ADMIN"
        ? notFound("Student not found")
        : forbidden();
    }

    return NextResponse.json(withCourseGoal(student));
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const isParent = session.user.role === "PARENT";
    if (!requireRoles(session.user.role, ["ADMIN", "PARENT"])) return forbidden();

    const { id } = await params;
    const body = await request.json();
    // A parent only changes their own child's personal details.
    const parsed = (isParent ? childProfileSchema : updateStudentSchema).safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const existing = await prisma.user.findFirst({
      where: {
        id,
        role: "STUDENT",
        ...(isParent
          ? { parentId: session.user.id, registrationStatus: { not: "REJECTED" } }
          : {}),
      },
    });
    if (!existing) return isParent ? forbidden() : notFound("Student not found");
    if (!isParent && existing.registrationStatus !== "APPROVED") {
      return badRequest("This registration must be reviewed first");
    }

    const data: { classId?: string | null; email?: string; password?: string } = parsed.data;
    if (data.classId && (await isClassArchived(data.classId))) return yearClosed();
    if (data.email && data.email !== existing.email) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: data.email },
      });
      if (emailTaken) {
        return badRequest("A user with this email already exists");
      }
    }

    const updateData: Record<string, unknown> = { ...data };
    if (data.password) {
      updateData.password = await bcrypt.hash(data.password, 10);
      updateData.sessionVersion = { increment: 1 };
    } else {
      delete updateData.password;
    }

    const student = await prisma.user.update({
      where: { id },
      data: updateData,
      include: {
        parent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
          },
        },
        class: { include: { discipline: true } },
      },
    });

    return NextResponse.json(student);
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;

    const existing = await prisma.user.findFirst({
      where: { id, role: "STUDENT" },
    });
    if (!existing) return notFound("Student not found");

    const student = await prisma.user.update({
      where: { id },
      data: { active: false },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        active: true,
      },
    });

    return NextResponse.json(student);
  } catch (error) {
    return serverError(error);
  }
}
