import { expect, test } from "@playwright/test";

test("the privacy policy opens without an account and keeps the form filled in", async ({
  page,
  context,
}) => {
  await page.goto("/fr/register");
  await page.locator("#firstName").fill("Claire");
  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Politique de confidentialité" }).click();
  const policy = await opened;
  await expect(policy.getByRole("heading", { level: 1 })).toHaveText("Politique de confidentialité");
  await expect(policy.getByText("22 décembre 2026")).toBeVisible();
  await expect(policy.getByText(/gardés 10 ans avec le nom de l'enfant et du payeur/)).toBeVisible();
  await expect(page.locator("#firstName")).toHaveValue("Claire");
  await policy.screenshot({ path: "test-results/privacy.png", fullPage: true });

  for (const locale of ["en", "tr", "ar", "ku"]) {
    await policy.goto(`/${locale}/privacy`);
    await expect(policy.locator("section")).toHaveCount(8);
    await expect(policy.getByText("privacy.")).toHaveCount(0);
  }
  await policy.screenshot({ path: "test-results/privacy-ku.png" });
});
