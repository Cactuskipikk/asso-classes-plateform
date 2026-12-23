import { describe, expect, it } from "vitest";
import { courseGoalState } from "@/lib/dashboard-helpers";

describe("the 70-course goal", () => {
  it("shows 1 left at 69, then the goal reached at 70 and 71", () => {
    expect(courseGoalState(69)).toMatchObject({ remaining: 1, reached: false });
    expect(courseGoalState(70)).toMatchObject({ remaining: 0, reached: true, percent: 100 });
    expect(courseGoalState(71)).toMatchObject({ remaining: 0, reached: true, percent: 100 });
  });
});
