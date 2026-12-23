import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function getSession() {
  return auth();
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export function badRequest(message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status: 400 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function serverError(error: unknown) {
  // `request.json()` throws this on a malformed body: the client's mistake.
  if (error instanceof SyntaxError) return badRequest("Invalid JSON");
  console.error(error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export function requireRoles(role: string, allowed: string[]) {
  return allowed.includes(role);
}

export function timesOverlap(
  start1: string,
  end1: string,
  start2: string,
  end2: string
): boolean {
  return start1 < end2 && start2 < end1;
}

export async function getActiveSchoolYearId(): Promise<string | null> {
  const schoolYear = await prisma.schoolYear.findFirst({
    where: { active: true },
    select: { id: true },
  });
  return schoolYear?.id ?? null;
}
