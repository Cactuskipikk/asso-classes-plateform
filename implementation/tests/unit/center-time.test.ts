import { afterAll, describe, expect, it } from "vitest";
import {
  nextDateKeys,
  calculateLateMinutes,
  centerDateKey,
  centerDateTime,
  centerDayOfWeek,
  centerTime,
} from "@/lib/center-time";

const originalTimeZone = process.env.TZ;
afterAll(() => {
  process.env.TZ = originalTimeZone;
});

describe.each(["UTC", "Europe/Paris", "America/New_York"])(
  "on a machine set to %s",
  (timeZone) => {
    const at = (iso: string) => {
      process.env.TZ = timeZone;
      return new Date(iso);
    };

    it("counts 20 minutes for 09:20 in winter and in summer", () => {
      // Paris is UTC+1 in December and UTC+2 in June.
      expect(calculateLateMinutes(at("2026-12-05T11:00:00Z"), "09:00", at("2026-12-05T08:20:00Z"), 10)).toBe(20);
      expect(calculateLateMinutes(at("2027-06-05T10:00:00Z"), "09:00", at("2027-06-05T07:20:00Z"), 10)).toBe(20);
    });

    it("never counts an early arrival", () => {
      expect(calculateLateMinutes(at("2026-12-05T11:00:00Z"), "09:00", at("2026-12-05T07:50:00Z"), 10)).toBe(0);
    });

    it("uses the centre's day around midnight", () => {
      const justAfterMidnight = at("2026-12-04T23:30:00Z");
      expect(centerDateKey(justAfterMidnight)).toBe("2026-12-05");
      expect(centerDayOfWeek(justAfterMidnight)).toBe(6);
      expect(centerTime(justAfterMidnight)).toBe("00:30");
    });

    it("handles the days when the clocks change", () => {
      expect(centerDateTime("2027-03-28", "09:00").toISOString()).toBe("2027-03-28T07:00:00.000Z");
      expect(centerDateTime("2026-10-25", "09:00").toISOString()).toBe("2026-10-25T08:00:00.000Z");
    });
  }
);

describe("nextDateKeys", () => {
  it("starts today when the course is today, at the centre's date", () => {
    // Saturday 00:30 in Paris, still Friday in UTC.
    const from = new Date("2026-12-11T23:30:00Z");
    expect(nextDateKeys(6, 2, from)).toEqual(["2026-12-12", "2026-12-19"]);
    expect(nextDateKeys(5, 1, from)).toEqual(["2026-12-18"]);
    expect(nextDateKeys(1, 1, from)).toEqual(["2026-12-14"]);
  });
});
