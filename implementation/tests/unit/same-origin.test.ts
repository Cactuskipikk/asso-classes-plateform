import { describe, expect, it } from "vitest";
import { isCrossSiteWrite, isTooLarge, MAX_API_BODY_BYTES } from "@/lib/same-origin";

const request = (method: string, headers: Record<string, string>) => ({
  method,
  headers: new Headers(headers),
  nextUrl: { host: "asso.example" },
});

describe("isCrossSiteWrite", () => {
  it("refuses changes coming from another site", () => {
    expect(isCrossSiteWrite(request("POST", { "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(isCrossSiteWrite(request("PUT", { "sec-fetch-site": "same-site" }))).toBe(true);
    expect(isCrossSiteWrite(request("DELETE", { origin: "https://evil.example" }))).toBe(true);
    expect(isCrossSiteWrite(request("POST", { origin: "null" }))).toBe(true);
  });

  it("accepts the application's own pages, reads and tools", () => {
    expect(isCrossSiteWrite(request("POST", { "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isCrossSiteWrite(request("POST", { origin: "https://asso.example" }))).toBe(false);
    expect(isCrossSiteWrite(request("GET", { "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isCrossSiteWrite(request("POST", {}))).toBe(false);
  });
});

describe("isTooLarge", () => {
  it("refuses changes larger than any form of the application", () => {
    const big = String(MAX_API_BODY_BYTES + 1);
    expect(isTooLarge(request("POST", { "content-length": big }))).toBe(true);
    expect(isTooLarge(request("PUT", { "content-length": "2000" }))).toBe(false);
    expect(isTooLarge(request("GET", { "content-length": big }))).toBe(false);
    expect(isTooLarge(request("POST", {}))).toBe(false);
  });
});
