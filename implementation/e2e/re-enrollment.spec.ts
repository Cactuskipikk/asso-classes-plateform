import { expect, test } from "@playwright/test";
import { signIn } from "./support";

test("a family re-enrols its children and the office places them", async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, "admin");
  const students = await (await admin.request.get("/api/students")).json();
  const classOf = (first: string) =>
    students.find((s: { firstName: string }) => s.firstName === first).class.name as string;
  const yusufClass = classOf("Yusuf");
  const zeynepClass = classOf("Zeynep");

  // The office opens the campaign.
  await admin.goto("/fr/dashboard/registrations");
  await admin.getByRole("button", { name: "Ouvrir la réinscription" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Ouvrir la réinscription" }).click();
  await expect(admin.getByText(/Sans réponse : \d+/)).toBeVisible();

  // The parent answers for each child, and may change their mind.
  const parent = await (await browser.newContext()).newPage();
  await signIn(parent, "parent");
  await parent.goto("/fr/dashboard/children");
  const family = parent.getByRole("region", { name: /^Réinscription/ });
  const yusuf = family.getByRole("group", { name: "Yusuf Ozturk" });
  const zeynep = family.getByRole("group", { name: "Zeynep Ozturk" });
  await yusuf.getByRole("button", { name: "Réinscrire", exact: true }).click();
  await expect(yusuf.getByText("Confirmé, en attente de l'école")).toBeVisible();
  await zeynep.getByRole("button", { name: "Ne pas réinscrire" }).click();
  await expect(zeynep.getByText("Non réinscrit")).toBeVisible();
  await zeynep.getByRole("button", { name: "Réinscrire", exact: true }).click();
  await expect(zeynep.getByText("Confirmé, en attente de l'école")).toBeVisible();
  await parent.screenshot({ path: "test-results/re-enrollment-family.png" });

  // The office places each confirmed child in a class.
  await admin.reload();
  const office = admin.getByRole("region", { name: /^Réinscription/ });
  for (const [name, className] of [
    ["Yusuf Ozturk", yusufClass],
    ["Zeynep Ozturk", zeynepClass],
  ]) {
    const row = office.getByRole("group", { name });
    await row.getByRole("combobox").click();
    await admin.getByRole("option", { name: className }).click();
    await row.getByRole("button", { name: "Valider" }).click();
    await expect(row).toHaveCount(0);
  }
  await expect(admin.getByText(/Réinscrits : 2/)).toBeVisible();

  await parent.reload();
  await expect(yusuf.getByText(`Réinscrit en ${yusufClass}`)).toBeVisible();
});
