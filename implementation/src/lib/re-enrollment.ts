import { prisma } from "@/lib/prisma";
import { notify } from "@/lib/notify";

/**
 * Yearly re-enrolment (026). In September the office opens a campaign for the
 * active year; each parent confirms or declines for each child. A confirmed
 * child goes through the same review as a registration (008): the office
 * picks a class. A declined child, and at the end of the campaign a child
 * without an answer, leaves their class; the account is kept.
 */
export type ReEnrollmentStatus = "PENDING" | "CONFIRMED" | "DECLINED" | "APPROVED" | "NO_ANSWER";

/** Students taken into a campaign: active accounts of approved families. */
const studentsToAsk = {
  role: "STUDENT",
  active: true,
  registrationStatus: "APPROVED",
  parentId: { not: null },
} as const;

export class ReEnrollmentError extends Error {
  constructor(readonly code: string, readonly status = 409) {
    super(code);
  }
}

async function activeYearOrThrow() {
  const year = await prisma.schoolYear.findFirst({ where: { active: true, closedAt: null } });
  if (!year) throw new ReEnrollmentError("no_active_year", 400);
  return year;
}

/** Takes the child out of a class of this year, if they are in one. */
async function leaveClass(studentId: string, schoolYearId: string) {
  await prisma.user.updateMany({
    where: { id: studentId, class: { schoolYearId } },
    data: { classId: null },
  });
}

/** Opens (or widens, for children added since) the campaign of the active year. */
export async function openCampaign() {
  const year = await activeYearOrThrow();
  const students = await prisma.user.findMany({
    where: { ...studentsToAsk, reEnrollments: { none: { schoolYearId: year.id } } },
    select: { id: true, parentId: true, firstName: true },
  });
  await prisma.reEnrollment.createMany({
    data: students.map((s) => ({ studentId: s.id, schoolYearId: year.id })),
    skipDuplicates: true,
  });
  const byParent = new Map<string, string[]>();
  for (const s of students) {
    byParent.set(s.parentId!, [...(byParent.get(s.parentId!) ?? []), s.firstName]);
  }
  for (const [parentId, names] of byParent) {
    await notify([parentId], {
      type: "REENROLLMENT_OPEN",
      params: { year: year.name, names: names.join(", ") },
      link: "/dashboard/children",
      key: `reenrollment:${year.id}:${parentId}:${names.length}`,
    });
  }
  return { year: year.name, added: students.length };
}

/** The parent's answer, which they may change until the office has decided. */
export async function answer(id: string, parentId: string, confirm: boolean) {
  const request = await prisma.reEnrollment.findUnique({
    where: { id },
    include: { student: { select: { parentId: true } }, schoolYear: true },
  });
  if (!request || request.student.parentId !== parentId) {
    throw new ReEnrollmentError("not_found", 404);
  }
  if (!request.schoolYear.active || request.schoolYear.closedAt) {
    throw new ReEnrollmentError("campaign_closed");
  }
  // A late answer, after the campaign was closed, is still welcome.
  if (!["PENDING", "CONFIRMED", "DECLINED", "NO_ANSWER"].includes(request.status)) {
    throw new ReEnrollmentError("already_reviewed");
  }
  const updated = await prisma.reEnrollment.update({
    where: { id },
    data: {
      status: confirm ? "CONFIRMED" : "DECLINED",
      answeredAt: new Date(),
      answeredById: parentId,
    },
  });
  if (!confirm) await leaveClass(request.studentId, request.schoolYearId);
  return updated;
}

/** The office places a confirmed child in a class of the year. */
export async function approve(id: string, classId: string) {
  const request = await prisma.reEnrollment.findUnique({ where: { id } });
  if (!request) throw new ReEnrollmentError("not_found", 404);
  if (request.status !== "CONFIRMED" && request.status !== "APPROVED") {
    throw new ReEnrollmentError("not_confirmed");
  }
  const cls = await prisma.class.findFirst({
    where: {
      id: classId,
      active: true,
      schoolYearId: request.schoolYearId,
      schoolYear: { active: true, closedAt: null },
    },
  });
  if (!cls) throw new ReEnrollmentError("class_missing", 400);

  const [updated, student] = await prisma.$transaction([
    prisma.reEnrollment.update({
      where: { id },
      data: { status: "APPROVED", reviewedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: request.studentId },
      data: { classId },
      select: { id: true, firstName: true, parentId: true },
    }),
  ]);
  await notify(student.parentId ? [student.parentId, student.id] : [student.id], {
    type: "REENROLLMENT_APPROVED",
    params: { name: student.firstName, className: cls.name },
    link: "/dashboard",
    key: `reenrollment-approved:${id}:${classId}`,
  });
  return updated;
}

/** Ends the campaign: children without an answer leave their class. */
export async function closeCampaign() {
  const year = await activeYearOrThrow();
  const silent = await prisma.reEnrollment.findMany({
    where: { schoolYearId: year.id, status: "PENDING" },
    select: { id: true, studentId: true },
  });
  for (const request of silent) await leaveClass(request.studentId, year.id);
  await prisma.reEnrollment.updateMany({
    where: { id: { in: silent.map((r) => r.id) } },
    data: { status: "NO_ANSWER", reviewedAt: new Date() },
  });
  return { noAnswer: silent.length };
}
