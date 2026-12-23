-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isAdmin" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AdminRightChange" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "changedById" TEXT,
    "granted" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminRightChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminRightChange_userId_idx" ON "AdminRightChange"("userId");

-- CreateIndex
CREATE INDEX "AdminRightChange_createdAt_idx" ON "AdminRightChange"("createdAt");

-- AddForeignKey
ALTER TABLE "AdminRightChange" ADD CONSTRAINT "AdminRightChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminRightChange" ADD CONSTRAINT "AdminRightChange_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

