import { expect, type Page } from "@playwright/test";

export const accounts = {
  admin: { email: "admin@mustafa.edu", password: "Admin123!" },
  teacher: { email: "teacher1@mustafa.edu", password: "Teacher123!" },
  parent: { email: "parent@mustafa.edu", password: "Parent123!" },
  student: { email: "student1@mustafa.edu", password: "Student123!" },
};

export async function signIn(page: Page, account: keyof typeof accounts) {
  await signInWith(page, accounts[account]);
}

export async function signInWith(page: Page, account: { email: string; password: string }) {
  await page.goto("/fr/login");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/**
 * A teacher with no other course, for a test that needs a course all day
 * long: a seeded teacher could have a real course that day, and a teacher
 * cannot be in two places at once.
 */
export async function createTeacher(admin: Page, firstName: string, lastName: string) {
  const account = {
    email: `${firstName}.${lastName}@example.test`.toLowerCase(),
    password: "Professeur123!",
  };
  const response = await admin.request.post("/api/teachers", {
    data: { ...account, firstName, lastName, teacherType: "TITULAR" },
  });
  expect(response.ok()).toBe(true);
  return { ...account, id: (await response.json()).id as string };
}
