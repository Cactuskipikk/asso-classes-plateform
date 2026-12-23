import { prisma } from "@/lib/prisma";
import type { PaymentInput } from "@/lib/validations";

/**
 * A payment's rate and amount (022): the student's rate for the year unless
 * one is given; the free rate is always 0 €, the others need an amount.
 * Returns null when the amount is missing.
 */
export async function paymentValues(data: PaymentInput, schoolYearId: string) {
  const fee = data.type
    ? null
    : await prisma.studentFee.findUnique({
        where: { studentId_schoolYearId: { studentId: data.studentId, schoolYearId } },
        select: { tariff: true },
      });
  const type = data.type ?? fee?.tariff ?? "NORMAL";
  if (type === "FREE") return { type, amount: 0 };
  if (!data.amount || data.amount <= 0) return null;
  return { type, amount: Math.round(data.amount * 100) / 100 };
}
