import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as substitute from "@/app/api/courses/[id]/substitute/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
import * as students from "@/app/api/students/route";
import * as substitutions from "@/app/api/substitutions/route";
import { centerDateTime, nextDateKeys } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, createUser, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
// Both fixture courses take place on Saturday from 09:00 to 10:30.
const [day, nextWeek] = nextDateKeys(6, 2);

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

const assign = (substituteId: string | null, date = day, course = school.a.course.id) =>
  call(substitute.PUT, { method: "PUT", params: { id: course }, body: { date, substituteId } });
const candidates = (date = day) =>
  call(substitute.GET, { params: { id: school.a.course.id }, query: { date } });
const sessionOf = (course = school.a.course.id) =>
  prisma.courseSession.findFirstOrThrow({ where: { courseScheduleId: course } });

describe("assigning a substitute", () => {
  it("is reserved to administrators, also through the session form", async () => {
    await assign(school.substitute.id);
    const session = await sessionOf();
    for (const user of [school.a.teacher, school.substitute, school.a.parent]) {
      signInAs(user);
      expect((await assign(school.b.teacher.id)).status).toBe(403);
      expect((await candidates()).status).toBe(403);
    }
    signInAs(school.a.teacher);
    await call(sessionById.PUT, {
      method: "PUT",
      params: { id: session.id },
      body: { substituteId: school.b.teacher.id },
    });
    expect((await sessionOf()).substituteId).toBe(school.substitute.id);
  });

  it("lists the other teachers, with those already teaching marked busy", async () => {
    const { body } = await candidates();
    const byId = Object.fromEntries(
      body.teachers.map((t: { id: string; available: boolean }) => [t.id, t.available])
    );
    expect(byId).toEqual({ [school.substitute.id]: true, [school.b.teacher.id]: false });
    expect(body.session).toBeNull();
  });

  it("creates that day's session for the substitute", async () => {
    const response = await assign(school.substitute.id);
    expect(response.status).toBe(200);
    expect((await sessionOf()).date).toEqual(centerDateTime(day, "12:00"));
    expect((await candidates()).body.session.substituteId).toBe(school.substitute.id);
  });

  it("refuses a teacher who already teaches at that time", async () => {
    expect((await assign(school.b.teacher.id)).status).toBe(409);
    await assign(school.substitute.id);
    // The substitute is now busy for course B at the same time...
    expect((await assign(school.substitute.id, day, school.b.course.id)).status).toBe(409);
    // ...and teacher B becomes free once their own session is cancelled.
    await prisma.courseSession.create({
      data: {
        courseScheduleId: school.b.course.id,
        date: centerDateTime(day, "12:00"),
        status: "CANCELLED",
      },
    });
    expect((await assign(school.b.teacher.id, nextWeek)).status).toBe(409);
    expect((await assign(school.b.teacher.id)).status).toBe(200);
  });

  it("refuses wrong days, past days, cancelled sessions and unknown teachers", async () => {
    const lastWeek = new Date(Date.parse(day) - 7 * 86400000).toISOString().slice(0, 10);
    const wrongDay = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
    expect((await assign(school.substitute.id, lastWeek)).status).toBe(400);
    expect((await assign(school.substitute.id, wrongDay)).status).toBe(400);
    expect((await assign(school.a.teacher.id)).status).toBe(400);
    expect((await assign(school.a.parent.id)).status).toBe(400);
    const retired = await createUser("TEACHER");
    await prisma.user.update({ where: { id: retired.id }, data: { active: false } });
    expect((await assign(retired.id)).status).toBe(400);
    await prisma.courseSession.create({
      data: {
        courseScheduleId: school.a.course.id,
        date: centerDateTime(nextWeek, "12:00"),
        status: "CANCELLED",
      },
    });
    expect((await assign(school.substitute.id, nextWeek)).status).toBe(400);
  });
});

describe("a substitute", () => {
  const mark = (courseSessionId: string) =>
    call(attendance.POST, {
      body: {
        courseSessionId,
        attendances: [{ studentId: school.a.student.id, status: "ABSENT" }],
      },
    });

  it("fills in the session they were given, and no other", async () => {
    await assign(school.substitute.id);
    const given = await sessionOf();
    const other = await prisma.courseSession.create({
      data: { courseScheduleId: school.a.course.id, date: centerDateTime(nextWeek, "12:00") },
    });

    signInAs(school.substitute);
    const listed = (await call(substitutions.GET)).body;
    expect(listed.map((s: { id: string }) => s.id)).toEqual([given.id]);
    expect(listed[0].courseSchedule.teacher.lastName).toBe("Test");
    expect((await call(students.GET)).body.map((s: { id: string }) => s.id)).toEqual([
      school.a.student.id,
    ]);
    expect((await mark(given.id)).status).toBe(201);
    const filled = await call(sessionById.PUT, {
      method: "PUT",
      params: { id: given.id },
      body: { content: "Leçon 4", status: "COMPLETED" },
    });
    expect(filled.body.substitute.id).toBe(school.substitute.id);
    expect(filled.body.courseSchedule.teacher.id).toBe(school.a.teacher.id);

    expect((await mark(other.id)).status).toBe(403);
    expect((await call(sessionById.GET, { params: { id: other.id } })).status).toBe(403);

    // The usual teacher keeps their rights on the session.
    signInAs(school.a.teacher);
    expect((await mark(given.id)).status).toBe(201);
  });

  it("loses access a week after the session, or when removed", async () => {
    await assign(school.substitute.id);
    const given = await sessionOf();
    await prisma.courseSession.update({
      where: { id: given.id },
      data: { date: new Date(Date.now() - 8 * 86400000) },
    });
    signInAs(school.substitute);
    expect((await mark(given.id)).status).toBe(403);
    expect((await call(substitutions.GET)).body).toEqual([]);
    expect((await call(students.GET)).body).toEqual([]);

    await prisma.courseSession.update({ where: { id: given.id }, data: { date: new Date() } });
    expect((await mark(given.id)).status).toBe(201);
    signInAs(school.admin);
    await prisma.courseSession.update({
      where: { id: given.id },
      data: { date: centerDateTime(day, "12:00") },
    });
    expect((await assign(null)).status).toBe(200);
    signInAs(school.substitute);
    expect((await mark(given.id)).status).toBe(403);
  });
});
