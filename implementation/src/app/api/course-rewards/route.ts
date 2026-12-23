import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { giveReward, rewardList, RewardError } from "@/lib/course-goal";
import { badRequest, forbidden, serverError, unauthorized } from "@/lib/api-utils";

/** The students to reward this year, for the office. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    return NextResponse.json(await rewardList());
  } catch (error) {
    return serverError(error);
  }
}

const giveSchema = z.object({ studentId: z.string().min(1) });

/** The office has handed over the reward. */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const parsed = giveSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    const reward = await giveReward(parsed.data.studentId, session.user.id);
    return NextResponse.json(reward, { status: 201 });
  } catch (error) {
    if (error instanceof RewardError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return serverError(error);
  }
}
