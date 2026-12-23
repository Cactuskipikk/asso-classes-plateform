import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { badRequest, serverError } from "@/lib/api-utils";
import { clientAddress, takeAttempt } from "@/lib/rate-limit";
import { activeAdminIds, notify } from "@/lib/notify";
import { PRIVACY_POLICY_VERSION, registerFamilySchema } from "@/lib/validations";

function emailTaken(emails: string[]) {
  return NextResponse.json(
    { error: "Email already used", code: "email_taken", emails },
    { status: 409 }
  );
}

/** Creates a parent and their children together, waiting for approval. */
export async function POST(request: NextRequest) {
  try {
    const address = clientAddress(request.headers);
    if (address && !(await takeAttempt("addressRegistration", address))) {
      return NextResponse.json(
        { error: "Too many attempts", code: "rate_limited" },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = registerFamilySchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Validation failed", parsed.error.flatten());
    }

    const { parent, children } = parsed.data;
    const emails = [parent.email, ...children.map((c) => c.email)];
    const repeated = emails.filter((e, i) => emails.indexOf(e) !== i);
    if (repeated.length > 0) return emailTaken(repeated);

    const hashes = await Promise.all(
      [parent, ...children].map((person) => bcrypt.hash(person.password, 10))
    );
    const registration = {
      active: false,
      registrationStatus: "PENDING",
      gdprConsent: true,
      gdprConsentAt: new Date(),
      consentVersion: PRIVACY_POLICY_VERSION,
    };

    let parentId = "";
    const taken = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findMany({
        where: {
          OR: emails.map((email) => ({
            email: { equals: email, mode: "insensitive" as const },
          })),
        },
        select: { id: true, email: true, registrationStatus: true },
      });
      const used = existing.filter((u) => u.registrationStatus !== "REJECTED");
      if (used.length > 0) return used.map((u) => u.email.toLowerCase());

      // A family that was turned down may apply again with the same emails.
      const rejected = existing.map((u) => u.id);
      await tx.user.deleteMany({
        where: { parentId: { in: rejected }, registrationStatus: "REJECTED" },
      });
      await tx.user.deleteMany({ where: { id: { in: rejected } } });

      ({ id: parentId } = await tx.user.create({
        data: {
          email: parent.email,
          password: hashes[0],
          firstName: parent.firstName,
          lastName: parent.lastName,
          phone: parent.phone,
          role: "PARENT",
          ...registration,
        },
        select: { id: true },
      }));
      await tx.user.createMany({
        data: children.map((child, i) => ({
          email: child.email,
          password: hashes[i + 1],
          firstName: child.firstName,
          lastName: child.lastName,
          gender: child.gender,
          birthDate: child.birthDate,
          role: "STUDENT",
          parentId,
          ...registration,
        })),
      });
      return [];
    });
    if (taken.length > 0) return emailTaken(taken);

    await notify(await activeAdminIds(), {
      type: "REGISTRATION_SUBMITTED",
      params: {
        name: `${parent.firstName} ${parent.lastName}`,
        count: children.length,
      },
      link: "/dashboard/registrations",
      key: `registration:${parentId}`,
    });

    return NextResponse.json({ status: "PENDING" }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      // Two identical registrations were sent at the same time.
      return emailTaken([]);
    }
    return serverError(error);
  }
}
