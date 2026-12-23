import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import {
  courseStudentsWhere,
  substitutionsWhere,
  visibleStudentsWhere,
} from "@/lib/access";
import { countedCoursesIn, withCourseGoal } from "@/lib/course-goal";
import { prisma } from "@/lib/prisma";
import { yearFees } from "@/lib/fees";
import { matchesSearch } from "@/lib/search";
import { viewedYear, viewedYearId } from "@/lib/school-year";
import { activeAdminIds, notify } from "@/lib/notify";
import {
  badRequest,
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { createStudentSchema } from "@/lib/validations";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const classId = searchParams.get("classId");
    const search = searchParams.get("search");

    const { role } = session.user;
    if (!requireRoles(role, ["ADMIN", "TEACHER", "PARENT"])) return forbidden();
    const year = viewedYear(session.user, searchParams);

    // "My children" also lists the children waiting for approval.
    const withPending = role === "PARENT" && searchParams.get("withPending") === "1";
    const where: Prisma.UserWhereInput = {
      AND: withPending
        ? [
            { role: "STUDENT", parentId: session.user.id },
            { OR: [{ active: true }, { registrationStatus: "PENDING" }] },
          ]
        : [{ active: true }, visibleStudentsWhere(session.user)],
    };
    if (classId) where.classId = classId;

    // A course's register: its class, or everyone for a collective course.
    const courseId = searchParams.get("courseId");
    if (courseId && role !== "PARENT") {
      const course = await prisma.courseSchedule.findFirst({
        where: {
          id: courseId,
          ...(role === "TEACHER"
            ? {
                OR: [
                  { teacherId: session.user.id },
                  { sessions: { some: substitutionsWhere(session.user.id) } },
                ],
              }
            : {}),
        },
        select: { classId: true, isCollective: true, schoolYearId: true },
      });
      if (!course) return forbidden();
      (where.AND as Prisma.UserWhereInput[]).push(courseStudentsWhere(course));
    }


    const students = await prisma.user.findMany({
      where,
      include: {
        parent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            // Teachers may need to call the family.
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
        // The course counter starts again each year.
        _count: { select: { attendances: { where: countedCoursesIn(year) } } },
        courseRewards: { where: { schoolYear: year }, select: { givenAt: true } },
        // Their class in a closed year, for the office's history.
        studentYears: role === "ADMIN" && {
          where: { schoolYear: year },
          select: { class: { select: { id: true, name: true } } },
        },
        payments: role !== "TEACHER" && {
          where: { schoolYear: year },
          select: { date: true, amount: true, type: true },
          orderBy: { date: "desc" },
          take: 12,
        },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });

    // Without case or accents, names in any order (056): about 130 students,
    // filtered here rather than with a database extension.
    const found = search
      ? students.filter((s) => matchesSearch([s.firstName, s.lastName, s.email], search))
      : students;
    // The office sees each student's fees, from the single calculation (022).
    const yearId = role === "ADMIN" ? await viewedYearId(searchParams) : null;
    const fees = yearId ? await yearFees(yearId) : null;
    const feeStatus = new Map(fees?.students.map((row) => [row.studentId, row.status]));
    return NextResponse.json(
      found.map((s) => ({
        ...withCourseGoal(s),
        ...(role === "ADMIN" ? { feeStatus: feeStatus.get(s.id) ?? null } : {}),
      }))
    );
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();

    const { role } = session.user;
    if (!requireRoles(role, ["ADMIN", "PARENT"])) {
      return forbidden();
    }

    const body = await request.json();
    const parsed = createStudentSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const data = parsed.data;
    const parentId =
      role === "PARENT" ? session.user.id : data.parentId || undefined;

    const existing = await prisma.user.findFirst({
      where: { email: { equals: data.email, mode: "insensitive" } },
    });
    if (existing) {
      return badRequest("A user with this email already exists");
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const student = await prisma.user.create({
      data: {
        email: data.email,
        password: hashedPassword,
        firstName: data.firstName,
        lastName: data.lastName,
        role: "STUDENT",
        gender: data.gender,
        birthDate: data.birthDate,
        parentId: parentId ?? undefined,
        // A parent's request waits for an administrator, who picks the class.
        ...(role === "PARENT"
          ? { active: false, registrationStatus: "PENDING" }
          : { classId: data.classId }),
        gdprConsent: true,
        gdprConsentAt: new Date(),
      },
      include: {
        parent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        class: {
          include: {
            discipline: true,
          },
        },
      },
    });

    if (role === "PARENT") {
      await notify(await activeAdminIds(), {
        type: "REGISTRATION_SUBMITTED",
        params: { name: `${student.parent?.firstName} ${student.parent?.lastName}`, count: 1 },
        link: "/dashboard/registrations",
        key: `registration:${student.id}`,
      });
    }

    return NextResponse.json(student, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
