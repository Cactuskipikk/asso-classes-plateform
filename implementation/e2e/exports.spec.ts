import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("the office downloads the Excel and PowerPoint reports", async ({ page }) => {
  await signIn(page, "admin");
  for (const [url, type] of [
    ["/api/exports/excel", "spreadsheetml"],
    ["/api/exports/powerpoint", "presentationml"],
  ]) {
    const response = await page.request.get(url);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain(type);
    expect((await response.body()).subarray(0, 2).toString()).toBe("PK");
    // Samples to open by hand, on the demonstration data.
    writeFileSync(`test-results/rapport.${type === "presentationml" ? "pptx" : "xlsx"}`, await response.body());
  }
});

test("the Reports page shows the totals of the exports", async ({ page }) => {
  await signIn(page, "admin");
  const { totals } = await (await page.request.get("/api/reports")).json();
  await page.goto("/fr/dashboard/reports");
  await expect(page.getByTestId("total-sessionsHeld")).toHaveText(String(totals.sessionsHeld));
  await expect(page.getByTestId("total-presences")).toHaveText(String(totals.presences));
  await expect(page.getByText("Heures de cours données")).toBeVisible();
  await page.screenshot({ path: "test-results/reports.png", fullPage: true });

  // One discipline: the page and both exports follow it.
  await page.getByRole("combobox", { name: "Discipline" }).click();
  await page.getByRole("option", { name: "Cours collectifs" }).click();
  const collective = (await (await page.request.get("/api/reports?discipline=collective")).json()).totals;
  await expect(page.getByTestId("total-sessionsHeld")).toHaveText(String(collective.sessionsHeld));
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter vers Excel" }).click();
  expect((await download).url()).toContain("discipline=collective");
});
