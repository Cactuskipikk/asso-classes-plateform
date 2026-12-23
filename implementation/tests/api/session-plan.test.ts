import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as closures from "@/app/api/closures/route";
import * as closureById from "@/app/api/closures/[id]/route";
import * as courseById from "@/app/api/courses/[id]/route";
import * as courses from "@/app/api/courses/route";
import { centerDateKey, centerDateTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { planSessions } from "@/lib/session-plan";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  // Monday 21 December 2026; the fixture year ends on 30 June 2027.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-21T10:00:00Z") });
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

afterEach(() => {
  vi.useRealTimers();
});

const daysOf = async (courseScheduleId = school.a.course.id) =>
  (
    await prisma.courseSession.findMany({
      where: { courseScheduleId },
      orderBy: { date: "asc" },
    })
  ).map((s) => centerDateKey(s.date));

const courseBody = (dayOfWeek = 6) => ({
  classId: school.a.cls.id,
  teacherId: school.a.teacher.id,
  roomId: school.a.room.id,
  dayOfWeek,
  startTime: "14:00",
  endTime: "15:00",
  isCollective: false,
});

describe("planning the sessions of the year", () => {
  it("creates one session per Saturday until the end of the year, at noon", async () => {
    expect(await planSessions(school.a.course.id)).toBe(27);
    const days = await daysOf();
    expect(days[0]).toBe("2026-12-26");
    expect(days.at(-1)).toBe("2027-06-26");
    const first = await prisma.courseSession.findFirstOrThrow({ orderBy: { date: "asc" } });
    expect(first.date).toEqual(centerDateTime("2026-12-26", "12:00"));
  });

  it("creates nothing more when run again, and keeps existing sessions", async () => {
    await prisma.courseSession.create({
      data: {
        courseScheduleId: school.a.course.id,
        date: centerDateTime("2027-01-02", "12:00"),
        content: "Déjà préparée",
      },
    });
    expect(await planSessions(school.a.course.id)).toBe(26);
    expect(await planSessions(school.a.course.id)).toBe(0);
    const kept = await prisma.courseSession.findFirstOrThrow({ where: { content: "Déjà préparée" } });
    expect(centerDateKey(kept.date)).toBe("2027-01-02");
  });

  it("starts at the beginning of a year that has not started yet", async () => {
    vi.setSystemTime(new Date("2026-07-01T10:00:00Z"));
    await planSessions(school.a.course.id);
    expect((await daysOf())[0]).toBe("2026-09-05");
  });

  it("plans the sessions of a new course", async () => {
    const { status, body } = await call(courses.POST, { body: courseBody(3) });
    expect(status).toBe(201);
    const days = await daysOf(body.id);
    expect(days[0]).toBe("2026-12-23");
    expect(days).toHaveLength(28);
  });
});

describe("closures", () => {
  const winter = { name: "Vacances d'hiver", startDay: "2027-02-13", endDay: "2027-02-28" };

  it("are managed by administrators only", async () => {
    signInAs(school.a.teacher);
    expect((await call(closures.POST, { body: winter })).status).toBe(403);
    expect((await call(closures.GET)).status).toBe(200);
    signInAs(school.admin);
    const invalid = { ...winter, endDay: "2027-02-01" };
    expect((await call(closures.POST, { body: invalid })).status).toBe(400);
  });

  it("remove the sessions planned during them, except those already prepared", async () => {
    await planSessions(school.a.course.id);
    await prisma.courseSession.updateMany({
      where: { date: centerDateTime("2027-02-20", "12:00") },
      data: { substituteId: school.substitute.id },
    });

    const { status, body } = await call(closures.POST, { body: winter });
    expect(status).toBe(201);
    expect(body.removed).toBe(2);
    expect(body.kept).toBe(1);
    const days = await daysOf();
    expect(days).not.toContain("2027-02-13");
    expect(days).not.toContain("2027-02-27");
    expect(days).toContain("2027-02-20");
  });

  it("are skipped by the planner, and give their days back when removed", async () => {
    const { body } = await call(closures.POST, { body: winter });
    await planSessions(school.a.course.id);
    expect(await daysOf()).toHaveLength(24);

    const removed = await call(closureById.DELETE, { method: "DELETE", params: { id: body.id } });
    expect(removed.status).toBe(200);
    expect(removed.body.created).toBe(3 + 27);
    expect(await daysOf()).toHaveLength(27);
  });
});

describe("changing a course", () => {
  beforeEach(async () => {
    await planSessions(school.a.course.id);
  });

  it("moves its untouched future sessions to the new day", async () => {
    await prisma.courseSession.updateMany({
      where: { date: centerDateTime("2027-01-09", "12:00") },
      data: { homework: "Réviser" },
    });
    const response = await call(courseById.PUT, {
      method: "PUT",
      params: { id: school.a.course.id },
      body: courseBody(0),
    });
    expect(response.status).toBe(200);
    const days = await daysOf();
    expect(days).toContain("2027-01-09");
    expect(days).toContain("2026-12-27");
    expect(days.filter((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 6)).toEqual([
      "2027-01-09",
    ]);
  });

  it("keeps past sessions and removes the future ones when deactivated", async () => {
    await prisma.courseSession.create({
      data: { courseScheduleId: school.a.course.id, date: centerDateTime("2026-12-19", "12:00") },
    });
    const response = await call(courseById.DELETE, {
      method: "DELETE",
      params: { id: school.a.course.id },
    });
    expect(response.status).toBe(200);
    expect(await daysOf()).toEqual(["2026-12-19"]);
  });
});
