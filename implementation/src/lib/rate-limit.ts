import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

const MINUTE = 60 * 1000;

/**
 * Accounts are limited strictly. Addresses are limited loosely, because many
 * families may share the centre's Wi-Fi.
 */
export const LIMITS = {
  accountSignIn: { max: 5, windowMs: 15 * MINUTE },
  addressSignIn: { max: 50, windowMs: 15 * MINUTE },
  addressRegistration: { max: 30, windowMs: 60 * MINUTE },
  // "Forgotten password" links (053): few per account, so no one is flooded.
  accountReset: { max: 3, windowMs: 60 * MINUTE },
  addressReset: { max: 20, windowMs: 60 * MINUTE },
} as const;

type LimitName = keyof typeof LIMITS;

/** Emails and addresses are only stored as hashes. */
function keyFor(name: LimitName, value: string) {
  const hash = createHash("sha256").update(value.trim().toLowerCase());
  return `${name}:${hash.digest("hex")}`;
}

/**
 * Counts one attempt and tells whether it is allowed. The count is written
 * before the password is checked, so parallel requests cannot slip through.
 */
export async function takeAttempt(name: LimitName, value: string) {
  const { max, windowMs } = LIMITS[name];
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowMs);
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimit" ("key", "count", "expiresAt")
    VALUES (${keyFor(name, value)}, 1, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN 1
                     ELSE "RateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN ${expiresAt}
                         ELSE "RateLimit"."expiresAt" END
    RETURNING "count"`;
  return rows[0].count <= max;
}

/** Forgets the failures of an account after a successful sign-in. */
export async function clearAttempts(name: LimitName, value: string) {
  await prisma.rateLimit.deleteMany({
    where: {
      OR: [{ key: keyFor(name, value) }, { expiresAt: { lte: new Date() } }],
    },
  });
}

/** Gives back an attempt that turned out to be legitimate. */
export async function returnAttempt(name: LimitName, value: string) {
  await prisma.rateLimit.updateMany({
    where: { key: keyFor(name, value), count: { gt: 0 } },
    data: { count: { decrement: 1 } },
  });
}

/** The hosting provider sets these headers; null when it does not. */
export function clientAddress(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0].trim();
  return forwarded || headers.get("x-real-ip") || null;
}
