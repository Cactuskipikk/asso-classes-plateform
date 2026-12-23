import { beforeEach, describe, expect, it, vi } from "vitest";
import * as attendance from "@/app/api/attendance/route";
import * as progressById from "@/app/api/progress/[id]/route";
import * as progress from "@/app/api/progress/route";
import * as sessionById from "@/app/api/sessions/[id]/route";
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

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  sessionId = (await createSession(school.a.course.id, "2026-12-05T11:00:00Z")).id;
});

describe("changing a student's progress", () => {
  const add = () =>
    call(progress.POST, {
      body: {
        studentId: school.a.student.id,
        title: "Alphabet",
        level: "LEARNING",
        order: 0,
      },
    });
  const edit = (id: string) =>
    call(progressById.PUT, {
      method: "PUT",
      params: { id },
      body: { level: "ACQUIRED" },
    });

  it("is refused to a teacher who does not teach the student", async () => {
    signInAs(school.admin);
    const item = await add();
    for (const user of [school.b.teacher, school.substitute, school.a.parent]) {
      signInAs(user);
      expect((await add()).status).toBe(403);
      expect((await edit(item.body.id)).status).toBe(403);
    }
  });

  it("is allowed to the teacher, the assigned substitute and administrators", async () => {
    await prisma.courseSession.update({
      where: { id: sessionId },
      data: { substituteId: school.substitute.id, date: new Date() },
    });
    for (const user of [school.a.teacher, school.substitute, school.admin]) {
      signInAs(user);
      const item = await add();
      expect(item.status).toBe(201);
      expect((await edit(item.body.id)).body.validatedAt).not.toBeNull();
    }
  });
});

describe("a session", () => {
  const mark = (studentId: string) =>
    call(attendance.POST, {
      body: {
        courseSessionId: sessionId,
        attendances: [{ studentId, status: "ABSENT" }],
      },
    });
  const update = (body: unknown) =>
    call(sessionById.PUT, { method: "PUT", params: { id: sessionId }, body });

  it("only accepts its own students, including those who left since", async () => {
    signInAs(school.a.teacher);
    expect((await mark(school.b.student.id)).status).toBe(400);
    expect((await mark(school.a.student.id)).status).toBe(201);
    await prisma.user.update({
      where: { id: school.a.student.id },
      data: { classId: school.b.cls.id },
    });
    expect((await mark(school.a.student.id)).status).toBe(201);
  });

  it("has its attendance taken by its teacher or substitute only", async () => {
    await prisma.courseSession.update({
      where: { id: sessionId },
      data: { substituteId: school.substitute.id, date: new Date() },
    });
    for (const user of [school.admin, school.b.teacher, school.a.parent, school.a.student]) {
      signInAs(user);
      expect((await mark(school.a.student.id)).status).toBe(403);
    }
    expect(await prisma.attendance.count()).toBe(0);
    for (const user of [school.a.teacher, school.substitute]) {
      signInAs(user);
      expect((await mark(school.a.student.id)).status).toBe(201);
    }
  });

  it("can be corrected after it is closed", async () => {
    signInAs(school.a.teacher);
    expect((await update({ status: "COMPLETED", content: "A" })).status).toBe(200);
    const corrected = await update({ content: "B" });
    expect(corrected.body).toMatchObject({ status: "COMPLETED", content: "B" });
    expect((await mark(school.a.student.id)).status).toBe(201);
  });

  it("cannot be filled in once cancelled, until an administrator restores it", async () => {
    signInAs(school.admin);
    await update({ status: "CANCELLED" });
    signInAs(school.a.teacher);
    expect((await mark(school.a.student.id)).status).toBe(400);
    expect((await update({ status: "COMPLETED" })).status).toBe(400);
    expect((await update({ status: "SCHEDULED" })).status).toBe(400);
    signInAs(school.admin);
    expect((await update({ status: "SCHEDULED" })).status).toBe(200);
  });
});
