import type { Prisma } from "@prisma/client";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { activeAdminIds, dayParam, notify } from "@/lib/notify";

/** The association answers within 30 days (privacy policy, GDPR art. 12). */
export const ERASURE_DELAY_DAYS = 30;
/** The office is warned when fewer days than this are left. */
export const ERASURE_WARNING_DAYS = 7;

export class ErasureError extends Error {}

/** A parent asks for their child's account to be erased. */
export async function requestErasure(studentId: string, parentId: string) {
  const child = await prisma.user.findFirst({
    where: { id: studentId, role: "STUDENT", parentId },
    select: { firstName: true, lastName: true },
  });
  if (!child) throw new ErasureError("not_found");
  const pending = await prisma.erasureRequest.count({ where: { studentId, status: "PENDING" } });
  if (pending > 0) throw new ErasureError("already_requested");

  const dueAt = new Date(Date.now() + ERASURE_DELAY_DAYS * 86400000);
  const request = await prisma.erasureRequest.create({
    data: { studentId, requestedById: parentId, dueAt },
  });
  await notify(await activeAdminIds(), {
    type: "ERASURE_REQUESTED",
    params: { name: `${child.firstName} ${child.lastName}`, date: dayParam(dueAt) },
    link: "/dashboard/registrations",
    key: `erasure:${request.id}`,
  });
  return request;
}

type Person = { id: string; email: string; firstName: string; lastName: string };

/** What no one can use any more: an unknown password, an address that cannot exist. */
async function lockedIdentity(person: Person) {
  return {
    email: `erased-${person.id}@erased.invalid`,
    // A password nobody knows, so the account can never be used again.
    password: await bcrypt.hash(randomBytes(32).toString("hex"), 10),
    sessionVersion: { increment: 1 },
    firstName: "Anonyme",
    lastName: `#${person.id.slice(-6)}`,
    phone: null,
    birthDate: null,
    active: false,
    registrationStatus: "ERASED",
    rejectionReason: null,
    gdprConsent: false,
    gdprConsentAt: null,
    consentVersion: null,
    notifyEmail: false,
    notifyPush: false,
  } satisfies Prisma.UserUpdateInput;
}

function emailKey(email: string) {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/**
 * The writes that anonymise a child: identity, email, password, birth date,
 * notifications and link to the family. Attendance and class history stay,
 * without a name, so totals do not change. Payments are accounting records:
 * they keep their notes and the child's and the payer's names, frozen.
 * Shared by the erasure on request (046) and after 3 years (047).
 */
export async function studentAnonymisation(
  student: Person & { parentId: string | null; parent: { firstName: string; lastName: string } | null }
) {
  const { id, parentId, parent } = student;
  return [
    prisma.user.update({
      where: { id },
      data: { ...(await lockedIdentity(student)), parentId: null },
    }),
    // Names frozen only where not already frozen; notes are kept too.
    prisma.payment.updateMany({
      where: { studentId: id, studentName: null },
      data: {
        studentName: `${student.firstName} ${student.lastName}`,
        payerName: parent ? `${parent.firstName} ${parent.lastName}` : null,
      },
    }),
    prisma.notification.deleteMany({
      where: {
        OR: [
          { userId: id },
          { link: { contains: id } },
          { dedupeKey: { contains: id } },
          // Approval messages list the children's first names.
          ...(parentId ? [{ userId: parentId, type: "REGISTRATION_APPROVED" }] : []),
        ],
      },
    }),
    prisma.rateLimit.deleteMany({ where: { key: { endsWith: emailKey(student.email) } } }),
    prisma.pushDevice.deleteMany({ where: { userId: id } }),
    // Comments written about the child (020).
    prisma.studentAppraisal.deleteMany({ where: { studentId: id } }),
  ];
}

/** The writes that anonymise a parent whose children have all left (047). */
export async function parentAnonymisation(parent: Person) {
  return [
    prisma.user.update({ where: { id: parent.id }, data: await lockedIdentity(parent) }),
    prisma.notification.deleteMany({ where: { userId: parent.id } }),
    prisma.rateLimit.deleteMany({ where: { key: { endsWith: emailKey(parent.email) } } }),
    prisma.pushDevice.deleteMany({ where: { userId: parent.id } }),
  ];
}

/** Erases a child at their parent's request (046). */
export async function eraseStudent(requestId: string, adminId: string) {
  const request = await prisma.erasureRequest.findUnique({
    where: { id: requestId },
    include: {
      student: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          parentId: true,
          parent: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!request) throw new ErasureError("not_found");
  if (request.status !== "PENDING") throw new ErasureError("already_done");
  const { parentId } = request.student;

  await prisma.$transaction([
    ...(await studentAnonymisation(request.student)),
    // The request and its reminders (erasure:, erasure-soon:, erasure-late:).
    prisma.notification.deleteMany({ where: { dedupeKey: { contains: requestId } } }),
    prisma.erasureRequest.update({
      where: { id: requestId },
      data: {
        status: "DONE",
        processedAt: new Date(),
        processedById: adminId,
        requestedById: null,
      },
    }),
  ]);

  if (parentId) {
    await notify([parentId], { type: "ERASURE_DONE", key: `erasure-done:${requestId}` });
  }
}
