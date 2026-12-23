import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("pages cannot be framed and other sites cannot change data", async ({ page }) => {
  const response = await page.goto("/fr/login");
  const headers = response!.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");

  await signIn(page, "admin");
  const room = { data: { name: "Salle piégée" } };
  const forged = await page.request.post("/api/rooms", {
    ...room,
    headers: { origin: "https://evil.example" },
  });
  expect(forged.status()).toBe(403);
  const own = await page.request.post("/api/rooms", room);
  expect(own.status()).toBe(201);
  const broken = await page.request.post("/api/rooms", {
    data: "{not json",
    headers: { "content-type": "application/json" },
  });
  expect(broken.status()).toBe(400);
  const huge = await page.request.post("/api/rooms", {
    data: { name: "x".repeat(300 * 1024) },
  });
  expect(huge.status()).toBe(413);

  // Unknown languages are not served.
  expect((await page.goto("/xx/login"))!.status()).toBe(404);
});
