import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { setPassword } from "@/lib/password-reset";
import { prisma } from "@/lib/prisma";
import { childPasswordSchema } from "@/lib/validations";
import { badRequest, forbidden, serverError, unauthorized } from "@/lib/api-utils";

type RouteParams = { params: Promise<{ id: string }> };

/** A parent (or the office) chooses a new password for a child (053, 043). */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    const { role, id: me } = session.user;
    if (role !== "PARENT" && role !== "ADMIN") return forbidden();
    const { id } = await params;

    const child = await prisma.user.findFirst({
      where: {
        id,
        role: "STUDENT",
        registrationStatus: "APPROVED",
        ...(role === "PARENT" ? { parentId: me } : {}),
      },
      select: { id: true },
    });
    if (!child) return forbidden();

    const parsed = childPasswordSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());
    await setPassword(child.id, parsed.data.password);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
