import { beforeEach, describe, expect, it, vi } from "vitest";
import * as register from "@/app/api/auth/register/route";
import * as review from "@/app/api/registrations/[familyId]/route";
import * as registrations from "@/app/api/registrations/route";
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
  signInAs(null);
});

const child = (name: string, extra = {}) => ({
  firstName: name,
  lastName: "Martin",
  email: `${name}@famille.test`,
  password: "Enfant123!",
  gender: "F",
  birthDate: "2017-05-01",
  ...extra,
});

const apply = (children: unknown[], parent = {}) =>
  call(register.POST, {
    body: {
      parent: {
        firstName: "Claire",
        lastName: "Martin",
        email: "Claire@Famille.test",
        password: "Parent123!",
        phone: "0600000000",
        gdprConsent: true,
        ...parent,
      },
      children,
    },
  });

const family = () =>
  prisma.user.findMany({
    where: { email: { endsWith: "@famille.test" } },
    orderBy: { role: "asc" },
  });

const decide = (familyId: string, body: unknown) =>
  call(review.POST, { params: { familyId }, body });

describe("registering a family", () => {
  it("creates everyone at once, waiting and unable to sign in", async () => {
    expect((await apply([child("ana"), child("lea")])).status).toBe(201);
    const people = await family();
    expect(people).toHaveLength(3);
    for (const person of people) {
      expect(person).toMatchObject({
        active: false,
        registrationStatus: "PENDING",
        classId: null,
        gdprConsent: true,
      });
      expect(person.consentVersion).toBeTruthy();
    }
    expect(people[0].email).toBe("claire@famille.test");
    expect(people[1].parentId).toBe(people[0].id);
  });

  it("creates nobody when one child is invalid", async () => {
    expect((await apply([child("ana"), child("lea", { password: "faible" })])).status).toBe(400);
    expect((await apply([])).status).toBe(400);
    expect((await apply([child("ana")], { gdprConsent: false })).status).toBe(400);
    expect(await family()).toHaveLength(0);
  });

  it("refuses emails repeated in the form or already used, whatever the case", async () => {
    const repeated = await apply([child("ana"), child("lea", { email: "ANA@famille.test" })]);
    expect(repeated.status).toBe(409);
    expect(repeated.body.emails).toEqual(["ana@famille.test"]);

    const used = school.a.student.email.toUpperCase();
    expect((await apply([child("ana", { email: used })])).status).toBe(409);
    expect(await family()).toHaveLength(0);
  });

  it("keeps only one of two identical simultaneous requests", async () => {
    const results = await Promise.all([apply([child("ana")]), apply([child("ana")])]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await family()).toHaveLength(2);
  });

  it("ignores a class chosen by the parent", async () => {
    await apply([child("ana", { classId: school.a.cls.id })]);
    expect((await family())[1].classId).toBeNull();

    signInAs(school.a.parent);
    const added = await call(students.POST, {
      body: child("lea", { classId: school.a.cls.id }),
    });
    expect(added.body).toMatchObject({ classId: null, active: false, registrationStatus: "PENDING" });
  });
});

describe("reviewing a registration", () => {
  let parentId: string;
  let childId: string;

  beforeEach(async () => {
    await apply([child("ana")]);
    [{ id: parentId }, { id: childId }] = await family();
    signInAs(school.admin);
  });

  const approve = (classId: string) =>
    decide(parentId, { decision: "APPROVE", children: [{ id: childId, classId }] });

  it("is reserved to administrators", async () => {
    for (const user of [school.a.teacher, school.a.parent, school.a.student]) {
      signInAs(user);
      expect((await call(registrations.GET)).status).toBe(403);
      expect((await approve(school.a.cls.id)).status).toBe(403);
    }
  });

  it("activates the family and gives each child a class", async () => {
    expect((await call(registrations.GET)).body).toHaveLength(1);
    expect((await call(students.GET)).body).toHaveLength(2);
    expect((await approve(school.a.cls.id)).status).toBe(200);
    const [parent, student] = await family();
    expect(parent).toMatchObject({ active: true, registrationStatus: "APPROVED", classId: null });
    expect(student).toMatchObject({ active: true, classId: school.a.cls.id });
    expect((await call(registrations.GET)).body).toHaveLength(0);
    expect((await call(students.GET)).body).toHaveLength(3);
  });

  it("requires a real class for every child", async () => {
    expect((await decide(parentId, { decision: "APPROVE", children: [] })).status).toBe(400);
    expect((await approve("missing")).status).toBe(400);
    expect((await family()).every((p) => !p.active)).toBe(true);
  });

  it("happens only once, even with two administrators", async () => {
    const results = await Promise.all([
      approve(school.a.cls.id),
      decide(parentId, { decision: "REJECT", reason: "Complet" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(new Set((await family()).map((p) => p.registrationStatus)).size).toBe(1);
  });

  it("cannot be bypassed from the student form", async () => {
    const response = await call(studentById.PUT, {
      method: "PUT",
      params: { id: childId },
      body: { active: true },
    });
    expect(response.status).toBe(400);
  });

  it("lets a rejected family apply again", async () => {
    expect((await decide(parentId, { decision: "REJECT", reason: "" })).status).toBe(400);
    expect((await decide(parentId, { decision: "REJECT", reason: "Complet" })).status).toBe(200);
    expect((await family())[0]).toMatchObject({ registrationStatus: "REJECTED", rejectionReason: "Complet" });
    expect((await apply([child("ana")])).status).toBe(201);
    expect((await family()).map((p) => p.registrationStatus)).toEqual(["PENDING", "PENDING"]);
  });
});
