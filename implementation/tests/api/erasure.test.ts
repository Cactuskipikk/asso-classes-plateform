import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dashboard from "@/app/api/dashboard/route";
import * as erasureById from "@/app/api/erasure-requests/[id]/route";
import * as erasures from "@/app/api/erasure-requests/route";
import * as excel from "@/app/api/exports/excel/route";
import * as payments from "@/app/api/payments/route";
import * as studentErasure from "@/app/api/students/[id]/erasure/route";
import * as students from "@/app/api/students/route";
import { centerDateTime } from "@/lib/center-time";
import { notify } from "@/lib/notify";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
});

const ask = (id = school.a.student.id) =>
  call(studentErasure.POST, { params: { id }, body: {} });
const erase = (id: string, body: unknown = { confirm: true }) =>
  call(erasureById.POST, { params: { id }, body });

describe("asking for erasure", () => {
  it("is open to the parent of the child only, once at a time", async () => {
    signInAs(school.b.parent);
    expect((await ask()).status).toBe(403);
    signInAs(school.a.teacher);
    expect((await ask()).status).toBe(403);

    signInAs(school.a.parent);
    const first = await ask();
    expect(first.status).toBe(201);
    const days = (new Date(first.body.dueAt).getTime() - Date.now()) / 86400000;
    expect(Math.round(days)).toBe(30);
    expect((await ask()).status).toBe(409);

    const status = await call(studentErasure.GET, { params: { id: school.a.student.id } });
    expect(status.body).toMatchObject({ status: "PENDING" });
  });

  it("warns the office, with the deadline on the dashboard", async () => {
    signInAs(school.a.parent);
    await ask();
    const notified = await prisma.notification.findMany({ where: { userId: school.admin.id } });
    expect(notified.map((n) => n.type)).toEqual(["ERASURE_REQUESTED"]);

    signInAs(school.admin);
    const { body } = await call(dashboard.GET);
    expect(body.pendingErasures).toBe(1);
    expect(body.nextErasureDue).toBeTruthy();
    const list = await call(erasures.GET);
    expect(list.body.pending[0].student.firstName).toBe(school.a.student.firstName);
  });
});

describe("erasing a child", () => {
  let requestId: string;

  beforeEach(async () => {
    const session = await prisma.courseSession.create({
      data: { courseScheduleId: school.a.course.id, date: centerDateTime("2026-12-19", "12:00") },
    });
    await prisma.attendance.create({
      data: { courseSessionId: session.id, studentId: school.a.student.id, status: "PRESENT" },
    });
    await prisma.payment.create({
      data: {
        studentId: school.a.student.id,
        amount: 30,
        date: new Date("2026-12-01"),
        schoolYearId: school.year.id,
        notes: "Payé par la tante, Mme X",
      },
    });
    await notify([school.a.parent.id], {
      type: "ABSENCE_ALERT",
      params: { name: "Prénom Nom", count: 3 },
      link: `/dashboard/children/${school.a.student.id}`,
      key: `absences:${school.a.student.id}:x`,
    });
    signInAs(school.a.parent);
    requestId = (await ask()).body.id;
    signInAs(school.admin);
  });

  it("is reserved to administrators and must be confirmed", async () => {
    signInAs(school.a.parent);
    expect((await erase(requestId)).status).toBe(403);
    signInAs(school.admin);
    expect((await erase(requestId, {})).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: school.a.student.id } })).active).toBe(true);
  });

  it("leaves nothing that finds the child, and keeps the totals", async () => {
    const before = school.a.student;
    await notify([school.admin.id], {
      type: "ERASURE_OVERDUE",
      params: { name: "Prénom Nom", date: "2026-12-20" },
      key: `erasure-late:${requestId}`,
    });
    expect((await erase(requestId)).status).toBe(200);

    const child = await prisma.user.findUniqueOrThrow({
      where: { id: before.id },
      omit: { password: false },
    });
    expect(child).toMatchObject({
      firstName: "Anonyme",
      phone: null,
      birthDate: null,
      parentId: null,
      active: false,
      registrationStatus: "ERASED",
    });
    expect(child.email).not.toContain(before.email);
    expect(child.password).not.toBe("stored-password-hash");

    for (const search of [before.firstName, before.email]) {
      const found = await prisma.user.count({
        where: {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        },
      });
      expect(found).toBe(0);
    }
    const list = await call(students.GET, { query: { search: before.firstName } });
    expect(list.body).toEqual([]);

    // Attendance stays without a name; payments keep their notes.
    expect(await prisma.attendance.count({ where: { studentId: before.id } })).toBe(1);
    const payment = await prisma.payment.findFirstOrThrow();
    expect(payment).toMatchObject({ amount: 30, notes: "Payé par la tante, Mme X" });

    // Notifications that named the child are gone, including the request's.
    const remaining = await prisma.notification.findMany({
      where: { type: { in: ["ABSENCE_ALERT", "ERASURE_REQUESTED", "ERASURE_OVERDUE"] } },
    });
    expect(remaining).toEqual([]);
    const parentNotes = await prisma.notification.findMany({ where: { userId: school.a.parent.id } });
    expect(parentNotes.map((n) => n.type)).toEqual(["ERASURE_DONE"]);
  });

  it("keeps the child's and the payer's names on the payments", async () => {
    const child = `${school.a.student.firstName} ${school.a.student.lastName}`;
    const payer = `${school.a.parent.firstName} ${school.a.parent.lastName}`;
    await erase(requestId);

    expect(await prisma.payment.findFirstOrThrow()).toMatchObject({
      studentName: child,
      payerName: payer,
    });
    const list = await call(payments.GET);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].student).toMatchObject({ firstName: child, lastName: "" });

    const response = await excel.GET(new Request("http://localhost/api/exports/excel"));
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const row = workbook.getWorksheet("Paiements")!.getRow(2);
    expect([row.getCell(2).value, row.getCell(3).value, row.getCell(4).value]).toEqual([child, payer, 30]);
  });

  it("is traced without the identity", async () => {
    await erase(requestId);
    const trace = await prisma.erasureRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(trace).toMatchObject({
      status: "DONE",
      processedById: school.admin.id,
      requestedById: null,
    });
    const list = await call(erasures.GET);
    expect(list.body.pending).toEqual([]);
    expect(list.body.done).toEqual([
      { id: requestId, requestedAt: trace.requestedAt.toISOString(), processedAt: trace.processedAt!.toISOString() },
    ]);
    expect((await erase(requestId)).status).toBe(409);
  });
});
