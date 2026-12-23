import { beforeEach, describe, expect, it, vi } from "vitest";
import * as studentById from "@/app/api/students/[id]/route";
import * as teacherById from "@/app/api/teachers/[id]/route";
import { prisma } from "@/lib/prisma";
import { refreshSessionToken } from "@/lib/session-token";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

const tokenFor = (user: { id: string; role: string }) => ({
  id: user.id,
  role: user.role,
  firstName: "Old",
  lastName: "Name",
  sessionVersion: 0,
});

describe("session token", () => {
  it("stays valid and picks up role and name changes", async () => {
    const { teacher } = school.a;
    await prisma.user.update({
      where: { id: teacher.id },
      data: { role: "ADMIN", firstName: "Amina" },
    });
    expect(await refreshSessionToken(tokenFor(teacher))).toMatchObject({
      role: "ADMIN",
      firstName: "Amina",
    });
  });

  it("is rejected once the account is disabled", async () => {
    const { student } = school.a;
    await call(studentById.DELETE, {
      method: "DELETE",
      params: { id: student.id },
    });
    expect(await refreshSessionToken(tokenFor(student))).toBeNull();
  });

  it("is rejected once the password changes, but not after other edits", async () => {
    const cases = [
      { route: studentById, user: school.a.student },
      { route: teacherById, user: school.a.teacher },
    ];
    for (const { route, user } of cases) {
      const edit = (body: unknown) =>
        call(route.PUT, { method: "PUT", params: { id: user.id }, body });
      await edit({ firstName: "Renamed" });
      expect(await refreshSessionToken(tokenFor(user))).not.toBeNull();
      await edit({ password: "Nouveau123!" });
      expect(await refreshSessionToken(tokenFor(user))).toBeNull();
    }
  });

  it("is rejected when it predates session versions or has no account", async () => {
    const old = { ...tokenFor(school.a.student), sessionVersion: undefined };
    expect(await refreshSessionToken(old as never)).toBeNull();
    const unknown = tokenFor({ id: "missing", role: "ADMIN" });
    expect(await refreshSessionToken(unknown)).toBeNull();
  });
});
