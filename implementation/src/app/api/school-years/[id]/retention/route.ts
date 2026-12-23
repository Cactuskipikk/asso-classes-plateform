import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { planSummary, retentionPlan } from "@/lib/retention";
import { forbidden, notFound, serverError, unauthorized } from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

/** Simulation: what the anonymisation of this year will touch, without doing it (047). */
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const { id } = await params;
    if (!(await prisma.schoolYear.count({ where: { id } }))) return notFound("School year not found");
    return NextResponse.json(planSummary(await retentionPlan(id)));
  } catch (error) {
    return serverError(error);
  }
}
