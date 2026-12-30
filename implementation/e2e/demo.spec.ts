import { expect, test } from "@playwright/test";

// The tests run in demo mode (playwright.config.ts): the database holds the seed.
test("the sign-in page lists the demo accounts, and one click signs in", async ({ page }) => {
  await page.goto("/fr/login");
  const demo = page.getByTestId("demo-accounts");
  await expect(demo.getByText("Site de démonstration")).toBeVisible();
  await expect(demo.getByRole("listitem")).toHaveCount(5);
  await expect(demo.getByText("admin@mustafa.edu · Admin123!")).toBeVisible();

  await demo.getByRole("listitem").filter({ hasText: "Parent" }).getByRole("button", { name: "Utiliser" }).click();
  await expect(page.locator('input[type="email"]')).toHaveValue("parent@mustafa.edu");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText("Zeynep Ozturk").first()).toBeVisible();
});
