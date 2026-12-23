import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as classes from "@/app/api/classes/route";
import * as paymentById from "@/app/api/payments/[id]/route";
import * as close from "@/app/api/school-years/[id]/close/route";
import * as yearById from "@/app/api/school-years/[id]/route";
import * as schoolYears from "@/app/api/school-years/route";
import * as students from "@/app/api/students/route";
import { centerDateKey, centerDateTime } from "@/lib/center-time";
import { prisma } from "@/lib/prisma";
import { planSessions } from "@/lib/session-plan";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let nextYearId: string;

beforeEach(async () => {
  // Sunday 20 June 2027, the last weeks of the fixture year 2026-2027.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-06-20T10:00:00Z") });
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
  const { body } = await call(schoolYears.POST, {
    body: { name: "2027-2028", startDate: "2027-09-01", endDate: "2028-06-30" },
  });
  nextYearId = body.id;
});

afterEach(() => {
  vi.useRealTimers();
});

/** A session held last Saturday, where the student of class A came. */
async function heldSession() {
  const session = await prisma.courseSession.create({
    data: {
      courseScheduleId: school.a.course.id,
      date: centerDateTime("2027-06-19", "12:00"),
      status: "COMPLETED",
    },
  });
  await prisma.attendance.create({
    data: { courseSessionId: session.id, studentId: school.a.student.id, status: "PRESENT" },
  });
  return session;
}

const closeYear = (body: Record<string, unknown> = {}) =>
  call(close.POST, {
    params: { id: school.year.id },
    body: { nextYearId, copyPlanning: true, keepStudents: false, ...body },
  });

describe("preparing the next year", () => {
  it("does not open it while a year is running", async () => {
    const next = await prisma.schoolYear.findUniqueOrThrow({ where: { id: nextYearId } });
    expect(next.active).toBe(false);
    expect((await prisma.schoolYear.findUniqueOrThrow({ where: { id: school.year.id } })).active).toBe(true);
  });
});

describe("closing a school year", () => {
  it("is reserved to administrators and needs a later year", async () => {
    signInAs(school.a.teacher);
    expect((await closeYear()).status).toBe(403);
    expect((await call(close.GET, { params: { id: school.year.id } })).status).toBe(403);

    signInAs(school.admin);
    const earlier = await prisma.schoolYear.create({
      data: { name: "2025-2026", startDate: new Date("2025-09-01"), endDate: new Date("2026-06-30") },
    });
    expect((await closeYear({ nextYearId: earlier.id })).status).toBe(409);
    expect((await closeYear({ nextYearId: school.year.id })).status).toBe(409);
  });

  it("summarises what is kept and removed", async () => {
    await heldSession();
    await planSessions(school.a.course.id);
    const { status, body } = await call(close.GET, { params: { id: school.year.id } });
    expect(status).toBe(200);
    expect(body).toMatchObject({
      classes: 2,
      courses: 2,
      students: 2,
      sessionsHeld: 1,
      attendances: 1,
      futureSessions: 1,
    });
  });

  it("archives the year, keeps its data and starts the next one from its planning", async () => {
    const held = await heldSession();
    await planSessions(school.a.course.id);

    expect((await closeYear()).status).toBe(200);

    const [old, next] = await Promise.all([
      prisma.schoolYear.findUniqueOrThrow({ where: { id: school.year.id } }),
      prisma.schoolYear.findUniqueOrThrow({ where: { id: nextYearId } }),
    ]);
    expect(old.active).toBe(false);
    expect(old.closedAt).not.toBeNull();
    expect(next.active).toBe(true);
    expect(await prisma.schoolYear.count({ where: { active: true } })).toBe(1);

    // Nothing held is lost; only the empty session of 26 June is removed.
    const oldSessions = await prisma.courseSession.findMany({
      where: { courseSchedule: { schoolYearId: school.year.id } },
    });
    expect(oldSessions.map((s) => s.id)).toEqual([held.id]);
    expect(await prisma.attendance.count()).toBe(1);
    expect(await prisma.courseSchedule.count({ where: { schoolYearId: school.year.id, active: true } })).toBe(0);

    // Each student's class is kept with the closed year.
    const history = await prisma.studentYear.findMany({ where: { schoolYearId: school.year.id } });
    expect(history.map((h) => [h.studentId, h.classId]).sort()).toEqual(
      [
        [school.a.student.id, school.a.cls.id],
        [school.b.student.id, school.b.cls.id],
      ].sort()
    );

    // The next year starts from the same classes and planning, without students.
    const newClasses = await prisma.class.findMany({ where: { schoolYearId: nextYearId } });
    expect(newClasses.map((c) => c.name).sort()).toEqual(["A", "B"]);
    const student = await prisma.user.findUniqueOrThrow({ where: { id: school.a.student.id } });
    expect(student.classId).toBeNull();
    const newCourses = await prisma.courseSchedule.findMany({
      where: { schoolYearId: nextYearId, active: true },
      include: { sessions: { orderBy: { date: "asc" } } },
    });
    expect(newCourses).toHaveLength(2);
    expect(centerDateKey(newCourses[0].sessions[0].date)).toBe("2027-09-04");
  });

  it("can keep each student in the copy of their class", async () => {
    await closeYear({ keepStudents: true });
    const student = await prisma.user.findUniqueOrThrow({
      where: { id: school.a.student.id },
      include: { class: true },
    });
    expect(student.class?.name).toBe("A");
    expect(student.class?.schoolYearId).toBe(nextYearId);
  });

  it("starts the course counters again from zero", async () => {
    await heldSession();
    const before = await call(students.GET);
    const count = (body: Array<{ id: string; coursesAttended: number }>) =>
      body.find((s) => s.id === school.a.student.id)!.coursesAttended;
    expect(count(before.body)).toBe(1);

    await closeYear({ keepStudents: true });
    const after = await call(students.GET);
    expect(count(after.body)).toBe(0);
  });

  it("makes the closed year read-only", async () => {
    const held = await heldSession();
    const payment = await prisma.payment.create({
      data: {
        studentId: school.a.student.id,
        amount: 20,
        date: new Date("2027-06-01"),
        schoolYearId: school.year.id,
      },
    });
    await closeYear();

    const deleted = await call(paymentById.DELETE, { method: "DELETE", params: { id: payment.id } });
    expect(deleted).toMatchObject({ status: 409, body: { error: "year_closed" } });
    const renamed = await call(yearById.PUT, {
      method: "PUT",
      params: { id: school.year.id },
      body: { name: "Autre" },
    });
    expect(renamed.status).toBe(409);
    const newClass = await call(classes.POST, {
      body: {
        name: "C",
        organizationType: "BY_SUBJECT",
        disciplineId: school.discipline.id,
        schoolYearId: school.year.id,
      },
    });
    expect(newClass.status).toBe(409);

    signInAs(school.a.teacher);
    const marked = await call(attendance.POST, {
      body: {
        courseSessionId: held.id,
        attendances: [{ studentId: school.a.student.id, status: "ABSENT" }],
      },
    });
    expect(marked.status).toBe(409);
    expect(await prisma.payment.count()).toBe(1);
    expect((await prisma.attendance.findFirstOrThrow()).status).toBe("PRESENT");
  });

  it("cannot be done twice", async () => {
    expect((await closeYear()).status).toBe(200);
    expect((await closeYear()).status).toBe(409);
  });
});
