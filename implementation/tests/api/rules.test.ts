import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as courses from "@/app/api/courses/route";
import * as dashboard from "@/app/api/dashboard/route";
import * as payments from "@/app/api/payments/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
import * as students from "@/app/api/students/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import {
  createSchool,
  createSession,
  resetDatabase,
  type School,
} from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

describe("sign-in requirement", () => {
  it("rejects anonymous requests", async () => {
    signInAs(null);
    expect((await call(students.GET)).status).toBe(401);
    expect((await call(payments.GET)).status).toBe(401);
  });
});

describe("rooms", () => {
  const slot = (startTime: string, endTime: string) => ({
    classId: school.b.cls.id,
    teacherId: school.b.teacher.id,
    roomId: school.a.room.id,
    dayOfWeek: 6,
    startTime,
    endTime,
    isCollective: false,
  });

  it("refuses overlapping courses and accepts consecutive ones", async () => {
    signInAs(school.admin);
    expect((await call(courses.POST, { body: slot("10:00", "11:00") })).status).toBe(409);
    expect((await call(courses.POST, { body: slot("10:30", "11:30") })).status).toBe(201);
  });
});

describe("payments", () => {
  const payment = () => ({
    studentId: school.a.student.id,
    amount: 50,
    type: "NORMAL",
    date: "2026-12-01",
  });

  it("can only be recorded by an administrator", async () => {
    for (const user of [school.a.teacher, school.a.parent, school.a.student]) {
      signInAs(user);
      expect((await call(payments.POST, { body: payment() })).status).toBe(403);
    }
    signInAs(school.admin);
    expect((await call(payments.POST, { body: payment() })).status).toBe(201);
  });

  it("are visible to the family concerned only", async () => {
    signInAs(school.admin);
    await call(payments.POST, { body: payment() });

    signInAs(school.a.parent);
    expect((await call(payments.GET)).body).toHaveLength(1);
    signInAs(school.b.parent);
    expect((await call(payments.GET)).body).toHaveLength(0);
    signInAs(school.a.teacher);
    expect((await call(payments.GET)).status).toBe(403);
  });
});

describe("consecutive absences", () => {
  async function record(date: string, status: string) {
    const session = await createSession(school.a.course.id, date);
    await save(session.id, status);
    return session.id;
  }

  async function save(courseSessionId: string, status: string) {
    const response = await call(attendance.POST, {
      body: {
        courseSessionId,
        attendances: [{ studentId: school.a.student.id, status }],
      },
    });
    expect(response.status).toBe(201);
  }

  const parentAlerts = () =>
    prisma.notification.count({
      where: { userId: school.a.parent.id, type: "ABSENCE_ALERT" },
    });

  it("alert the parent at the third absence in a row", async () => {
    signInAs(school.a.teacher);
    await record("2026-11-28T11:00:00Z", "ABSENT");
    await record("2026-12-05T11:00:00Z", "ABSENT");
    expect(await parentAlerts()).toBe(0);
    await record("2026-12-12T11:00:00Z", "ABSENT");
    expect(await parentAlerts()).toBe(1);
    const alert = await prisma.notification.findFirstOrThrow({
      where: { type: "ABSENCE_ALERT" },
    });
    // The first name only, in the text of the brief; the student gets nothing.
    expect(alert.params).toEqual({ name: school.a.student.firstName });
    expect(await prisma.notification.count({ where: { userId: school.a.student.id } })).toBe(0);
  });

  it("send nothing more at the fourth absence", async () => {
    signInAs(school.a.teacher);
    for (const day of ["11-21", "11-28", "12-05", "12-12"]) {
      await record(`2026-${day}T11:00:00Z`, "ABSENT");
    }
    expect(await parentAlerts()).toBe(1);
  });

  it("start again after the student comes back", async () => {
    signInAs(school.a.teacher);
    await record("2026-11-28T11:00:00Z", "ABSENT");
    await record("2026-12-05T11:00:00Z", "PRESENT");
    await record("2026-12-12T11:00:00Z", "ABSENT");
    await record("2026-12-19T11:00:00Z", "ABSENT");
    expect(await parentAlerts()).toBe(0);
  });

  it("alert again for a new run after a return", async () => {
    signInAs(school.a.teacher);
    for (const day of ["10-24", "10-31", "11-07"]) await record(`2026-${day}T11:00:00Z`, "ABSENT");
    await record("2026-11-14T11:00:00Z", "PRESENT");
    for (const day of ["11-21", "11-28", "12-05"]) await record(`2026-${day}T11:00:00Z`, "ABSENT");
    expect(await parentAlerts()).toBe(2);
  });

  it("withdraw the alert when an absence is corrected", async () => {
    signInAs(school.a.teacher);
    await record("2026-11-28T11:00:00Z", "ABSENT");
    const middle = await record("2026-12-05T11:00:00Z", "ABSENT");
    await record("2026-12-12T11:00:00Z", "ABSENT");
    expect(await parentAlerts()).toBe(1);
    await save(middle, "PRESENT");
    expect(await parentAlerts()).toBe(0);
  });

  it("count only the sessions that took place", async () => {
    signInAs(school.a.teacher);
    await record("2026-11-28T11:00:00Z", "ABSENT");
    const cancelled = await record("2026-12-05T11:00:00Z", "ABSENT");
    await record("2026-12-12T11:00:00Z", "ABSENT");
    expect(await parentAlerts()).toBe(1);

    signInAs(school.admin);
    const setStatus = (status: string) =>
      call(sessionById.PUT, { method: "PUT", params: { id: cancelled }, body: { status } });
    expect((await setStatus("CANCELLED")).status).toBe(200);
    expect(await parentAlerts()).toBe(0);
    expect((await call(dashboard.GET)).body.consecutiveAbsenceAlerts).toEqual([]);

    // A cancelled session does not break the run either.
    signInAs(school.a.teacher);
    await record("2026-12-19T11:00:00Z", "ABSENT");
    expect(await parentAlerts()).toBe(1);
    signInAs(school.admin);
    expect((await call(dashboard.GET)).body.consecutiveAbsenceAlerts).toEqual([
      expect.objectContaining({ studentId: school.a.student.id, consecutiveAbsences: 3 }),
    ]);
  });
});
