import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("the office sets the year's fees and a reduced rate, and sees who to remind", async ({ page }) => {
  await signIn(page, "admin");
  const before = await (await page.request.get("/api/fees")).json();
  const yusuf = before.students.find((s: { firstName: string }) => s.firstName === "Yusuf");
  const year = before.year;

  try {
    await page.goto("/fr/dashboard/payments");

    // Paid by term: three periods, September to December first.
    await page.getByLabel("Rythme de paiement").click();
    await page.getByRole("option", { name: "Chaque trimestre" }).click();
    await page.getByLabel("Montant par trimestre").fill("120");
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(page.getByText(/^Périodes : .+ · .+ · .+$/)).toBeVisible();

    // A reduced rate, decided by the office.
    await page.getByRole("button", { name: "Tarif de Yusuf Ozturk" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Tarif").click();
    await page.getByRole("option", { name: "Réduit" }).click();
    await dialog.getByLabel("Montant réduit par période").fill("60");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("cell", { name: "Réduit (60.00 €)" })).toBeVisible();

    // The reminder list gives the parent's contact.
    const reminders = page.locator("#relance");
    await expect(reminders.getByText("Yusuf Ozturk")).toBeVisible();
    await expect(reminders.getByRole("link", { name: "parent@mustafa.edu" }).first()).toBeVisible();
    await page.screenshot({ path: "test-results/fees.png", fullPage: true });
  } finally {
    // The database is shared by the other tests.
    await page.request.put(`/api/school-years/${year.id}/fees`, {
      data: { feeRhythm: year.feeRhythm, feeAmount: year.feeAmount, feeMonths: year.feeMonths },
    });
    await page.request.put(`/api/students/${yusuf.studentId}/fee`, {
      data: {
        schoolYearId: year.id,
        tariff: yusuf.tariff,
        reducedAmount: yusuf.reducedAmount,
        startDate: null,
      },
    });
  }
});
