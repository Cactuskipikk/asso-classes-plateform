import type { Prisma } from "@prisma/client";
import { centerDateKey, centerDateTime } from "@/lib/center-time";
import { activeAdminIds, notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";

/**
 * Fees (022, Q4). The office chooses for each year how fees are paid:
 * - MONTHLY: one period per month due;
 * - QUARTERLY: the months due split into 3 terms (Sept-Dec, Jan-Mar, Apr-June);
 * - YEARLY: one period for the whole year.
 * The normal amount is per period. The office gives a reduced rate, and its
 * amount, student by student; free students owe nothing.
 *
 * Payments of the year are added up and cover the periods due in order: a
 * period is paid once fully covered. A student is late when the oldest unpaid
 * period has been due for LATE_MONTHS months due (the month in progress counts).
 */
export const FEE_RHYTHMS = ["MONTHLY", "QUARTERLY", "YEARLY"] as const;
export type FeeRhythm = (typeof FEE_RHYTHMS)[number];
export const TARIFFS = ["NORMAL", "REDUCED", "FREE"] as const;
export type Tariff = (typeof TARIFFS)[number];
export const DEFAULT_FEE_MONTHS = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
export const LATE_MONTHS = 2;

/** A month at the centre, as "yyyy-MM". */
export type Month = string;

export function monthOf(date: Date): Month {
  return centerDateKey(date).slice(0, 7);
}

function nextMonth(month: Month): Month {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

type YearFees = {
  startDate: Date;
  endDate: Date;
  feeRhythm: string;
  feeMonths: number[];
};

/** The months due of the year, in order. */
export function feeMonthsOf(year: YearFees): Month[] {
  const due = new Set(year.feeMonths);
  const months: Month[] = [];
  const last = monthOf(year.endDate);
  for (let m = monthOf(year.startDate); m <= last; m = nextMonth(m)) {
    if (due.has(Number(m.slice(5)))) months.push(m);
  }
  return months;
}

/** The periods of the year, each one its months due. */
export function feePeriods(year: YearFees): Month[][] {
  const months = feeMonthsOf(year);
  if (year.feeRhythm === "YEARLY") return months.length ? [months] : [];
  if (year.feeRhythm !== "QUARTERLY") return months.map((m) => [m]);
  // 3 terms, the first ones one month longer when it does not divide.
  const size = Math.floor(months.length / 3);
  const longer = months.length % 3;
  const terms: Month[][] = [];
  let from = 0;
  for (let i = 0; i < 3; i += 1) {
    const length = size + (i < longer ? 1 : 0);
    if (length > 0) terms.push(months.slice(from, from + length));
    from += length;
  }
  return terms;
}

export type FeeStatus = "free" | "unset" | "upToDate" | "due" | "late";

export type FeeSituation = {
  /** Owed per period, null when no amount is set yet. */
  perPeriod: number | null;
  periodsDue: number;
  dueTotal: number;
  paid: number;
  amountDue: number;
  /** Months due since the oldest unpaid period, 0 when up to date. */
  monthsLate: number;
  /** First month of the oldest unpaid period. */
  lateSince: Month | null;
  status: FeeStatus;
};

const cents = (euros: number) => Math.round(euros * 100);

export function feeSituation(input: {
  periods: Month[][];
  months: Month[];
  tariff: string;
  perPeriod: number | null;
  /** First month the student owes. */
  startMonth: Month;
  paid: number;
  /** The month the situation is looked at. */
  today: Month;
}): FeeSituation {
  const { periods, months, tariff, startMonth, paid, today } = input;
  const perPeriod = tariff === "FREE" ? 0 : input.perPeriod;
  const due = periods.filter((p) => p[0] <= today && p[p.length - 1] >= startMonth);
  const base = { perPeriod, periodsDue: due.length, paid, monthsLate: 0, lateSince: null };
  if (tariff === "FREE") return { ...base, dueTotal: 0, amountDue: 0, status: "free" };
  if (perPeriod === null) return { ...base, dueTotal: 0, amountDue: 0, status: "unset" };

  const each = cents(perPeriod);
  let left = cents(paid);
  let unpaid: Month[] | undefined;
  for (const period of due) {
    if (left >= each) {
      left -= each;
    } else {
      unpaid = period;
      break;
    }
  }
  const dueTotal = (each * due.length) / 100;
  const amountDue = Math.max(each * due.length - cents(paid), 0) / 100;
  if (!unpaid || amountDue === 0) return { ...base, dueTotal, amountDue, status: "upToDate" };

  // A newcomer in the middle of a term is late from their first month only.
  const since = unpaid[0] > startMonth ? unpaid[0] : startMonth;
  const monthsLate = months.filter((m) => m >= since && m <= today).length;
  return {
    ...base,
    dueTotal,
    amountDue,
    monthsLate,
    lateSince: unpaid[0],
    status: monthsLate >= LATE_MONTHS ? "late" : "due",
  };
}

/** The students of a year: its classes, or its register once closed. */
export function yearStudentsWhere(year: { id: string; closedAt: Date | null }): Prisma.UserWhereInput {
  return year.closedAt
    ? { role: "STUDENT", studentYears: { some: { schoolYearId: year.id } } }
    : { role: "STUDENT", active: true, class: { schoolYearId: year.id } };
}

export type StudentFeeRow = FeeSituation & {
  studentId: string;
  firstName: string;
  lastName: string;
  className: string | null;
  tariff: Tariff;
  reducedAmount: number | null;
  /** First day owed, as "yyyy-MM-dd" at the centre. */
  startDate: string;
  parent: { firstName: string; lastName: string; phone: string | null; email: string } | null;
};

/**
 * The single calculation of fees (022), used by the dashboard, the payments
 * page, the students list and the daily alert (034).
 */
export async function yearFees(
  schoolYearId: string,
  options: { studentIds?: string[]; now?: Date } = {}
) {
  const year = await prisma.schoolYear.findUnique({ where: { id: schoolYearId } });
  if (!year) return null;
  const now = options.now ?? new Date();
  const today = monthOf(now < year.endDate ? now : year.endDate);
  const periods = feePeriods(year);
  const months = feeMonthsOf(year);

  const [students, fees, payments] = await Promise.all([
    prisma.user.findMany({
      where: {
        ...yearStudentsWhere(year),
        ...(options.studentIds ? { id: { in: options.studentIds } } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        createdAt: true,
        class: { select: { name: true } },
        parent: { select: { firstName: true, lastName: true, phone: true, email: true } },
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.studentFee.findMany({ where: { schoolYearId } }),
    prisma.payment.groupBy({
      by: ["studentId"],
      where: { schoolYearId },
      _sum: { amount: true },
    }),
  ]);
  const feeOf = new Map(fees.map((f) => [f.studentId, f]));
  const paidBy = new Map(payments.map((p) => [p.studentId, Number(p._sum.amount ?? 0)]));

  const rows: StudentFeeRow[] = students.map((student) => {
    const fee = feeOf.get(student.id);
    const tariff = (fee?.tariff ?? "NORMAL") as Tariff;
    // A newcomer during the year owes from registration, the others from its
    // start (an account made later, e.g. imported, is not a newcomer).
    const newcomer = student.createdAt > year.startDate && student.createdAt <= year.endDate;
    const start = fee?.startDate ?? (newcomer ? student.createdAt : year.startDate);
    const situation = feeSituation({
      periods,
      months,
      tariff,
      perPeriod: tariff === "REDUCED" ? (fee?.reducedAmount ?? null) : year.feeAmount,
      startMonth: monthOf(start),
      paid: paidBy.get(student.id) ?? 0,
      today,
    });
    return {
      studentId: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      className: student.class?.name ?? null,
      tariff,
      reducedAmount: fee?.reducedAmount ?? null,
      startDate: centerDateKey(start),
      parent: student.parent,
      ...situation,
    };
  });

  return {
    year: {
      id: year.id,
      name: year.name,
      closed: !!year.closedAt,
      feeRhythm: year.feeRhythm as FeeRhythm,
      feeAmount: year.feeAmount,
      feeMonths: year.feeMonths,
      periods: periods.map((p) => ({ from: p[0], to: p[p.length - 1] })),
    },
    students: rows,
    late: rows.filter((r) => r.status === "late"),
  };
}

/** The fees of the active year, or nothing when there is none. */
export async function activeYearFees(options: { studentIds?: string[]; now?: Date } = {}) {
  const year = await prisma.schoolYear.findFirst({ where: { active: true }, select: { id: true } });
  return year ? yearFees(year.id, options) : null;
}

/**
 * Daily (034): tells the office once about the students who have just become
 * late by 2 months due, in one message. A student is reported again only for
 * a new debt, after paying the one already reported.
 */
export async function checkUnpaidFees(day: string) {
  const fees = await activeYearFees({ now: centerDateTime(day, "12:00") });
  if (!fees) return { late: 0, reported: 0 };
  const known = await prisma.studentFee.findMany({
    where: { schoolYearId: fees.year.id, alertedFor: { not: null } },
    select: { studentId: true, alertedFor: true },
  });
  const reportedFor = new Map(known.map((f) => [f.studentId, f.alertedFor]));
  const fresh = fees.late.filter((row) => reportedFor.get(row.studentId) !== row.lateSince);
  if (fresh.length > 0) {
    const names = fresh.map((row) => `${row.firstName} ${row.lastName}`).join(", ");
    await notify(await activeAdminIds(), {
      type: "UNPAID_FEES",
      params: { count: fresh.length, names: names.length > 300 ? `${names.slice(0, 297)}...` : names },
      link: "/dashboard/payments#relance",
      key: `unpaid-fees:${day}`,
    });
    for (const row of fresh) {
      await prisma.studentFee.upsert({
        where: { studentId_schoolYearId: { studentId: row.studentId, schoolYearId: fees.year.id } },
        create: { studentId: row.studentId, schoolYearId: fees.year.id, alertedFor: row.lateSince },
        update: { alertedFor: row.lateSince },
      });
    }
  }
  return { late: fees.late.length, reported: fresh.length };
}
