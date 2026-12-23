import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as checkIn from "@/app/api/sessions/[id]/check-in/route";
import * as settings from "@/app/api/settings/route";
import * as teachers from "@/app/api/teachers/route";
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
let sessionId: string;

// Course A starts on Saturday 5 December at 09:00, Paris time (08:00 UTC).
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-05T08:00:00Z"));
  await resetDatabase();
  school = await createSchool();
  sessionId = (await createSession(school.a.course.id, "2026-12-05T11:00:00Z")).id;
  signInAs(school.a.teacher);
});

afterEach(() => {
  vi.useRealTimers();
});

const badgeAt = (utcTime: string, id = sessionId) => {
  vi.setSystemTime(new Date(`2026-12-05T${utcTime}:00Z`));
  return call(checkIn.POST, { params: { id } });
};
const correct = (time: string | null) =>
  call(checkIn.PUT, { method: "PUT", params: { id: sessionId }, body: { time } });

describe("a teacher's badge", () => {
  it("is on time within 10 minutes, then late from the start of the course", async () => {
    const onTime = await badgeAt("08:10");
    expect(onTime.status).toBe(201);
    expect(onTime.body).toMatchObject({
      checkInAt: "2026-12-05T08:10:00.000Z",
      lateMinutes: 0,
      checkInBy: { id: school.a.teacher.id },
    });

    const other = await createSession(school.a.course.id, "2026-12-05T11:30:00Z");
    expect((await badgeAt("08:11", other.id)).body.lateMinutes).toBe(11);
  });

  it("counts only once and cannot be changed by the teacher", async () => {
    const results = await Promise.all([badgeAt("08:20"), badgeAt("08:20")]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await badgeAt("08:00")).status).toBe(409);
    expect((await correct("09:00")).status).toBe(403);
    expect(await prisma.courseSession.findUnique({ where: { id: sessionId } })).toMatchObject({
      lateMinutes: 20,
    });
  });

  it("follows the tolerance set at the time of the badge", async () => {
    signInAs(school.admin);
    await call(settings.PUT, { method: "PUT", body: { lateToleranceMinutes: 15 } });
    signInAs(school.a.teacher);
    expect((await badgeAt("08:12")).body.lateMinutes).toBe(0);
  });

  it("belongs to the teacher of the session, or to its substitute", async () => {
    for (const user of [school.admin, school.b.teacher, school.substitute, school.a.parent]) {
      signInAs(user);
      expect((await badgeAt("08:05")).status).toBe(403);
    }
    await prisma.courseSession.update({
      where: { id: sessionId },
      data: { substituteId: school.substitute.id },
    });
    signInAs(school.substitute);
    expect((await badgeAt("08:05")).body.checkInBy.id).toBe(school.substitute.id);
  });

  it("is only possible on the day of a session that takes place", async () => {
    vi.setSystemTime(new Date("2026-12-05T23:30:00Z")); // Sunday in Paris
    expect((await call(checkIn.POST, { params: { id: sessionId } })).status).toBe(400);
    // The course ends at 10:30 in Paris: 09:30 UTC.
    expect((await badgeAt("09:31")).status).toBe(400);
    expect((await badgeAt("09:30")).status).toBe(201);
    await prisma.courseSession.update({
      where: { id: sessionId },
      data: { checkInAt: null, checkInById: null },
    });
    await prisma.courseSession.update({ where: { id: sessionId }, data: { status: "CANCELLED" } });
    expect((await badgeAt("08:05")).status).toBe(400);
  });
});

describe("an administrator", () => {
  it("corrects or removes a badge, and sees each teacher's lateness", async () => {
    await badgeAt("08:05");
    signInAs(school.admin);
    const corrected = await correct("09:30");
    expect(corrected.body).toMatchObject({ lateMinutes: 30, checkInBy: { id: school.a.teacher.id } });
    const list = (await call(teachers.GET)).body;
    expect(list.find((t: { id: string }) => t.id === school.a.teacher.id)).toMatchObject({
      lateCount: 1,
      lateMinutes: 30,
    });
    expect(list.find((t: { id: string }) => t.id === school.b.teacher.id)).toMatchObject({
      lateCount: 0,
      lateMinutes: 0,
    });
    expect((await correct(null)).body).toMatchObject({ checkInAt: null, lateMinutes: 0 });
    expect((await correct("25:00")).status).toBe(400);
  });

  it("records a forgotten badge for the substitute when there is one", async () => {
    await prisma.courseSession.update({
      where: { id: sessionId },
      data: { substituteId: school.substitute.id },
    });
    signInAs(school.admin);
    expect((await correct("09:00")).body.checkInBy.id).toBe(school.substitute.id);
  });
});
