import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { badRequest, forbidden, requireRoles, serverError, unauthorized } from "@/lib/api-utils";
import { ErasureError, eraseStudent } from "@/lib/erasure";

type RouteParams = { params: Promise<{ id: string }> };

/** Erases the child now. Irreversible: the request must say so. */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const body = await request.json();
    if (body?.confirm !== true) return badRequest("Confirmation required");

    const { id } = await params;
    await eraseStudent(id, session.user.id);
    return NextResponse.json({ status: "DONE" });
  } catch (error) {
    if (error instanceof ErasureError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.message === "not_found" ? 404 : 409 }
      );
    }
    return serverError(error);
  }
}
