import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  badRequest,
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { ClosureError, closeSchoolYear, closureSummary } from "@/lib/school-year";
import { closeSchoolYearSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

/** What closing the year will keep and remove. */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    return NextResponse.json(await closureSummary(id));
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const parsed = closeSchoolYearSchema.safeParse(await request.json());
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const { id } = await params;
    await closeSchoolYear(id, parsed.data);
    return NextResponse.json({ closed: id, active: parsed.data.nextYearId });
  } catch (error) {
    if (error instanceof ClosureError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return serverError(error);
  }
}
