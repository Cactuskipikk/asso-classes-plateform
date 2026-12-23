import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  forbidden,
  requireRoles,
  serverError,
  unauthorized,
} from "@/lib/api-utils";

/** Families with at least one person waiting for approval, oldest first. */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) return unauthorized();
    if (!requireRoles(session.user.role, ["ADMIN"])) return forbidden();

    const families = await prisma.user.findMany({
      where: {
        role: "PARENT",
        OR: [
          { registrationStatus: "PENDING" },
          { children: { some: { registrationStatus: "PENDING" } } },
        ],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        createdAt: true,
        children: {
          where: { registrationStatus: "PENDING" },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            gender: true,
            birthDate: true,
          },
          orderBy: { birthDate: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(families);
  } catch (error) {
    return serverError(error);
  }
}
