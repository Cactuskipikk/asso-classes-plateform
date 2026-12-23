import { PrismaClient } from "@prisma/client";
import type { ITXClientDenyList } from "@prisma/client/runtime/library";

/** Amounts are stored as decimals (022) and read as numbers of euros. */
const euros = (value: { toNumber(): number } | null) => (value === null ? null : value.toNumber());

function createPrismaClient() {
  // Password hashes are never read by default. The login code opts back in.
  return new PrismaClient({ omit: { user: { password: true } } }).$extends({
    result: {
      payment: {
        amount: { needs: { amount: true }, compute: (p) => p.amount.toNumber() },
      },
      schoolYear: {
        feeAmount: { needs: { feeAmount: true }, compute: (y) => euros(y.feeAmount) },
      },
      studentFee: {
        reducedAmount: { needs: { reducedAmount: true }, compute: (f) => euros(f.reducedAmount) },
      },
    },
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createPrismaClient>;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/** The client inside `prisma.$transaction`, with the same amounts as numbers. */
export type Tx = Omit<typeof prisma, ITXClientDenyList>;
