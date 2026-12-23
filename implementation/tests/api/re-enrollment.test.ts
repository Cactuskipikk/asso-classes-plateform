import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dashboard from "@/app/api/dashboard/route";
import * as close from "@/app/api/re-enrollments/close/route";
import * as campaign from "@/app/api/re-enrollments/route";
import * as request from "@/app/api/re-enrollments/[id]/route";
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

const open = () => call(campaign.POST, { method: "POST" });
const list = async () => (await call(campaign.GET)).body;
const requestOf = async (studentId: string) =>
  prisma.reEnrollment.findFirstOrThrow({ where: { studentId } });
const put = (id: string, body: unknown) =>
  call(request.PUT, { method: "PUT", params: { id }, body });
const classOf = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id } })).classId;

describe("re-enrolment", () => {
  it("is opened by the office, once per child, and announced to the parents", async () => {
    signInAs(school.a.parent);
    expect((await open()).status).toBe(403);
    signInAs(school.admin);
    expect((await open()).body).toMatchObject({ added: 2 });
    expect((await open()).body).toMatchObject({ added: 0 });
    expect(await prisma.notification.count({ where: { type: "REENROLLMENT_OPEN" } })).toBe(2);
    expect((await list()).summary).toMatchObject({ PENDING: 2 });
  });

  it("shows each parent their own children only", async () => {
    await open();
    signInAs(school.a.parent);
    const { requests } = await list();
    expect(requests.map((r: { student: { id: string } }) => r.student.id)).toEqual([
      school.a.student.id,
    ]);
    signInAs(school.a.teacher);
    expect((await call(campaign.GET)).status).toBe(403);
  });

  it("goes through the office's review once the parent confirms", async () => {
    await open();
    const { id } = await requestOf(school.a.student.id);
    // Another family cannot answer.
    signInAs(school.b.parent);
    expect((await put(id, { confirm: true })).status).toBe(404);

    signInAs(school.a.parent);
    expect((await put(id, { confirm: true })).body.status).toBe("CONFIRMED");

    signInAs(school.admin);
    expect((await put(id, { classId: "missing" })).status).toBe(400);
    const approved = await put(id, { classId: school.b.cls.id });
    expect(approved.body.status).toBe("APPROVED");
    expect(await classOf(school.a.student.id)).toBe(school.b.cls.id);
    expect(await prisma.notification.count({ where: { type: "REENROLLMENT_APPROVED" } })).toBe(2);

    // Once decided, the parent cannot change the answer any more.
    signInAs(school.a.parent);
    expect((await put(id, { confirm: false })).status).toBe(409);
  });

  it("takes a declined child out of the class and the unpaid list, keeping the account", async () => {
    await open();
    const { id } = await requestOf(school.a.student.id);
    // Enrolled since the summer, nothing paid at 30 € a month.
    await prisma.schoolYear.update({ where: { id: school.a.cls.schoolYearId }, data: { feeAmount: 30 } });
    await prisma.user.update({ where: { id: school.a.student.id }, data: { createdAt: new Date("2026-08-01") } });
    signInAs(school.admin);
    const unpaidBefore = (await call(dashboard.GET)).body.unpaidAlerts;
    expect(unpaidBefore.map((u: { studentId: string }) => u.studentId)).toContain(school.a.student.id);

    signInAs(school.a.parent);
    await put(id, { confirm: false });
    expect(await classOf(school.a.student.id)).toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: school.a.student.id } })).active).toBe(true);

    signInAs(school.admin);
    const unpaid = (await call(dashboard.GET)).body.unpaidAlerts;
    expect(unpaid.map((u: { studentId: string }) => u.studentId)).not.toContain(school.a.student.id);
    // A declined child is not placed by mistake.
    expect((await put(id, { classId: school.a.cls.id })).status).toBe(409);
  });

  it("ends with the children without an answer out of their class, who may still answer late", async () => {
    await open();
    signInAs(school.a.parent);
    await put((await requestOf(school.a.student.id)).id, { confirm: true });

    signInAs(school.admin);
    expect((await call(close.POST, { method: "POST" })).body).toEqual({ noAnswer: 1 });
    expect(await classOf(school.b.student.id)).toBeNull();
    // A confirmed child keeps their class until the office places them.
    expect(await classOf(school.a.student.id)).toBe(school.a.cls.id);
    expect((await list()).summary).toMatchObject({ NO_ANSWER: 1, CONFIRMED: 1 });

    signInAs(school.b.parent);
    const late = await put((await requestOf(school.b.student.id)).id, { confirm: true });
    expect(late.body.status).toBe("CONFIRMED");
  });
});
