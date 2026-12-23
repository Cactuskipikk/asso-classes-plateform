-- DropForeignKey
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_userId_fkey";

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "dedupeKey" TEXT,
ADD COLUMN     "emailStatus" TEXT,
ADD COLUMN     "link" TEXT,
ADD COLUMN     "params" JSONB,
ADD COLUMN     "pushStatus" TEXT,
ALTER COLUMN "title" SET DEFAULT '',
ALTER COLUMN "message" SET DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_dedupeKey_key" ON "Notification"("userId", "dedupeKey");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
