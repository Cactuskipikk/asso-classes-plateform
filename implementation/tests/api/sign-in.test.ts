import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { LIMITS } from "@/lib/rate-limit";
import { checkCredentials } from "@/lib/sign-in";
import { createUser, resetDatabase } from "../support/fixtures";

const PASSWORD = "Correct123!";
let email: string;

beforeEach(async () => {
  await resetDatabase();
  const user = await createUser("PARENT");
  email = user.email;
  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(PASSWORD, 4) },
  });
});

const attempt = async (address: string, password: string, from = "10.0.0.1") =>
  (await checkCredentials(address, password, from)).failure ?? "ok";

async function fail(times: number, address = email) {
  for (let i = 0; i < times; i++) await attempt(address, "wrong");
}

describe("sign-in attempts", () => {
  it("block even the right password after five failures, until the delay ends", async () => {
    await fail(5);
    expect(await attempt(email, PASSWORD)).toBe("rate_limited");
    await prisma.rateLimit.updateMany({ data: { expiresAt: new Date(0) } });
    expect(await attempt(email, PASSWORD)).toBe("ok");
  });

  it("start again from zero after a success", async () => {
    await fail(4);
    expect(await attempt(email, PASSWORD)).toBe("ok");
    await fail(4);
    expect(await attempt(email, PASSWORD)).toBe("ok");
  });

  it("answer the same way when the account does not exist", async () => {
    const unknown = "nobody@example.test";
    expect(await attempt(unknown, "wrong")).toBe("invalid");
    expect(await attempt(email, "wrong")).toBe("invalid");
    await fail(4, unknown);
    expect(await attempt(unknown, "wrong")).toBe("rate_limited");
  });

  it("cannot be bypassed with parallel requests or letter case", async () => {
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        attempt(i % 2 ? email : email.toUpperCase(), "wrong")
      )
    );
    expect(results.filter((r) => r === "invalid")).toHaveLength(5);
  });

  it("are also limited per address, where successes do not count", async () => {
    for (let i = 0; i < 3; i++) await attempt(email, PASSWORD);
    const { max } = LIMITS.addressSignIn;
    await Promise.all(
      Array.from({ length: max }, (_, i) => attempt(`u${i}@example.test`, "wrong"))
    );
    expect(await attempt(email, PASSWORD)).toBe("rate_limited");
    expect(await attempt(email, PASSWORD, "10.0.0.2")).toBe("ok");
  });

  it("never store emails or addresses in clear", async () => {
    await fail(1);
    const rows = JSON.stringify(await prisma.rateLimit.findMany());
    expect(rows).not.toContain(email);
    expect(rows).not.toContain("10.0.0.1");
  });
});

describe("registration status", () => {
  it.each([
    ["PENDING", "registration_pending"],
    ["REJECTED", "registration_rejected"],
    ["APPROVED", "invalid"],
  ])("explains why an inactive %s account cannot sign in", async (status, failure) => {
    await prisma.user.update({
      where: { email },
      data: { active: false, registrationStatus: status },
    });
    expect(await attempt(email, PASSWORD)).toBe(failure);
    // The status is only revealed to someone who knows the password.
    expect(await attempt(email, "wrong")).toBe("invalid");
  });
});
