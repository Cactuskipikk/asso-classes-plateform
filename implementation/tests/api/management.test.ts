import { beforeEach, describe, expect, it, vi } from "vitest";
import * as classById from "@/app/api/classes/[id]/route";
import * as courseById from "@/app/api/courses/[id]/route";
import * as disciplineById from "@/app/api/disciplines/[id]/route";
import * as disciplines from "@/app/api/disciplines/route";
import * as paymentById from "@/app/api/payments/[id]/route";
import * as roomById from "@/app/api/rooms/[id]/route";
import * as rooms from "@/app/api/rooms/route";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

const del = (handler: unknown, id: string) => call(handler, { method: "DELETE", params: { id } });
const put = (handler: unknown, id: string, body: unknown) =>
  call(handler, { method: "PUT", params: { id }, body });

describe("rooms", () => {
  it("cannot be deactivated while a course of the year uses them", async () => {
    const response = await del(roomById.DELETE, school.a.room.id);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: "in_use", courses: 1 });

    expect((await del(courseById.DELETE, school.a.course.id)).status).toBe(200);
    expect((await del(roomById.DELETE, school.a.room.id)).status).toBe(200);
  });

  it("are free again once their year is closed", async () => {
    await prisma.schoolYear.update({ where: { id: school.year.id }, data: { closedAt: new Date() } });
    expect((await del(roomById.DELETE, school.a.room.id)).status).toBe(200);
  });

  it("keep their name when deactivated, and can be brought back", async () => {
    const created = await call(rooms.POST, { body: { name: "Bibliothèque" } });
    await del(roomById.DELETE, created.body.id);

    const again = await call(rooms.POST, { body: { name: "Bibliothèque" } });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "room_inactive", id: created.body.id });

    const back = await put(roomById.PUT, created.body.id, { active: true, capacity: 12 });
    expect(back.body).toMatchObject({ active: true, capacity: 12, name: "Bibliothèque" });
  });

  it("refuse a name already in use, and can be renamed", async () => {
    const taken = await put(roomById.PUT, school.b.room.id, { name: school.a.room.name });
    expect(taken.status).toBe(409);
    expect(taken.body.error).toBe("name_taken");
    const renamed = await put(roomById.PUT, school.b.room.id, { name: "Salle bleue", capacity: null });
    expect(renamed.body).toMatchObject({ name: "Salle bleue", capacity: null });
  });
});

describe("classes", () => {
  it("cannot be deactivated while they have students or courses", async () => {
    const response = await del(classById.DELETE, school.a.cls.id);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: "in_use", students: 1, courses: 1 });
  });

  it("are corrected without changing year or bypassing the checks", async () => {
    const body = {
      name: "A corrigée",
      organizationType: "BY_SUBJECT",
      disciplineId: school.discipline.id,
      schoolYearId: "another-year",
      active: false,
    };
    const response = await put(classById.PUT, school.a.cls.id, body);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      name: "A corrigée",
      schoolYearId: school.year.id,
      active: true,
    });
    const byAge = { ...body, organizationType: "BY_AGE" };
    expect((await put(classById.PUT, school.a.cls.id, byAge)).status).toBe(400);
    const missing = { ...body, disciplineId: "missing" };
    expect((await put(classById.PUT, school.a.cls.id, missing)).status).toBe(400);
  });
});

describe("disciplines", () => {
  it("are renamed, with a unique name", async () => {
    const other = await call(disciplines.POST, { body: { name: "Informatique" } });
    expect((await call(disciplines.POST, { body: { name: "Informatique" } })).body.error).toBe(
      "name_taken"
    );
    expect((await put(disciplineById.PUT, other.body.id, { name: "Langue arabe" })).status).toBe(409);
    const renamed = await put(disciplineById.PUT, other.body.id, { name: "Numérique" });
    expect(renamed.body.name).toBe("Numérique");
  });

  it("are deleted only when no class uses them", async () => {
    const used = await del(disciplineById.DELETE, school.discipline.id);
    expect(used.status).toBe(409);
    expect(used.body).toMatchObject({ error: "in_use", classes: 2 });

    const unused = await call(disciplines.POST, { body: { name: "Calligraphie" } });
    expect((await del(disciplineById.DELETE, unused.body.id)).status).toBe(200);
  });

  it("are managed by administrators only", async () => {
    signInAs(school.a.teacher);
    expect((await put(disciplineById.PUT, school.discipline.id, { name: "x" })).status).toBe(403);
    expect((await del(disciplineById.DELETE, school.discipline.id)).status).toBe(403);
  });
});

describe("payments", () => {
  it("are corrected, notes included", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId: school.a.student.id,
        amount: 30,
        date: new Date("2026-12-01"),
        schoolYearId: school.year.id,
        notes: "Erreur",
      },
    });
    const response = await put(paymentById.PUT, payment.id, {
      studentId: school.a.student.id,
      amount: 35,
      type: "NORMAL",
      date: "2026-12-02",
      notes: "",
    });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ amount: 35, notes: null });
  });
});
