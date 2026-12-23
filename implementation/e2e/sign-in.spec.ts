import { expect, test } from "@playwright/test";
import { signIn } from "./support";

const landmarks = {
  admin: "Actions rapides",
  teacher: "Yusuf Ozturk",
  parent: "Zeynep Ozturk",
  student: "Récitation Sourate Al-Fatiha",
} as const;

for (const role of Object.keys(landmarks) as Array<keyof typeof landmarks>) {
  test(`${role} signs in and sees their dashboard`, async ({ page }) => {
    await signIn(page, role);
    await expect(page.getByText(landmarks[role]).first()).toBeVisible();
  });
}

test("a wrong password is refused", async ({ page }) => {
  await page.goto("/fr/login");
  await page.locator('input[type="email"]').fill("admin@mustafa.edu");
  await page.locator('input[type="password"]').fill("Mauvais123!");
  await page.locator('button[type="submit"]').click();
  await expect(page.getByText(/incorrect|invalide/i)).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
