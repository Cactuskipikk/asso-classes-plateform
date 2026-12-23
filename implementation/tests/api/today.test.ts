import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as dashboard from "@/app/api/dashboard/route";
import { centerDateKey, centerDateTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { todaySummary } from "@/lib/today";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
const DAY = "2026-12-12";

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

const sessionOn = (day: string, courseScheduleId: string, data = {}) =>
  prisma.courseSession.create({ data: { courseScheduleId, date: centerDateTime(day, "12:00"), ...data } });

describe("the office's day", () => {
  it("says when there is no course, rather than 0 %", async () => {
    expect(await todaySummary(centerDateTime(DAY, "10:00"))).toMatchObject({
      sessions: 0,
      cancelled: 0,
      notTaken: [],
    });
    await sessionOn(DAY, school.a.course.id, { status: "CANCELLED" });
    expect(await todaySummary(centerDateTime(DAY, "10:00"))).toMatchObject({ sessions: 0, cancelled: 1 });
  });

  it("counts the registers, late teachers and courses started without a register", async () => {
    const a = await sessionOn(DAY, school.a.course.id, {
      lateMinutes: 12,
      checkInAt: centerDateTime(DAY, "09:12"),
    });
    const b = await sessionOn(DAY, school.b.course.id);
    await prisma.attendance.create({
      data: { courseSessionId: a.id, studentId: school.a.student.id, status: "ABSENT" },
    });

    // 8:30: nothing has started yet.
    expect((await todaySummary(centerDateTime(DAY, "08:30"))).notTaken).toEqual([]);
    const at10 = await todaySummary(centerDateTime(DAY, "10:00"));
    expect(at10).toMatchObject({ sessions: 2, present: 0, absent: 1, teachersLate: 1 });
    expect(at10.notTaken).toEqual([
      { id: b.id, className: "B", startTime: "09:00", teacher: `${school.b.teacher.firstName} Test` },
    ]);
  });

  it("changes as soon as a teacher takes the register", async () => {
    const session = await sessionOn(centerDateKey(new Date()), school.b.course.id);
    signInAs(school.admin);
    const before = (await call(dashboard.GET)).body;
    expect(before.today).toMatchObject({ sessions: 1, present: 0 });
    expect(before.decisionsDue).toBe(0);

    signInAs(school.b.teacher);
    const taken = await call(attendance.POST, {
      body: { courseSessionId: session.id, attendances: [{ studentId: school.b.student.id, status: "PRESENT" }] },
    });
    expect(taken.status).toBe(201);
    signInAs(school.admin);
    expect((await call(dashboard.GET)).body.today).toMatchObject({ present: 1, notTaken: [] });
  });
});
