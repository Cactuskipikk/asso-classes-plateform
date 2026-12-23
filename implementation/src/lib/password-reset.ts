import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { createTranslator } from "next-intl";
import { messagesFor, renderEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/transport";
import { prisma } from "@/lib/prisma";
import { clearAttempts, takeAttempt } from "@/lib/rate-limit";

/** A link is valid for an hour, once (053). */
export const RESET_VALID_MS = 60 * 60 * 1000;

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Sends a link to choose a new password. The answer is the same whether the
 * account exists or not, so nobody can find out who has an account.
 */
export async function requestPasswordReset(email: string, locale: string, address: string | null) {
  const allowed = await Promise.all([
    takeAttempt("accountReset", email),
    address ? takeAttempt("addressReset", address) : true,
  ]);
  if (allowed.includes(false)) return;

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: email.trim(), mode: "insensitive" },
      active: true,
      registrationStatus: { notIn: ["PENDING", "REJECTED"] },
    },
    select: { id: true, email: true, firstName: true, lastName: true, locale: true },
  });
  if (!user || user.email.endsWith(".invalid")) return;

  const token = randomBytes(32).toString("base64url");
  await prisma.passwordReset.create({
    data: { userId: user.id, tokenHash: hashOf(token), expiresAt: new Date(Date.now() + RESET_VALID_MS) },
  });

  // The language of the page where it was asked, else the account's.
  const { locale: lang, messages } = await messagesFor(locale || user.locale);
  const t = createTranslator({ locale: lang, messages, namespace: "passwordReset" }) as unknown as (
    key: string
  ) => string;
  const content = await renderEmail({
    locale: lang,
    title: t("emailTitle"),
    body: [t("emailBody"), t("emailIgnore")],
    link: `/reset-password?token=${token}`,
    action: t("emailAction"),
    footer: false,
  });
  const sent = await sendEmail({ to: user.email, toName: `${user.firstName} ${user.lastName}`, ...content });
  if (!sent.ok) console.error("Password reset email failed", sent.error);
}

export type ResetFailure = "invalid_token";

/** Sets the new password with a valid link, and signs out everywhere. */
export async function resetPassword(token: string, password: string) {
  const reset = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashOf(token) },
    include: { user: { select: { id: true, email: true, active: true } } },
  });
  if (!reset || reset.usedAt || reset.expiresAt <= new Date() || !reset.user.active) {
    return { ok: false as const, failure: "invalid_token" as const };
  }
  // Used once only, even when two requests arrive together.
  const claimed = await prisma.passwordReset.updateMany({
    where: { id: reset.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claimed.count === 0) return { ok: false as const, failure: "invalid_token" as const };

  await setPassword(reset.user.id, password);
  await prisma.passwordReset.deleteMany({ where: { userId: reset.user.id, usedAt: null } });
  // The person may sign in again at once, even after failed attempts.
  await clearAttempts("accountSignIn", reset.user.email);
  return { ok: true as const };
}

/** A new password; every open session of the account ends (sessionVersion). */
export async function setPassword(userId: string, password: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { password: await bcrypt.hash(password, 10), sessionVersion: { increment: 1 } },
  });
}

/** Checks a person's current password, limited like a sign-in. */
export async function checkCurrentPassword(userId: string, password: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, password: true },
  });
  if (!(await takeAttempt("accountSignIn", user.email))) return "rate_limited" as const;
  if (!(await bcrypt.compare(password, user.password))) return "wrong_password" as const;
  await clearAttempts("accountSignIn", user.email);
  return "ok" as const;
}
