import { prisma } from "@/lib/prisma";
import type { z } from "zod";
import type { boardMemberSchema } from "@/lib/validations";

/** What is stored, or null when the linked account is not an active one. */
export async function boardMemberData(input: z.infer<typeof boardMemberSchema>) {
  if (input.userId) {
    const account = await prisma.user.findFirst({ where: { id: input.userId, active: true } });
    if (!account) return null;
  }
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    position: input.position || null,
    startDate: new Date(input.startDate),
    endDate: input.endDate ? new Date(input.endDate) : null,
    userId: input.userId ?? null,
  };
}
