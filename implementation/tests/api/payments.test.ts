import { beforeEach, describe, expect, it, vi } from "vitest";
import * as payments from "@/app/api/payments/route";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  signInAs(school.admin);
});

const pay = (body: Record<string, unknown>) =>
  call(payments.POST, {
    body: { studentId: school.a.student.id, date: "2026-12-01", ...body },
  });

describe("payments", () => {
  it("record the free rate at 0 €, whatever amount is sent", async () => {
    expect((await pay({ type: "FREE" })).body.amount).toBe(0);
    expect((await pay({ type: "FREE", amount: 0 })).body.amount).toBe(0);
    expect((await pay({ type: "FREE", amount: 40 })).body.amount).toBe(0);
  });

  it("need a positive amount for the normal and reduced rates", async () => {
    for (const type of ["NORMAL", "REDUCED"]) {
      expect((await pay({ type })).status).toBe(400);
      expect((await pay({ type, amount: 0 })).status).toBe(400);
      expect((await pay({ type, amount: -5 })).status).toBe(400);
      expect((await pay({ type, amount: 25.5 })).body.amount).toBe(25.5);
    }
  });
});
