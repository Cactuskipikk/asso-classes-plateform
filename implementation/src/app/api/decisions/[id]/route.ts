import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { reviewBoardDecisionSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

/**
 * Records, corrects or undoes the review of a decision. A review stays
 * possible once the year is closed: a decision taken in June is due in
 * September, and the review is a later fact, not a change to the past year.
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const parsed = reviewBoardDecisionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const existing = await prisma.boardDecision.findUnique({ where: { id } });
    if (!existing) return notFound("Decision not found");

    const review = parsed.data;
    const decision = await prisma.boardDecision.update({
      where: { id },
      data: {
        applied: review.applied,
        notAppliedReason: review.applied === false ? review.notAppliedReason : null,
        reviewedAt: review.applied === null ? null : new Date(),
      },
    });

    return NextResponse.json(decision);
  } catch (error) {
    return serverError(error);
  }
}
