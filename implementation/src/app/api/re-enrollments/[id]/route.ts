import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { answer, approve, ReEnrollmentError } from "@/lib/re-enrollment";
import { badRequest, forbidden, serverError, unauthorized } from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

const parentAnswer = z.object({ confirm: z.boolean() });
const officeReview = z.object({ classId: z.string().min(1) });

/** A parent answers for a child; the office places a confirmed child in a class. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const { id } = await params;
    const body = await request.json();

    if (session.user.role === "PARENT") {
      const parsed = parentAnswer.safeParse(body);
      if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
      return NextResponse.json(await answer(id, session.user.id, parsed.data.confirm));
    }
    if (session.user.role === "ADMIN") {
      const parsed = officeReview.safeParse(body);
      if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
      return NextResponse.json(await approve(id, parsed.data.classId));
    }
    return forbidden();
  } catch (error) {
    if (error instanceof ReEnrollmentError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return serverError(error);
  }
}
