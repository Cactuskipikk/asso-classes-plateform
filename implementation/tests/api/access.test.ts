import { beforeAll, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as classById from "@/app/api/classes/[id]/route";
import * as classes from "@/app/api/classes/route";
import * as courseById from "@/app/api/courses/[id]/route";
import * as courseSessions from "@/app/api/courses/[id]/sessions/route";
import * as courses from "@/app/api/courses/route";
import * as disciplines from "@/app/api/disciplines/route";
import * as excel from "@/app/api/exports/excel/route";
import * as powerpoint from "@/app/api/exports/powerpoint/route";
import * as meetings from "@/app/api/meetings/route";
import * as parents from "@/app/api/parents/route";
import * as progress from "@/app/api/progress/route";
import * as reports from "@/app/api/reports/route";
import * as roomById from "@/app/api/rooms/[id]/route";
import * as schoolYears from "@/app/api/school-years/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
import * as studentById from "@/app/api/students/[id]/route";
import * as students from "@/app/api/students/route";
import * as teacherById from "@/app/api/teachers/[id]/route";
import * as teachers from "@/app/api/teachers/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import {
  createSchool,
  createSession,
  createUser,
  resetDatabase,
  type School,
} from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let sessionA: string;
let sessionB: string;
let classmateId: string;

beforeAll(async () => {
  await resetDatabase();
  school = await createSchool();
  const { a, b, substitute } = school;
  classmateId = (await createUser("STUDENT", { classId: a.cls.id })).id;
  sessionA = (await createSession(a.course.id, "2026-12-05T11:00:00Z")).id;
  sessionB = (await createSession(b.course.id, "2026-12-05T11:00:00Z")).id;
  await prisma.courseSession.update({
    where: { id: sessionB },
    // Substitutes only keep access for a few days after the session.
    data: { substituteId: substitute.id, date: new Date() },
  });
  await prisma.attendance.createMany({
    data: [
      { courseSessionId: sessionA, studentId: a.student.id, status: "PRESENT" },
      { courseSessionId: sessionA, studentId: classmateId, status: "ABSENT" },
      { courseSessionId: sessionB, studentId: b.student.id, status: "PRESENT" },
    ],
  });
});

const ids = (body: Array<{ id: string }>) => body.map((x) => x.id).sort();

describe.each(["teacher", "parent", "student"] as const)("a %s", (role) => {
  const own = () => signInAs(school.a[role]);

  it("reads their own class, course, session and student", async () => {
    own();
    const { a } = school;
    const results = await Promise.all([
      call(classById.GET, { params: { id: a.cls.id } }),
      call(courseById.GET, { params: { id: a.course.id } }),
      call(courseSessions.GET, { params: { id: a.course.id } }),
      call(sessionById.GET, { params: { id: sessionA } }),
      call(studentById.GET, { params: { id: a.student.id } }),
      call(progress.GET, { query: { studentId: a.student.id } }),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
  });

  it("is refused everything about another class", async () => {
    own();
    const { b } = school;
    const results = await Promise.all([
      call(classById.GET, { params: { id: b.cls.id } }),
      call(courseById.GET, { params: { id: b.course.id } }),
      call(courseSessions.GET, { params: { id: b.course.id } }),
      call(sessionById.GET, { params: { id: sessionB } }),
      call(studentById.GET, { params: { id: b.student.id } }),
      call(progress.GET, { query: { studentId: b.student.id } }),
    ]);
    expect(results.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403]);
  });

  it("only gets their own classes and courses in lists", async () => {
    own();
    expect(ids((await call(classes.GET)).body)).toEqual([school.a.cls.id]);
    expect(ids((await call(courses.GET)).body)).toEqual([school.a.course.id]);
    const other = { query: { classId: school.b.cls.id } };
    expect((await call(courses.GET, other)).body).toEqual([]);
  });

  it("is refused administrator data", async () => {
    own();
    const results = await Promise.all([
      call(attendance.GET),
      call(excel.GET),
      call(powerpoint.GET),
      call(meetings.GET),
      call(parents.GET),
      call(reports.GET),
      call(roomById.GET, { params: { id: school.a.room.id } }),
      call(schoolYears.GET),
      call(teachers.GET),
      call(teacherById.GET, { params: { id: school.a.teacher.id } }),
    ]);
    expect(new Set(results.map((r) => r.status))).toEqual(new Set([403]));
  });

  it("may read the list of disciplines", async () => {
    own();
    expect((await call(disciplines.GET)).status).toBe(200);
  });
});

describe("families", () => {
  it.each(["parent", "student"] as const)(
    "a %s never receives the names of classmates",
    async (role) => {
      signInAs(school.a[role]);
      const cls = await call(classById.GET, { params: { id: school.a.cls.id } });
      expect(cls.body.students).toBeUndefined();
      const session = await call(sessionById.GET, { params: { id: sessionA } });
      expect(session.body.attendances).toHaveLength(1);
      expect(session.body.attendances[0].studentId).toBe(school.a.student.id);
      expect(JSON.stringify([cls.body, session.body])).not.toContain(classmateId);
    }
  );

  it("do not receive the teacher's email", async () => {
    signInAs(school.a.parent);
    const response = await call(courses.GET);
    expect(JSON.stringify(response.body)).not.toContain(school.a.teacher.email);
  });

  it("a parent lists only their children, a student cannot list students", async () => {
    signInAs(school.a.parent);
    expect(ids((await call(students.GET)).body)).toEqual([school.a.student.id]);
    signInAs(school.a.student);
    expect((await call(students.GET)).status).toBe(403);
  });
});

describe("teachers", () => {
  it("see their whole class and family contacts, without payments", async () => {
    signInAs(school.a.teacher);
    const list = await call(students.GET);
    expect(ids(list.body)).toEqual([school.a.student.id, classmateId].sort());
    const detail = await call(studentById.GET, {
      params: { id: school.a.student.id },
    });
    const text = JSON.stringify([list.body, detail.body]);
    expect(text).not.toContain('"payments"');
    expect(list.body[0]).toHaveProperty("parent");
    expect(detail.body.parent).toMatchObject({
      email: school.a.parent.email,
      phone: "0100000000",
    });
  });

  it("see the session where they substitute, and its students only", async () => {
    signInAs(school.substitute);
    expect((await call(sessionById.GET, { params: { id: sessionB } })).status).toBe(200);
    expect((await call(sessionById.GET, { params: { id: sessionA } })).status).toBe(403);
    expect(ids((await call(students.GET)).body)).toEqual([school.b.student.id]);
  });
});

describe("administrators", () => {
  it("read everything", async () => {
    signInAs(school.admin);
    expect((await call(classes.GET)).body).toHaveLength(2);
    expect((await call(courses.GET)).body).toHaveLength(2);
    expect((await call(students.GET)).body).toHaveLength(3);
    const session = await call(sessionById.GET, { params: { id: sessionA } });
    expect(session.body.attendances).toHaveLength(2);
    const missing = await call(classById.GET, { params: { id: "missing" } });
    expect(missing.status).toBe(404);
  });
});
