import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("the office finds a student whatever the case, accents or name order", async ({ page }) => {
  await signIn(page, "admin");
  await page.goto("/fr/dashboard/students");
  const box = page.getByPlaceholder("Rechercher");
  const yusuf = page.getByRole("cell", { name: "student1@mustafa.edu" });
  const zeynep = page.getByRole("cell", { name: "student2@mustafa.edu" });
  await expect(zeynep).toBeVisible();
  for (const search of ["yusuf", "YUSUF", "öztürk yusuf"]) {
    await box.fill(search);
    await expect(yusuf).toBeVisible();
    await expect(zeynep).toBeHidden();
  }
  await box.fill("yusuf martin");
  await expect(page.getByText("Aucun résultat")).toBeVisible();
});
