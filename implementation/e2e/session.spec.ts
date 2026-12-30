import { expect, test } from "@playwright/test";
import { signIn, uniqueLetters } from "./support";

test("a session lasts 24 hours and ends when the account is disabled", async ({
  browser,
}) => {
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, "admin");
  const email = `session.${uniqueLetters()}@example.test`;
  const created = await admin.request.post("/api/students", {
    data: {
      email,
      password: "Session123!",
      firstName: "Session",
      lastName: "Test",
      gender: "M",
      birthDate: "2016-01-01",
    },
  });
  const { id } = await created.json();

  const studentContext = await browser.newContext();
  const student = await studentContext.newPage();
  await student.goto("/fr/login");
  await student.locator('input[type="email"]').fill(email);
  await student.locator('input[type="password"]').fill("Session123!");
  await student.locator('button[type="submit"]').click();
  await expect(student).toHaveURL(/\/dashboard$/);

  const cookies = await studentContext.cookies();
  const cookie = cookies.find((c) => c.name.includes("session-token"));
  const hoursLeft = (cookie!.expires - Date.now() / 1000) / 3600;
  expect(hoursLeft).toBeGreaterThan(23);
  expect(hoursLeft).toBeLessThanOrEqual(24);

  expect((await student.request.get("/api/users/me")).status()).toBe(200);
  await admin.request.delete(`/api/students/${id}`);
  expect((await student.request.get("/api/users/me")).status()).toBe(401);
  // The page may already be redirecting while it loads: only wait for the start.
  await student.goto("/fr/dashboard", { waitUntil: "commit" }).catch((error: Error) => {
    if (!error.message.includes("interrupted by another navigation")) throw error;
  });
  await expect(student).toHaveURL(/\/login(\?expired=1)?$/);
});
