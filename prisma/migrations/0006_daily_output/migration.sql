-- Daily dashboard: one row of production numbers per facility per day.
CREATE TABLE "DailyOutput" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "pieces" INTEGER NOT NULL,
    "people" INTEGER NOT NULL,
    "hours" DECIMAL(8,2) NOT NULL,
    "dollars" DECIMAL(12,2),
    "note" TEXT,
    "targetPieces" DECIMAL(8,2),
    "targetDollarsPerHour" DECIMAL(10,2),
    "targetMinutesPerPiece" DECIMAL(10,2),
    "enteredById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyOutput_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DailyOutput_facilityId_date_key" ON "DailyOutput"("facilityId", "date");
