import { beforeEach, describe, expect, it, vi } from "vitest";
import * as studentById from "@/app/api/students/[id]/route";
import * as students from "@/app/api/students/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.a.parent);
});

const update = (id: string, body: Record<string, unknown>) =>
  call(studentById.PUT, { method: "PUT", params: { id }, body });

describe("a parent", () => {
  it("corrects their child's personal details", async () => {
    const response = await update(school.a.student.id, {
      firstName: "Yasmine",
      birthDate: "2015-03-02",
      password: "Nouveau-mot-2",
    });
    expect(response.status).toBe(200);
    const child = await prisma.user.findUniqueOrThrow({
      where: { id: school.a.student.id },
      omit: { password: false },
    });
    expect(child.firstName).toBe("Yasmine");
    expect(child.password).not.toBe("stored-password-hash");
    expect(child.sessionVersion).toBe(1);
  });

  it("cannot change the class, the family or the status", async () => {
    for (const body of [
      { classId: school.b.cls.id },
      { parentId: school.b.parent.id },
      { active: false },
      { registrationStatus: "APPROVED" },
    ]) {
      expect((await update(school.a.student.id, body)).status).toBe(400);
    }
    const child = await prisma.user.findUniqueOrThrow({ where: { id: school.a.student.id } });
    expect(child.classId).toBe(school.a.cls.id);
    expect(child.parentId).toBe(school.a.parent.id);
  });

  it("cannot change someone else's child", async () => {
    expect((await update(school.b.student.id, { firstName: "X" })).status).toBe(403);
    expect((await update(school.a.parent.id, { firstName: "X" })).status).toBe(403);
  });

  it("adds a child, who waits for approval and appears as such", async () => {
    const created = await call(students.POST, {
      body: {
        email: "nouvel.enfant@example.test",
        password: "Enfant-123",
        firstName: "Nour",
        lastName: "Test",
        gender: "F",
        birthDate: "2016-05-01",
        classId: school.b.cls.id,
      },
    });
    expect(created.status).toBe(201);
    const child = await prisma.user.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(child).toMatchObject({ registrationStatus: "PENDING", active: false, classId: null });

    expect((await call(students.GET)).body).toHaveLength(1);
    const list = await call(students.GET, { query: { withPending: "1" } });
    const statuses = Object.fromEntries(
      list.body.map((s: { firstName: string; registrationStatus: string }) => [
        s.firstName,
        s.registrationStatus,
      ])
    );
    expect(statuses).toEqual({ [school.a.student.firstName]: "APPROVED", Nour: "PENDING" });

    // Still waiting: the parent may correct it.
    expect((await update(child.id, { firstName: "Nora" })).status).toBe(200);
  });
});
