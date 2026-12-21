-- Quality tool: defect and lost-time log, editable reasons, and solved problems.
-- CreateTable
CREATE TABLE "QualityType" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DEFECT',
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "QualityType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QualityEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "foundInId" TEXT,
    "originId" TEXT,
    "pieces" INTEGER NOT NULL DEFAULT 1,
    "minutesLost" INTEGER NOT NULL DEFAULT 0,
    "materialCost" DECIMAL(10,2),
    "jobRef" TEXT,
    "note" TEXT,
    "photoId" TEXT,
    "loggedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "QualityEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QualityFix" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "solvedById" TEXT,
    "solvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QualityFix_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QualityType_facilityId_kind_name_key" ON "QualityType"("facilityId", "kind", "name");

-- CreateIndex
CREATE INDEX "QualityEntry_facilityId_createdAt_idx" ON "QualityEntry"("facilityId", "createdAt");

-- CreateIndex
CREATE INDEX "QualityFix_facilityId_solvedAt_idx" ON "QualityFix"("facilityId", "solvedAt");

-- AddForeignKey
ALTER TABLE "QualityEntry" ADD CONSTRAINT "QualityEntry_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "QualityType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityFix" ADD CONSTRAINT "QualityFix_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "QualityType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

