import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as cron from "@/app/api/cron/daily/route";
import * as jobsRoute from "@/app/api/jobs/route";
import { centerDateKey, centerDateTime, shiftDay } from "@/lib/center-time";
import { JOBS, runDailyJobs } from "@/lib/jobs";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const SECRET = "a-long-enough-test-secret";
let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  vi.stubEnv("CRON_SECRET", SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const hit = (authorization?: string) =>
  cron.GET(
    new Request("http://localhost/api/cron/daily", {
      headers: authorization ? { authorization } : {},
    })
  );

describe("the daily route", () => {
  it("is closed without the secret, and disabled when none is set", async () => {
    expect((await hit()).status).toBe(401);
    expect((await hit("Bearer wrong")).status).toBe(401);
    expect((await hit(`Bearer ${SECRET}x`)).status).toBe(401);
    expect(await prisma.jobRun.count()).toBe(0);

    vi.stubEnv("CRON_SECRET", "");
    expect((await hit(`Bearer ${SECRET}`)).status).toBe(503);
  });

  it("runs every task once a day, whoever calls it", async () => {
    const first = await hit(`Bearer ${SECRET}`);
    expect(first.status).toBe(200);
    const body = await first.json();
    expect(body.runs.map((r: { job: string; status: string }) => [r.job, r.status])).toEqual([
      ["rate-limits", "OK"],
      ["erasure-deadlines", "OK"],
      ["decision-reviews", "OK"],
      ["course-reminders", "OK"],
      ["archive-retention", "OK"],
      ["unpaid-fees", "OK"],
      ["email-retries", "OK"],
    ]);

    const again = await (await hit(`Bearer ${SECRET}`)).json();
    expect(again.runs.map((r: { status: string }) => r.status)).toEqual(["SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED"]);
    expect(await prisma.jobRun.count()).toBe(7);
  });
});

describe("running the tasks", () => {
  const today = centerDateKey(new Date());

  it("catches up the days missed since the last success, a week at most", async () => {
    await prisma.jobRun.create({
      data: { job: "rate-limits", day: shiftDay(today, -3), status: "OK" },
    });
    const runs = await runDailyJobs(today);
    expect(runs.filter((r) => r.job === "rate-limits").map((r) => r.day)).toEqual([
      shiftDay(today, -2),
      shiftDay(today, -1),
      today,
    ]);

    await prisma.jobRun.deleteMany();
    await prisma.jobRun.create({
      data: { job: "rate-limits", day: shiftDay(today, -30), status: "OK" },
    });
    const late = (await runDailyJobs(today)).filter((r) => r.job === "rate-limits");
    expect(late).toHaveLength(7);
    expect(late[0].day).toBe(shiftDay(today, -6));
  });

  it("keeps going when a task fails, records the error and retries it", async () => {
    vi.spyOn(JOBS, "rate-limits").mockRejectedValueOnce(new Error("database down"));
    const runs = await runDailyJobs(today);
    expect(runs.map((r) => r.status)).toEqual(["ERROR", "OK", "OK", "OK", "OK", "OK", "OK"]);
    expect(await prisma.jobRun.findFirst({ where: { job: "rate-limits" } })).toMatchObject({
      status: "ERROR",
      error: "database down",
    });

    const retried = await runDailyJobs(today);
    expect(retried.map((r) => r.status)).toEqual(["OK", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED", "SKIPPED"]);
  });

  it("forgets expired sign-in counters only", async () => {
    await prisma.rateLimit.createMany({
      data: [
        { key: "old", count: 3, expiresAt: new Date(Date.now() - 1000) },
        { key: "current", count: 1, expiresAt: new Date(Date.now() + 60000) },
      ],
    });
    const [run] = await runDailyJobs(today);
    expect(run.result).toEqual({ deleted: 1, resetLinks: 0 });
    expect((await prisma.rateLimit.findMany()).map((r) => r.key)).toEqual(["current"]);
  });

  it("reminds the office of erasures due within a week, then of late ones, once each", async () => {
    const request = (days: number) =>
      prisma.erasureRequest.create({
        data: {
          studentId: school.a.student.id,
          requestedById: school.a.parent.id,
          dueAt: centerDateTime(shiftDay(today, days), "10:00"),
        },
      });
    await request(5);
    await prisma.erasureRequest.create({
      data: { studentId: school.b.student.id, dueAt: centerDateTime(shiftDay(today, 20), "10:00") },
    });
    await runDailyJobs(today);
    let told = await prisma.notification.findMany({ where: { userId: school.admin.id } });
    expect(told.map((n) => n.type)).toEqual(["ERASURE_DUE_SOON"]);

    // A day later the reminder is not repeated; past the deadline, it is "late".
    await runDailyJobs(shiftDay(today, 1));
    await runDailyJobs(shiftDay(today, 6));
    told = await prisma.notification.findMany({
      where: { userId: school.admin.id },
      orderBy: { createdAt: "asc" },
    });
    expect(told.map((n) => n.type)).toEqual(["ERASURE_DUE_SOON", "ERASURE_OVERDUE"]);
  });
});

describe("the register", () => {
  it("shows the office the last run of each task", async () => {
    signInAs(school.a.teacher);
    expect((await call(jobsRoute.GET)).status).toBe(403);

    await runDailyJobs();
    signInAs(school.admin);
    const { body } = await call(jobsRoute.GET);
    expect(body).toEqual([
      expect.objectContaining({ job: "rate-limits", status: "OK", error: null }),
      expect.objectContaining({ job: "erasure-deadlines", status: "OK", error: null }),
      expect.objectContaining({ job: "decision-reviews", status: "OK", error: null }),
      expect.objectContaining({ job: "course-reminders", status: "OK", error: null }),
      expect.objectContaining({ job: "archive-retention", status: "OK", error: null }),
      expect.objectContaining({ job: "unpaid-fees", status: "OK", error: null }),
      expect.objectContaining({ job: "email-retries", status: "OK", error: null }),
    ]);
    expect(body[0].lastSuccess).toBeTruthy();
  });
});
