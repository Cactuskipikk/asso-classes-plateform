-- AlterTable
ALTER TABLE "Payment" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(10,2);

-- AlterTable
ALTER TABLE "SchoolYear" ADD COLUMN     "feeAmount" DECIMAL(10,2),
ADD COLUMN     "feeMonths" INTEGER[] DEFAULT ARRAY[9, 10, 11, 12, 1, 2, 3, 4, 5, 6]::INTEGER[],
ADD COLUMN     "feeRhythm" TEXT NOT NULL DEFAULT 'MONTHLY';

-- CreateTable
CREATE TABLE "StudentFee" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "tariff" TEXT NOT NULL DEFAULT 'NORMAL',
    "reducedAmount" DECIMAL(10,2),
    "startDate" TIMESTAMP(3),
    "alertedFor" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentFee_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentFee_schoolYearId_idx" ON "StudentFee"("schoolYearId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentFee_studentId_schoolYearId_key" ON "StudentFee"("studentId", "schoolYearId");

-- AddForeignKey
ALTER TABLE "StudentFee" ADD CONSTRAINT "StudentFee_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentFee" ADD CONSTRAINT "StudentFee_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "SchoolYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Existing data: a student with a free or reduced payment keeps that rate
-- for the year (free first, then the latest reduced amount).
INSERT INTO "StudentFee" ("id", "studentId", "schoolYearId", "tariff", "reducedAmount", "updatedAt")
SELECT DISTINCT ON (p."studentId", p."schoolYearId")
  'fee' || md5(p."id"), p."studentId", p."schoolYearId", p."type",
  CASE WHEN p."type" = 'REDUCED' THEN p."amount" END, CURRENT_TIMESTAMP
FROM "Payment" p
WHERE p."type" IN ('FREE', 'REDUCED')
ORDER BY p."studentId", p."schoolYearId", (p."type" = 'FREE') DESC, p."date" DESC;
