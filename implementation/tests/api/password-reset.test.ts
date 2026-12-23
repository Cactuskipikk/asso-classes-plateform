import { beforeEach, describe, expect, it, vi } from "vitest";
import * as forgot from "@/app/api/auth/forgot-password/route";
import * as reset from "@/app/api/auth/reset-password/route";
import * as childPassword from "@/app/api/students/[id]/password/route";
import * as myPassword from "@/app/api/users/me/password/route";
import { testOutbox } from "@/lib/email/transport";
import { RESET_VALID_MS } from "@/lib/password-reset";
import { prisma } from "@/lib/prisma";
import { checkCredentials } from "@/lib/sign-in";
import bcrypt from "bcryptjs";
import { call, signInAs } from "../support/api";
import { createSchool, resetDatabase, type School } from "../support/fixtures";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

let school: School;
const NEW = "Nouveau-Mot2passe";

const ask = (email: string, locale = "fr") =>
  call(forgot.POST, { method: "POST", body: { email, locale } });
const tokenOf = (text: string) => /token=([\w-]+)/.exec(text)?.[1] ?? "";
const choose = (token: string, password = NEW) =>
  call(reset.POST, { method: "POST", body: { token, password } });
const versionOf = async (id: string) =>
  (await prisma.user.findUniqueOrThrow({ where: { id }, select: { sessionVersion: true } })).sessionVersion;
const signsIn = async (email: string, password: string) =>
  !(await checkCredentials(email, password, null)).failure;

beforeEach(async () => {
  await resetDatabase();
  school = await createSchool();
  testOutbox.length = 0;
});

describe("a forgotten password (053)", () => {
  it("sends a single-use link, and answers the same for an unknown address", async () => {
    const unknown = await ask("personne@example.test");
    const known = await ask(school.a.parent.email.toUpperCase(), "tr");
    expect(unknown.status).toBe(200);
    expect(known.body).toEqual(unknown.body);
    expect(testOutbox).toHaveLength(1);
    const [email] = testOutbox;
    expect(email.to).toBe(school.a.parent.email);
    expect(email.html).toContain("/tr/reset-password?token=");
    // Only a hash is kept: the token is in the email alone.
    const stored = await prisma.passwordReset.findFirstOrThrow();
    expect(stored.tokenHash).not.toContain(tokenOf(email.text));

    const before = await versionOf(school.a.parent.id);
    expect((await choose(tokenOf(email.text), "faible")).status).toBe(400);
    expect((await choose(tokenOf(email.text))).status).toBe(200);
    expect(await versionOf(school.a.parent.id)).toBe(before + 1);
    expect(await signsIn(school.a.parent.email, NEW)).toBe(true);
    // Used once only.
    expect((await choose(tokenOf(email.text))).body).toEqual({ error: "invalid_token" });
  });

  it("refuses an expired link, and is limited per account", async () => {
    await ask(school.a.parent.email);
    await prisma.passwordReset.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await choose(tokenOf(testOutbox[0].text))).status).toBe(400);
    expect(RESET_VALID_MS).toBe(60 * 60 * 1000);

    await ask(school.a.parent.email);
    await ask(school.a.parent.email);
    await ask(school.a.parent.email);
    // 3 links an hour per account: the 4th asks were silently dropped.
    expect(testOutbox).toHaveLength(3);
  });

  it("sends nothing to a registration waiting for approval", async () => {
    await prisma.user.update({ where: { id: school.a.parent.id }, data: { registrationStatus: "PENDING" } });
    await ask(school.a.parent.email);
    expect(testOutbox).toHaveLength(0);
  });
});

describe("changing a password", () => {
  it("needs the current one, then ends every session", async () => {
    signInAs(school.a.teacher);
    const wrong = await call(myPassword.PUT, { body: { currentPassword: "mauvais", password: NEW } });
    expect(wrong.body).toEqual({ error: "wrong_password" });

    await prisma.user.update({
      where: { id: school.a.teacher.id },
      data: { password: await bcrypt.hash("Ancien-Mot1passe", 10) },
    });
    const before = await versionOf(school.a.teacher.id);
    const done = await call(myPassword.PUT, { body: { currentPassword: "Ancien-Mot1passe", password: NEW } });
    expect(done.status).toBe(200);
    expect(await versionOf(school.a.teacher.id)).toBe(before + 1);
    expect(await signsIn(school.a.teacher.email, NEW)).toBe(true);
  });

  it("of a child is chosen by their own parent only", async () => {
    const put = (password = NEW) =>
      call(childPassword.PUT, { params: { id: school.a.student.id }, body: { password } });
    signInAs(school.b.parent);
    expect((await put()).status).toBe(403);
    signInAs(school.a.teacher);
    expect((await put()).status).toBe(403);
    signInAs(school.a.parent);
    expect((await put("court")).status).toBe(400);
    expect((await put()).status).toBe(200);
    expect(await signsIn(school.a.student.email, NEW)).toBe(true);
  });
});
