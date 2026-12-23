import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as courseSessions from "@/app/api/courses/[id]/sessions/route";
import * as settings from "@/app/api/settings/route";
import { call, signInAs } from "../support/api";
import {
  createSchool,
  createSession,
  resetDatabase,
  type School,
} from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let sessionId: string;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  sessionId = (await createSession(school.a.course.id, "2026-12-05T11:00:00Z")).id;
  signInAs(school.a.teacher);
});

const mark = (entry: { status: string; arrivalTime?: string }) =>
  call(attendance.POST, {
    body: {
      courseSessionId: sessionId,
      attendances: [{ studentId: school.a.student.id, ...entry }],
    },
  });

describe("students", () => {
  it("are only noted present or absent, without any lateness", async () => {
    const present = await mark({ status: "PRESENT", arrivalTime: "2026-12-05T08:20:00Z" });
    expect(present.body[0]).toMatchObject({ status: "PRESENT", arrivalTime: null, lateMinutes: 0 });
    expect((await mark({ status: "LATE", arrivalTime: "2026-12-05T08:20:00Z" })).status).toBe(400);
    expect((await mark({ status: "ABSENT" })).body[0]).toMatchObject({ status: "ABSENT" });
  });
});

describe("the late arrival tolerance", () => {
  const change = (lateToleranceMinutes: unknown) =>
    call(settings.PUT, { method: "PUT", body: { lateToleranceMinutes } });

  it("is 10 minutes by default and can be changed by an administrator", async () => {
    expect((await call(settings.GET)).body).toEqual({ lateToleranceMinutes: 10 });
    signInAs(school.admin);
    expect((await change(15)).body).toEqual({ lateToleranceMinutes: 15 });
    expect((await call(settings.GET)).body).toEqual({ lateToleranceMinutes: 15 });
  });

  it("refuses other roles and unreasonable values", async () => {
    for (const user of [school.a.teacher, school.a.parent, school.a.student]) {
      signInAs(user);
      expect((await change(5)).status).toBe(403);
    }
    expect((await call(settings.GET)).status).toBe(403);
    signInAs(school.admin);
    for (const value of [-1, 61, 2.5, "10", null]) {
      expect((await change(value)).status).toBe(400);
    }
  });
});

describe("creating a session", () => {
  const create = (date: string) =>
    call(courseSessions.POST, {
      params: { id: school.a.course.id },
      body: { date },
    });

  it("uses the centre's day and refuses a second session that day", async () => {
    // 00:30 on Saturday in Paris, still Friday in UTC.
    expect((await create("2026-12-11T23:30:00Z")).status).toBe(201);
    expect((await create("2026-12-12T15:00:00Z")).status).toBe(400);
    // 00:30 on Sunday in Paris, still Saturday in UTC.
    expect((await create("2026-12-12T23:30:00Z")).status).toBe(400);
  });
});
