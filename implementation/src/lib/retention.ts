import type { Prisma } from "@prisma/client";
import { centerDateKey, shiftDay } from "@/lib/center-time";
import { parentAnonymisation, studentAnonymisation } from "@/lib/erasure";
import { activeAdminIds, notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

/**
 * Archives are kept 3 years after the closure of their year, then
 * anonymised (§7.2, 047, Q16): the people who have not come back since lose
 * their identity as with an erasure (046), and the free texts of the year
 * are emptied. Attendance stays without names, so old totals do not change;
 * payments stay, names frozen (accounting records, Q14).
 */
export const RETENTION_YEARS = 3;
/** The office is warned this many days before. */
export const RETENTION_WARNING_DAYS = 30;

/** The first day a year closed on `closedAt` may be anonymised. */
export function retentionDay(closedAt: Date) {
  const [y, m, d] = centerDateKey(closedAt).split("-").map(Number);
  // A closure on 29 February is kept until 1 March.
  const date = new Date(Date.UTC(y + RETENTION_YEARS, m - 1, d));
  return date.toISOString().slice(0, 10);
}

/** Years still within their retention on `day`: the active one, prepared ones, recently closed. */
async function keptYearIds(day: string) {
  const years = await prisma.schoolYear.findMany({ select: { id: true, closedAt: true } });
  return years.filter((y) => !y.closedAt || retentionDay(y.closedAt) > day).map((y) => y.id);
}

const linkedTo = (ids: string[]): Prisma.UserWhereInput[] => {
  const year = { schoolYearId: { in: ids } };
  return [
    { class: year },
    { studentYears: { some: year } },
    { attendances: { some: { courseSession: { courseSchedule: year } } } },
    { payments: { some: year } },
    { progressItems: { some: year } },
    { appraisals: { some: year } },
    { reEnrollments: { some: year } },
  ];
};

const personSelect = { id: true, email: true, firstName: true, lastName: true } as const;

/** Who and what the anonymisation of a year would touch. Changes nothing. */
export async function retentionPlan(schoolYearId: string, day = centerDateKey(new Date())) {
  const year = await prisma.schoolYear.findUniqueOrThrow({ where: { id: schoolYearId } });
  const kept = await keptYearIds(day);

  // Students of that year who have no link to a year still kept.
  const students = await prisma.user.findMany({
    where: {
      role: "STUDENT",
      registrationStatus: { not: "ERASED" },
      AND: [{ OR: linkedTo([schoolYearId]) }, { NOT: { OR: linkedTo(kept) } }],
    },
    select: {
      ...personSelect,
      parentId: true,
      parent: { select: { firstName: true, lastName: true } },
    },
  });
  const leaving = new Set(students.map((s) => s.id));

  // Their parents, once no other child is left with them. An administrator
  // or a teacher keeps their account.
  const parentIds = Array.from(new Set(students.flatMap((s) => (s.parentId ? [s.parentId] : []))));
  const parents = (
    await prisma.user.findMany({
      where: { id: { in: parentIds }, role: "PARENT", isAdmin: false },
      select: { ...personSelect, children: { select: { id: true } } },
    })
  ).filter((p) => p.children.every((c) => leaving.has(c.id)));

  const inYear = { courseSchedule: { schoolYearId } };
  const [sessionTexts, meetingNotes, progressItems, appraisals] = await Promise.all([
    prisma.courseSession.count({
      where: {
        ...inYear,
        OR: [{ content: { not: null } }, { homework: { not: null } }, { cancelReason: { not: null } }],
      },
    }),
    prisma.boardMeeting.count({ where: { schoolYearId, notes: { not: null } } }),
    prisma.progressItem.count({ where: { schoolYearId } }),
    prisma.studentAppraisal.count({ where: { schoolYearId } }),
  ]);

  return {
    year: { id: year.id, name: year.name, closedAt: year.closedAt, purgedAt: year.purgedAt },
    dueOn: year.closedAt ? retentionDay(year.closedAt) : null,
    students,
    parents: parents.map((p) => ({ id: p.id, email: p.email, firstName: p.firstName, lastName: p.lastName })),
    sessionTexts,
    meetingNotes,
    progressItems,
    appraisals,
  };
}

export type RetentionPlan = Awaited<ReturnType<typeof retentionPlan>>;

/** The plan as figures, for the screen: no names. */
export function planSummary(plan: RetentionPlan) {
  return {
    year: plan.year,
    dueOn: plan.dueOn,
    students: plan.students.length,
    parents: plan.parents.length,
    sessionTexts: plan.sessionTexts,
    meetingNotes: plan.meetingNotes,
    progressItems: plan.progressItems,
    appraisals: plan.appraisals,
  };
}

/** Anonymises a year whose retention is over. Running it again does nothing more. */
export async function purgeYear(schoolYearId: string, day = centerDateKey(new Date())) {
  const plan = await retentionPlan(schoolYearId, day);
  if (!plan.dueOn || plan.dueOn > day) throw new Error(`Year ${schoolYearId} is still kept`);
  if (plan.year.purgedAt) return planSummary(plan);

  // One person at a time: after a failure, the next run goes on with those
  // not yet anonymised.
  for (const student of plan.students) {
    await prisma.$transaction(await studentAnonymisation(student));
  }
  for (const parent of plan.parents) {
    await prisma.$transaction(await parentAnonymisation(parent));
  }
  await prisma.$transaction([
    prisma.courseSession.updateMany({
      where: { courseSchedule: { schoolYearId } },
      data: { content: null, homework: null, cancelReason: null },
    }),
    prisma.boardMeeting.updateMany({ where: { schoolYearId }, data: { notes: null } }),
    prisma.progressItem.deleteMany({ where: { schoolYearId } }),
    prisma.studentAppraisal.deleteMany({ where: { schoolYearId } }),
    prisma.schoolYear.update({ where: { id: schoolYearId }, data: { purgedAt: new Date() } }),
  ]);
  return planSummary(plan);
}

/**
 * The daily task: warns the office 30 days before, then anonymises each
 * year whose 3 years are over.
 */
export async function checkArchives(day: string) {
  const years = await prisma.schoolYear.findMany({
    where: { closedAt: { not: null }, purgedAt: null },
    select: { id: true, name: true, closedAt: true },
  });
  const admins = await activeAdminIds();
  let warned = 0;
  const purged: string[] = [];
  for (const year of years) {
    const due = retentionDay(year.closedAt!);
    if (due <= day) {
      const summary = await purgeYear(year.id, day);
      purged.push(year.name);
      await notify(admins, {
        type: "ARCHIVE_PURGED",
        params: { year: year.name, students: summary.students, parents: summary.parents },
        link: "/dashboard/settings",
        key: `archive-purged:${year.id}`,
      });
    } else if (shiftDay(due, -RETENTION_WARNING_DAYS) <= day) {
      warned += await notify(admins, {
        type: "ARCHIVE_PURGE_SOON",
        params: { year: year.name, date: due },
        link: "/dashboard/settings",
        key: `archive-soon:${year.id}`,
      });
    }
  }
  return { years: years.length, warned, purged };
}
