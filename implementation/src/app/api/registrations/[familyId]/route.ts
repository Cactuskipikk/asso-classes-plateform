import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/notify";
import {
  badRequest,
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { reviewRegistrationSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ familyId: string }> };

/** Approves a family, with a class for each child, or turns it down. */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { familyId } = await params;
    const body = await request.json();
    const parsed = reviewRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }
    const review = parsed.data;

    let reviewed: Array<{ id: string; role: string }> = [];
    const error = await prisma.$transaction(async (tx) => {
      // Locks the family, so that two administrators cannot both review it.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${familyId} FOR UPDATE`;

      const pending = await tx.user.findMany({
        where: {
          registrationStatus: "PENDING",
          OR: [{ id: familyId, role: "PARENT" }, { parentId: familyId }],
        },
        select: { id: true, role: true },
      });
      if (pending.length === 0) return "already_reviewed";
      reviewed = pending;

      if (review.decision === "REJECT") {
        await tx.user.updateMany({
          where: { id: { in: pending.map((p) => p.id) } },
          data: {
            registrationStatus: "REJECTED",
            rejectionReason: review.reason,
          },
        });
        return null;
      }

      const classByChild = new Map(
        review.children.map((c) => [c.id, c.classId])
      );
      const childIds = pending
        .filter((p) => p.role === "STUDENT")
        .map((p) => p.id);
      if (childIds.some((id) => !classByChild.has(id))) return "class_missing";

      const classIds = Array.from(
        new Set(childIds.map((id) => classByChild.get(id)!))
      );
      const validClasses = await tx.class.count({
        where: {
          id: { in: classIds },
          active: true,
          schoolYear: { active: true },
        },
      });
      if (validClasses !== classIds.length) return "class_missing";

      for (const { id } of pending) {
        await tx.user.update({
          where: { id },
          data: {
            active: true,
            registrationStatus: "APPROVED",
            classId: classByChild.get(id),
          },
        });
      }
      return null;
    });

    if (error === "already_reviewed") {
      return NextResponse.json(
        { error: "Registration already reviewed", code: error },
        { status: 409 }
      );
    }
    if (error) return badRequest("Each child needs an active class");

    // The parent is told about every child: also when only one was added.
    const key = `review:${reviewed.map((r) => r.id).sort().join(",")}`;
    if (review.decision === "APPROVE") {
      const children = await prisma.user.findMany({
        where: { id: { in: reviewed.map((r) => r.id) }, role: "STUDENT" },
        select: { firstName: true },
      });
      await notify([familyId, ...reviewed.map((r) => r.id)], {
        type: "REGISTRATION_APPROVED",
        params: { names: children.map((c) => c.firstName).join(", ") },
        link: "/dashboard",
        key,
      });
    } else {
      await notify([familyId], {
        type: "REGISTRATION_REJECTED",
        params: { reason: review.reason },
        key,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError(error);
  }
}
