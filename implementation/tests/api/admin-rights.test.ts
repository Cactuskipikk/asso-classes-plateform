import { beforeEach, describe, expect, it, vi } from "vitest";
import * as admins from "@/app/api/admins/route";
import * as me from "@/app/api/users/me/route";
import * as rights from "@/app/api/users/[id]/admin-rights/route";
import { activeAdminIds } from "@/lib/notify";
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

const change = (id: string, body: unknown) =>
  call(rights.PUT, { method: "PUT", params: { id }, body });
const grant = (id: string) => change(id, { granted: true, confirm: true });
const revoke = (id: string) => change(id, { granted: false, confirm: true });

const token = (user: { id: string; role: string }, space?: "ADMIN" | "OWN") => ({
  id: user.id,
  role: user.role,
  firstName: "x",
  lastName: "x",
  sessionVersion: 0,
  space,
});

describe("administration rights", () => {
  it("are given by an administrator, after confirmation, and recorded", async () => {
    const { teacher } = school.a;
    expect((await change(teacher.id, { granted: true })).status).toBe(400);
    expect((await grant(teacher.id)).status).toBe(200);

    const { body } = await call(admins.GET);
    expect(body.admins.map((a: { id: string }) => a.id).sort()).toEqual(
      [school.admin.id, teacher.id].sort()
    );
    expect(body.history).toEqual([
      expect.objectContaining({
        granted: true,
        user: expect.objectContaining({ id: teacher.id }),
        changedBy: expect.objectContaining({ id: school.admin.id }),
      }),
    ]);
    // The office's notifications reach the new administrator too.
    expect((await activeAdminIds()).sort()).toEqual([school.admin.id, teacher.id].sort());
  });

  it("are reserved to administrators", async () => {
    signInAs(school.a.teacher);
    expect((await grant(school.a.teacher.id)).status).toBe(403);
    expect((await call(admins.GET)).status).toBe(403);
  });

  it("go to adult accounts only", async () => {
    for (const user of [school.a.student, school.admin]) {
      const response = await grant(user.id);
      expect(response.status).toBe(400);
      expect(response.body.error).toBe("adults_only");
    }
    expect((await grant(school.a.parent.id)).status).toBe(200);
  });

  it("cannot be taken from the last administrator", async () => {
    const { teacher } = school.a;
    await grant(teacher.id);
    await prisma.user.update({ where: { id: school.admin.id }, data: { active: false } });
    signInAs({ ...teacher, role: "ADMIN" });
    const response = await revoke(teacher.id);
    expect(response.status).toBe(409);
    expect(response.body.error).toBe("last_admin");
    expect((await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } })).isAdmin).toBe(true);
  });
});

describe("the admin space", () => {
  it("is open to a teacher with the rights, who keeps the teacher space", async () => {
    const { teacher } = school.a;
    expect(await refreshSessionToken(token(teacher, "ADMIN"))).toMatchObject({
      role: "TEACHER",
      canAdmin: false,
    });

    await grant(teacher.id);
    expect(await refreshSessionToken(token(teacher, "OWN"))).toMatchObject({
      role: "TEACHER",
      baseRole: "TEACHER",
      canAdmin: true,
    });
    expect(await refreshSessionToken(token(teacher, "ADMIN"))).toMatchObject({
      role: "ADMIN",
      baseRole: "TEACHER",
    });
  });

  it("closes at the next request once the rights are withdrawn", async () => {
    const { teacher } = school.a;
    await grant(teacher.id);
    expect((await revoke(teacher.id)).status).toBe(200);
    expect(await refreshSessionToken(token(teacher, "ADMIN"))).toMatchObject({
      role: "TEACHER",
      canAdmin: false,
    });
    const { body } = await call(admins.GET);
    expect(body.history.map((c: { granted: boolean }) => c.granted)).toEqual([false, true]);
  });

  it("decides the role the screens see", async () => {
    signInAs({ ...school.a.teacher, role: "ADMIN" });
    expect((await call(me.GET)).body.role).toBe("ADMIN");
  });
});
