import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  clearAttempts,
  returnAttempt,
  takeAttempt,
} from "@/lib/rate-limit";

// Compared when the account does not exist, so both cases take as long.
const UNKNOWN_ACCOUNT_HASH = bcrypt.hashSync("unknown-account", 10);

/** Why a sign-in failed. Sent to the login page, which translates it. */
export type SignInFailure =
  | "invalid"
  | "rate_limited"
  | "registration_pending"
  | "registration_rejected";

export async function checkCredentials(
  email: string,
  password: string,
  address: string | null
) {
  const allowed = await Promise.all([
    takeAttempt("accountSignIn", email),
    address ? takeAttempt("addressSignIn", address) : true,
  ]);
  if (allowed.includes(false)) return { failure: "rate_limited" as const };

  const find = (value: string) =>
    prisma.user.findUnique({ where: { email: value }, omit: { password: false } });
  // Registrations store lower-case emails; older accounts may not.
  const user =
    (await find(email.trim())) ?? (await find(email.trim().toLowerCase()));

  const valid = await bcrypt.compare(
    password,
    user?.password ?? UNKNOWN_ACCOUNT_HASH
  );
  if (!user || !valid) return { failure: "invalid" as const };

  // The password is right: these attempts were not guesses.
  await Promise.all([
    clearAttempts("accountSignIn", email),
    address && returnAttempt("addressSignIn", address),
  ]);

  if (user.registrationStatus === "PENDING") {
    return { failure: "registration_pending" as const };
  }
  if (user.registrationStatus === "REJECTED") {
    return { failure: "registration_rejected" as const };
  }
  if (!user.active) return { failure: "invalid" as const };

  return { user };
}
