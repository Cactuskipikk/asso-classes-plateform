/**
 * Creates the first administrator. Credentials are read from the environment
 * so that nothing is hard-coded:
 *
 *   ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRST_NAME, ADMIN_LAST_NAME
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { passwordSchema } from "../src/lib/validations";

const schema = z.object({
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: passwordSchema,
  ADMIN_FIRST_NAME: z.string().min(1).max(100),
  ADMIN_LAST_NAME: z.string().min(1).max(100),
});

const prisma = new PrismaClient();

async function main() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (i) => `- ${i.path.join(".")}: ${i.message}`
    );
    throw new Error(`Invalid administrator details:\n${issues.join("\n")}`);
  }

  const data = parsed.data;
  const existing = await prisma.user.findUnique({
    where: { email: data.ADMIN_EMAIL },
    select: { id: true },
  });
  if (existing) {
    throw new Error("An account already uses this email. Nothing was changed.");
  }

  await prisma.user.create({
    data: {
      email: data.ADMIN_EMAIL,
      password: await bcrypt.hash(data.ADMIN_PASSWORD, 10),
      firstName: data.ADMIN_FIRST_NAME,
      lastName: data.ADMIN_LAST_NAME,
      role: "ADMIN",
    },
  });
  console.log(`Administrator created: ${data.ADMIN_EMAIL}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
