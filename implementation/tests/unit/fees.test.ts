import { describe, expect, it } from "vitest";
import { DEFAULT_FEE_MONTHS, feeMonthsOf, feePeriods, feeSituation } from "@/lib/fees";

const year = (feeRhythm: string, feeMonths = DEFAULT_FEE_MONTHS) => ({
  startDate: new Date("2026-09-01T12:00:00Z"),
  endDate: new Date("2027-06-30T12:00:00Z"),
  feeRhythm,
  feeMonths,
});

describe("fee periods (022)", () => {
  it("leave July and August out by default", () => {
    expect(feeMonthsOf(year("MONTHLY"))).toEqual([
      "2026-09", "2026-10", "2026-11", "2026-12",
      "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06",
    ]);
  });

  it("follow the rhythm: each month, three terms or the whole year", () => {
    expect(feePeriods(year("MONTHLY"))).toHaveLength(10);
    expect(feePeriods(year("QUARTERLY")).map((p) => [p[0], p[p.length - 1]])).toEqual([
      ["2026-09", "2026-12"],
      ["2027-01", "2027-03"],
      ["2027-04", "2027-06"],
    ]);
    expect(feePeriods(year("YEARLY"))).toEqual([feeMonthsOf(year("YEARLY"))]);
  });
});

describe("a student's situation", () => {
  const monthly = { periods: feePeriods(year("MONTHLY")), months: feeMonthsOf(year("MONTHLY")) };
  const base = { ...monthly, tariff: "NORMAL", perPeriod: 30, startMonth: "2026-09", paid: 0 };

  it("is late after 2 months due without payment", () => {
    expect(feeSituation({ ...base, today: "2026-09" })).toMatchObject({ status: "due", monthsLate: 1 });
    expect(feeSituation({ ...base, today: "2026-10" })).toMatchObject({
      status: "late",
      monthsLate: 2,
      amountDue: 60,
      lateSince: "2026-09",
    });
  });

  it("uses payments for the oldest periods first, partial ones included", () => {
    const paid = feeSituation({ ...base, paid: 75, today: "2026-11" });
    expect(paid).toMatchObject({ status: "due", amountDue: 15, monthsLate: 1, lateSince: "2026-11" });
    expect(feeSituation({ ...base, paid: 90, today: "2026-11" })).toMatchObject({
      status: "upToDate",
      amountDue: 0,
    });
  });

  it("never asks a free student, and waits for an amount", () => {
    expect(feeSituation({ ...base, tariff: "FREE", today: "2027-06" })).toMatchObject({
      status: "free",
      amountDue: 0,
    });
    expect(feeSituation({ ...base, perPeriod: null, today: "2027-06" }).status).toBe("unset");
  });

  it("counts a newcomer from their first month", () => {
    const newcomer = { ...base, startMonth: "2026-11" };
    expect(feeSituation({ ...newcomer, today: "2026-11" })).toMatchObject({ status: "due", amountDue: 30 });
    expect(feeSituation({ ...newcomer, today: "2026-12" })).toMatchObject({ status: "late", amountDue: 60 });
  });

  it("skips July and August: June unpaid is not later in summer", () => {
    const june = { ...base, paid: 270, today: "2027-06" };
    expect(feeSituation(june)).toMatchObject({ status: "due", monthsLate: 1 });
  });

  it("works by term too: one unpaid term is late after its second month", () => {
    const terms = {
      ...base,
      periods: feePeriods(year("QUARTERLY")),
      months: feeMonthsOf(year("QUARTERLY")),
      perPeriod: 100,
    };
    expect(feeSituation({ ...terms, today: "2026-09" })).toMatchObject({ status: "due", amountDue: 100 });
    expect(feeSituation({ ...terms, today: "2026-10" }).status).toBe("late");
    expect(feeSituation({ ...terms, paid: 100, today: "2026-12" }).status).toBe("upToDate");
    // A newcomer in November is not late on arrival.
    expect(feeSituation({ ...terms, startMonth: "2026-11", today: "2026-11" }).status).toBe("due");
  });
});
