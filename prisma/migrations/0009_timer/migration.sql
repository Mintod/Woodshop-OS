-- Productivity timer: target times per piece or stage, and timed runs.
-- CreateTable
CREATE TABLE "WorkStandard" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "targetMinutes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "WorkStandard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimerRun" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "standardId" TEXT NOT NULL,
    "pieces" INTEGER NOT NULL DEFAULT 1,
    "targetMinutes" INTEGER,
    "jobRef" TEXT,
    "userId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pausedAt" TIMESTAMP(3),
    "pausedSeconds" INTEGER NOT NULL DEFAULT 0,
    "finishedAt" TIMESTAMP(3),
    "workedMinutes" INTEGER,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "TimerRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkStandard_facilityId_name_key" ON "WorkStandard"("facilityId", "name");

-- CreateIndex
CREATE INDEX "TimerRun_facilityId_finishedAt_idx" ON "TimerRun"("facilityId", "finishedAt");

-- CreateIndex
CREATE INDEX "TimerRun_userId_finishedAt_idx" ON "TimerRun"("userId", "finishedAt");

-- AddForeignKey
ALTER TABLE "TimerRun" ADD CONSTRAINT "TimerRun_standardId_fkey" FOREIGN KEY ("standardId") REFERENCES "WorkStandard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

