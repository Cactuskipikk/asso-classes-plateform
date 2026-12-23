import { beforeAll, describe, expect, it, vi } from "vitest";
import * as classById from "@/app/api/classes/[id]/route";
import * as classes from "@/app/api/classes/route";
import * as courseById from "@/app/api/courses/[id]/route";
import * as courseSessions from "@/app/api/courses/[id]/sessions/route";
import * as courses from "@/app/api/courses/route";
import * as dashboard from "@/app/api/dashboard/route";
import * as me from "@/app/api/users/me/route";
import * as meetings from "@/app/api/meetings/route";
import * as parents from "@/app/api/parents/route";
import * as payments from "@/app/api/payments/route";
import * as progress from "@/app/api/progress/route";
import * as rooms from "@/app/api/rooms/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
import * as studentById from "@/app/api/students/[id]/route";
import * as students from "@/app/api/students/route";
import * as teacherById from "@/app/api/teachers/[id]/route";
import * as teachers from "@/app/api/teachers/route";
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

beforeAll(async () => {
  await resetDatabase();
  school = await createSchool();
  sessionId = (await createSession(school.a.course.id, "2026-12-05T11:00:00Z")).id;
});

function expectNoPassword(body: unknown) {
  const text = JSON.stringify(body);
  expect(text).not.toContain('"password"');
  expect(text).not.toContain("stored-password-hash");
}

describe("password hashes", () => {
  it.each(["admin", "teacher", "parent", "student"] as const)(
    "never appear in what a %s can read",
    async (role) => {
      signInAs(role === "admin" ? school.admin : school.a[role]);
      const { a } = school;
      const responses = await Promise.all([
        call(students.GET),
        call(studentById.GET, { params: { id: a.student.id } }),
        call(classes.GET),
        call(classById.GET, { params: { id: a.cls.id } }),
        call(courses.GET),
        call(courseById.GET, { params: { id: a.course.id } }),
        call(courseSessions.GET, { params: { id: a.course.id } }),
        call(sessionById.GET, { params: { id: sessionId } }),
        call(teachers.GET),
        call(teacherById.GET, { params: { id: a.teacher.id } }),
        call(parents.GET),
        call(payments.GET),
        call(meetings.GET),
        call(rooms.GET),
        call(progress.GET, { query: { studentId: a.student.id } }),
        call(dashboard.GET),
        call(me.GET),
      ]);
      expect(responses.filter((r) => r.status === 200).length).toBeGreaterThan(4);
      responses.forEach((r) => expectNoPassword(r.body));
    }
  );

  it("never appear after creating or updating a student", async () => {
    signInAs(school.admin);
    const updated = await call(studentById.PUT, {
      method: "PUT",
      params: { id: school.a.student.id },
      body: { firstName: "Yusuf", password: "Nouveau123!" },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.parent.id).toBe(school.a.parent.id);
    expectNoPassword(updated.body);

    const created = await call(students.POST, {
      body: {
        email: "new@example.test",
        password: "Nouveau123!",
        firstName: "New",
        lastName: "Student",
        gender: "F",
        birthDate: "2017-01-01",
        parentId: school.a.parent.id,
      },
    });
    expect(created.status).toBe(201);
    expectNoPassword(created.body);
  });
});
