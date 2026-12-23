import { Prisma } from "@prisma/client";
import { centerDateKey, centerDateTime, shiftDay } from "@/lib/center-time";
import { sendCourseReminders } from "@/lib/course-reminders";
import { dueDecisionsWhere } from "@/lib/decisions";
import { deliverPendingEmails } from "@/lib/email/deliver";
import { ERASURE_WARNING_DAYS } from "@/lib/erasure";
import { checkUnpaidFees } from "@/lib/fees";
import { activeAdminIds, dayParam, notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { checkArchives } from "@/lib/retention";

/**
 * The daily tasks. Each receives the day it runs for (at the centre) and
 * returns a short summary, kept in the JobRun register. A task must give
 * the same result when run twice: notifications use dedupe keys for that.
 */
export const JOBS = {
  /** Sign-in counters keep a coded address: forget it once expired. */
  "rate-limits": async () => {
    const { count } = await prisma.rateLimit.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
    // Expired "forgotten password" links too (053).
    const links = await prisma.passwordReset.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
    return { deleted: count, resetLinks: links.count };
  },

  /** Reminds the office of erasure requests close to, or past, their deadline. */
  "erasure-deadlines": async (day: string) => {
    const soon = centerDateTime(shiftDay(day, ERASURE_WARNING_DAYS), "23:59");
    const requests = await prisma.erasureRequest.findMany({
      where: { status: "PENDING", dueAt: { lte: soon } },
      include: { student: { select: { firstName: true, lastName: true } } },
    });
    const admins = await activeAdminIds();
    let reminded = 0;
    for (const request of requests) {
      const late = dayParam(request.dueAt) < day;
      reminded += await notify(admins, {
        type: late ? "ERASURE_OVERDUE" : "ERASURE_DUE_SOON",
        params: {
          name: `${request.student.firstName} ${request.student.lastName}`,
          date: dayParam(request.dueAt),
        },
        link: "/dashboard/registrations",
        key: `${late ? "erasure-late" : "erasure-soon"}:${request.id}`,
      });
    }
    return { requests: requests.length, reminded };
  },

  /** Tells the office once that a decision has reached its 3-month review. */
  "decision-reviews": async (day: string) => {
    const decisions = await prisma.boardDecision.findMany({
      where: dueDecisionsWhere(day),
      include: { boardMeeting: { select: { date: true } } },
    });
    const admins = await activeAdminIds();
    let reminded = 0;
    for (const decision of decisions) {
      reminded += await notify(admins, {
        type: "DECISION_REVIEW_DUE",
        params: {
          date: dayParam(decision.boardMeeting.date),
          description: decision.description.slice(0, 200),
        },
        link: "/dashboard/meetings",
        key: `decision-review:${decision.id}`,
      });
    }
    return { decisions: decisions.length, reminded };
  },

  /** Reminds students and parents of their courses 1 or 2 days ahead (033). */
  "course-reminders": (day: string) => sendCourseReminders(day),

  /** Anonymises the archives 3 years after closure, warning 30 days before (047). */
  "archive-retention": (day: string) => checkArchives(day),

  /** Tells the office about students late by 2 months due, once per debt (034). */
  "unpaid-fees": (day: string) => checkUnpaidFees(day),

  /** Tries again the emails a provider outage left waiting (029). */
  "email-retries": () => deliverPendingEmails({ limit: 500 }),
} satisfies Record<string, (day: string) => Promise<Prisma.InputJsonObject>>;

export type JobName = keyof typeof JOBS;
export const JOB_NAMES = Object.keys(JOBS) as JobName[];

/** A missed day is caught up, but not further back than this. */
export const CATCH_UP_DAYS = 7;
/** A run still "RUNNING" after this long has crashed: it may be retried. */
const STALE_MS = 60 * 60 * 1000;

export type JobReport = {
  job: JobName;
  day: string;
  status: "OK" | "ERROR" | "SKIPPED";
  result?: Prisma.InputJsonObject;
  error?: string;
};

/** The days a task still has to run for, oldest first, today included. */
async function daysToRun(job: JobName, today: string) {
  const last = await prisma.jobRun.findFirst({
    where: { job, status: "OK", day: { lte: today } },
    orderBy: { day: "desc" },
  });
  const oldest = shiftDay(today, -(CATCH_UP_DAYS - 1));
  let day = last && last.day < today ? shiftDay(last.day, 1) : today;
  if (day < oldest) day = oldest;
  const days: string[] = [];
  for (; day <= today; day = shiftDay(day, 1)) days.push(day);
  return days;
}

/** Takes the (task, day) pair, or returns false if it is done or under way. */
async function claim(job: JobName, day: string) {
  const existing = await prisma.jobRun.findUnique({ where: { job_day: { job, day } } });
  if (!existing) {
    try {
      await prisma.jobRun.create({ data: { job, day, status: "RUNNING" } });
      return true;
    } catch (error) {
      // Another run created it at the same moment.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return false;
      }
      throw error;
    }
  }
  const stale = Date.now() - existing.startedAt.getTime() > STALE_MS;
  if (existing.status === "OK" || (existing.status === "RUNNING" && !stale)) return false;
  // A failed or crashed run is retried; only one caller wins the update.
  const { count } = await prisma.jobRun.updateMany({
    where: { id: existing.id, status: existing.status, startedAt: existing.startedAt },
    data: { status: "RUNNING", startedAt: new Date(), finishedAt: null, error: null },
  });
  return count === 1;
}

async function runOnce(job: JobName, day: string): Promise<JobReport> {
  if (!(await claim(job, day))) return { job, day, status: "SKIPPED" };
  try {
    const result = await JOBS[job](day);
    await prisma.jobRun.update({
      where: { job_day: { job, day } },
      data: { status: "OK", result, finishedAt: new Date() },
    });
    return { job, day, status: "OK", result };
  } catch (cause) {
    const error = (cause instanceof Error ? cause.message : String(cause)).slice(0, 1000);
    console.error(`Daily task ${job} failed for ${day}`, cause);
    await prisma.jobRun.update({
      where: { job_day: { job, day } },
      data: { status: "ERROR", error, finishedAt: new Date() },
    });
    return { job, day, status: "ERROR", error };
  }
}

/**
 * Runs every task for today, and for the days missed since its last
 * success. A failing task does not stop the others.
 */
export async function runDailyJobs(today = centerDateKey(new Date())) {
  const reports: JobReport[] = [];
  for (const job of JOB_NAMES) {
    for (const day of await daysToRun(job, today)) {
      reports.push(await runOnce(job, day));
    }
  }
  return reports;
}
