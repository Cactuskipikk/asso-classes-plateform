import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { yearFees } from "@/lib/fees";
import { viewedYearId } from "@/lib/school-year";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";

/** Fees of the year for the office: each student's situation and the reminder list (022). */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    const yearId = await viewedYearId(new URL(request.url).searchParams);
    const fees = yearId ? await yearFees(yearId) : null;
    return NextResponse.json(fees ?? { year: null, students: [], late: [] });
  } catch (error) {
    return serverError(error);
  }
}
