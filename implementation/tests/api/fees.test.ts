import { beforeEach, describe, expect, it, vi } from "vitest";
import * as dashboard from "@/app/api/dashboard/route";
import * as feesRoute from "@/app/api/fees/route";
import * as payments from "@/app/api/payments/route";
import * as yearFeesRoute from "@/app/api/school-years/[id]/fees/route";
import * as studentFee from "@/app/api/students/[id]/fee/route";
import * as students from "@/app/api/students/route";
import { checkUnpaidFees, yearFees } from "@/lib/fees";
import { prisma } from "@/lib/prisma";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
let yearId: string;

const setYear = (body: Record<string, unknown>) =>
  call(yearFeesRoute.PUT, { params: { id: yearId }, body });
const setRate = (id: string, body: Record<string, unknown>) =>
  call(studentFee.PUT, { params: { id }, body });
const pay = (studentId: string, amount: number, date = "2026-10-10") =>
  call(payments.POST, { body: { studentId, amount, date } });
const at = (day: string) => new Date(`${day}T12:00:00Z`);

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  yearId = school.a.cls.schoolYearId;
  // Both enrolled before the start of the year.
  await prisma.user.updateMany({
    where: { id: { in: [school.a.student.id, school.b.student.id] } },
    data: { createdAt: new Date("2026-08-01") },
  });
  signInAs(school.admin);
});

describe("year fee settings (022)", () => {
  it("are the office's, checked, and frozen once the year is closed", async () => {
    signInAs(school.a.parent);
    expect((await setYear({ feeRhythm: "MONTHLY", feeAmount: 30, feeMonths: [9] })).status).toBe(403);
    signInAs(school.admin);
    expect((await setYear({ feeRhythm: "WEEKLY", feeAmount: 30, feeMonths: [9] })).status).toBe(400);
    expect((await setYear({ feeRhythm: "MONTHLY", feeAmount: -1, feeMonths: [9] })).status).toBe(400);
    expect((await setYear({ feeRhythm: "MONTHLY", feeAmount: 30, feeMonths: [] })).status).toBe(400);

    const saved = await setYear({ feeRhythm: "QUARTERLY", feeAmount: 90, feeMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6] });
    expect(saved.body).toMatchObject({ feeRhythm: "QUARTERLY", feeAmount: 90 });
    const { body } = await call(feesRoute.GET);
    expect(body.year.periods).toEqual([
      { from: "2026-09", to: "2026-12" },
      { from: "2027-01", to: "2027-03" },
      { from: "2027-04", to: "2027-06" },
    ]);

    await prisma.schoolYear.update({ where: { id: yearId }, data: { closedAt: new Date() } });
    expect((await setYear({ feeRhythm: "MONTHLY", feeAmount: 30, feeMonths: [9] })).status).toBe(409);
    expect((await setRate(school.a.student.id, { schoolYearId: yearId, tariff: "FREE" })).status).toBe(409);
  });
});

describe("a student's rate", () => {
  it("is decided by the office: who is reduced, and how much (Q4)", async () => {
    signInAs(school.a.teacher);
    expect((await setRate(school.a.student.id, { tariff: "FREE" })).status).toBe(403);
    signInAs(school.admin);
    expect((await setRate(school.a.student.id, { tariff: "REDUCED" })).status).toBe(400);
    const reduced = await setRate(school.a.student.id, { tariff: "REDUCED", reducedAmount: 12.5 });
    expect(reduced.body).toMatchObject({ tariff: "REDUCED", reducedAmount: 12.5 });
    // Back to normal: the reduced amount goes.
    const normal = await setRate(school.a.student.id, { tariff: "NORMAL", reducedAmount: 12.5 });
    expect(normal.body).toMatchObject({ tariff: "NORMAL", reducedAmount: null });
  });

  it("gives its rate to the payments: free is 0 €, reduced is marked so", async () => {
    await setRate(school.a.student.id, { tariff: "FREE" });
    await setRate(school.b.student.id, { tariff: "REDUCED", reducedAmount: 15 });
    expect((await pay(school.a.student.id, 40)).body).toMatchObject({ type: "FREE", amount: 0 });
    expect((await pay(school.b.student.id, 15)).body).toMatchObject({ type: "REDUCED", amount: 15 });
    expect((await pay(school.b.student.id, 0)).status).toBe(400);
  });
});

describe("unpaid fees", () => {
  beforeEach(async () => {
    await setYear({ feeRhythm: "MONTHLY", feeAmount: 30, feeMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6] });
  });

  it("follow what is really due: free never, partial payments counted", async () => {
    await setRate(school.b.student.id, { tariff: "FREE" });
    await pay(school.a.student.id, 60);
    const nov = await yearFees(yearId, { now: at("2026-11-15") });
    const a = nov!.students.find((s) => s.studentId === school.a.student.id)!;
    expect(a).toMatchObject({ status: "due", paid: 60, amountDue: 30, monthsLate: 1 });
    expect(nov!.students.find((s) => s.studentId === school.b.student.id)!.status).toBe("free");

    const dec = await yearFees(yearId, { now: at("2026-12-15") });
    expect(dec!.late.map((s) => s.studentId)).toEqual([school.a.student.id]);
    expect(dec!.late[0]).toMatchObject({ amountDue: 60, monthsLate: 2 });
    // The parent's contact is on the reminder list.
    expect(dec!.late[0].parent).toMatchObject({ email: school.a.parent.email });
  });

  it("wait 2 months due for a newcomer", async () => {
    await prisma.user.update({
      where: { id: school.a.student.id },
      data: { createdAt: new Date("2026-11-20") },
    });
    const late = async (day: string) =>
      (await yearFees(yearId, { now: at(day) }))!.late.map((s) => s.studentId);
    expect(await late("2026-11-25")).not.toContain(school.a.student.id);
    expect(await late("2026-12-15")).toContain(school.a.student.id);
    // The office may set from when it is owed.
    await setRate(school.a.student.id, { tariff: "NORMAL", startDate: "2026-12-01" });
    expect(await late("2026-12-15")).not.toContain(school.a.student.id);
  });

  it("are the same on the dashboard, the payments page and the students list", async () => {
    await setRate(school.b.student.id, { tariff: "FREE" });
    const page = await call(feesRoute.GET);
    const board = await call(dashboard.GET);
    expect(page.body.late.map((s: { studentId: string }) => s.studentId)).toEqual([school.a.student.id]);
    expect(board.body.unpaidAlerts.map((s: { studentId: string }) => s.studentId)).toEqual([
      school.a.student.id,
    ]);
    const list = await call(students.GET);
    const status = Object.fromEntries(
      list.body.map((s: { id: string; feeStatus: string }) => [s.id, s.feeStatus])
    );
    expect(status).toMatchObject({ [school.a.student.id]: "late", [school.b.student.id]: "free" });

    signInAs(school.a.teacher);
    expect((await call(feesRoute.GET)).status).toBe(403);
    expect((await call(students.GET)).body[0]).not.toHaveProperty("feeStatus");
  });
});

describe("the daily alert (034)", () => {
  const alerts = () =>
    prisma.notification.findMany({ where: { userId: school.admin.id, type: "UNPAID_FEES" } });

  beforeEach(async () => {
    await setYear({ feeRhythm: "MONTHLY", feeAmount: 30, feeMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6] });
    await setRate(school.b.student.id, { tariff: "FREE" });
  });

  it("tells the office once per debt, in one message", async () => {
    expect(await checkUnpaidFees("2026-09-15")).toEqual({ late: 0, reported: 0 });
    expect(await checkUnpaidFees("2026-10-02")).toEqual({ late: 1, reported: 1 });
    expect(await checkUnpaidFees("2026-10-02")).toEqual({ late: 1, reported: 0 });
    expect(await checkUnpaidFees("2026-10-03")).toEqual({ late: 1, reported: 0 });
    const [alert] = await alerts();
    expect(alert.params).toMatchObject({ count: 1, names: `${school.a.student.firstName} Test` });
    expect(alert.link).toBe("/dashboard/payments#relance");

    // Paying takes the student off the list; a new debt later is reported again.
    await pay(school.a.student.id, 60);
    expect(await checkUnpaidFees("2026-10-20")).toEqual({ late: 0, reported: 0 });
    expect(await checkUnpaidFees("2026-12-02")).toEqual({ late: 1, reported: 1 });
    expect(await alerts()).toHaveLength(2);
  });
});

describe("an account made after the year", () => {
  it("owes from the start of the year, not from its creation", async () => {
    await setYear({ feeRhythm: "MONTHLY", feeAmount: 30, feeMonths: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6] });
    await prisma.user.update({
      where: { id: school.a.student.id },
      data: { createdAt: new Date("2027-08-01") },
    });
    const fees = await yearFees(yearId, { now: at("2027-09-15") });
    const a = fees!.students.find((s) => s.studentId === school.a.student.id)!;
    expect(a).toMatchObject({ startDate: "2026-09-01", amountDue: 300, status: "late" });
  });
});
