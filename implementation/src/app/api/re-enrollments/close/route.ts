import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { closeCampaign, ReEnrollmentError } from "@/lib/re-enrollment";
import { forbidden, serverError, unauthorized } from "@/lib/api-utils";

/** Ends the campaign: children without an answer leave their class. */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (session.user.role !== "ADMIN") return forbidden();
    return NextResponse.json(await closeCampaign());
  } catch (error) {
    if (error instanceof ReEnrollmentError) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    return serverError(error);
  }
}
