import { describe, expect, it } from "vitest";
import { fold, matchesSearch } from "@/lib/search";

describe("student search (056)", () => {
  const yusuf = ["Yusuf", "Öztürk", "yusuf@example.test"];

  it("ignores case and accents, and the order of the names", () => {
    for (const q of ["yusuf", "YUSUF", "ozturk yusuf", "Yusuf Öztürk", "  öZTÜRK  "]) {
      expect(matchesSearch(yusuf, q)).toBe(true);
    }
    expect(fold("Éloïse")).toBe("eloise");
  });

  it("needs every word typed", () => {
    expect(matchesSearch(yusuf, "yusuf martin")).toBe(false);
    expect(matchesSearch(yusuf, "")).toBe(true);
  });
});
