import { describe, expect, it } from "vitest";
import { readAssociation } from "@/lib/association";

describe("readAssociation", () => {
  it("treats empty, blank and missing values as missing", () => {
    const result = readAssociation({ name: "Asso", address: "  ", contact: 3 });
    expect(result).toEqual({
      name: "Asso",
      address: null,
      representative: null,
      contact: null,
      host: null,
    });
  });

  it("trims the values and ignores unknown keys", () => {
    expect(readAssociation({ host: " OVH, France ", other: "x" }).host).toBe("OVH, France");
    expect(readAssociation({ other: "x" })).not.toHaveProperty("other");
  });
});
