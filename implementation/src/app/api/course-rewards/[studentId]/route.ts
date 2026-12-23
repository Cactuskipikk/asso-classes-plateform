import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { cancelReward, RewardError } from "@/lib/course-goal";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";

type RouteParams = { params: Promise<{ studentId: string }> };

/** Undoes a reward marked as handed over by mistake. */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    await cancelReward((await params).studentId);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof RewardError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return serverError(error);
  }
}
