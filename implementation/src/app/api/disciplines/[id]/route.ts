import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { disciplineUsage, inUse, isUsed, nameTaken } from "@/lib/usage";
import {
  badRequest,
  forbidden,
  notFound,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";
import { disciplineSchema } from "@/lib/validations";

type RouteParams = { params: Promise<{ id: string }> };

/** Renames a discipline: its classes follow, archived ones included. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const parsed = disciplineSchema.safeParse(await request.json());
    if (!parsed.success) return badRequest("Validation failed", parsed.error.flatten());

    const existing = await prisma.discipline.findUnique({ where: { id } });
    if (!existing) return notFound("Discipline not found");
    if (parsed.data.name !== existing.name) {
      const taken = await prisma.discipline.findUnique({ where: { name: parsed.data.name } });
      if (taken) return nameTaken();
    }

    const discipline = await prisma.discipline.update({ where: { id }, data: parsed.data });
    return NextResponse.json(discipline);
  } catch (error) {
    return serverError(error);
  }
}

/** Only a discipline no class has ever used can be deleted. */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const { id } = await params;
    const existing = await prisma.discipline.findUnique({ where: { id } });
    if (!existing) return notFound("Discipline not found");
    const usage = await disciplineUsage(id);
    if (isUsed(usage)) return inUse(usage);

    await prisma.discipline.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError(error);
  }
}
