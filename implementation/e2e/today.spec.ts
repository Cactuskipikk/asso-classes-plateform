import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("the office sees the day at the centre first", async ({ page }) => {
  await signIn(page, "admin");
  const { today } = await (await page.request.get("/api/dashboard")).json();
  await page.goto("/fr/dashboard");
  const region = page.getByRole("region", { name: "Aujourd'hui" });
  await expect(region).toBeVisible();
  if (today.sessions === 0) {
    // A day without course says so, rather than 0 %.
    await expect(region).not.toContainText("%");
  } else {
    await expect(region.getByTestId("today-todayPresent")).toHaveText(String(today.present));
    await expect(region.getByTestId("today-todayAbsent")).toHaveText(String(today.absent));
  }
  await expect(page.getByText("Présence sur l'année")).toBeVisible();
  await page.screenshot({ path: "test-results/today.png" });
});
