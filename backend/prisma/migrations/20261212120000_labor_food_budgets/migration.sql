-- CreateTable
CREATE TABLE "WeeklyBudget" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "projectedSales" DOUBLE PRECISION NOT NULL,
    "laborPct" DOUBLE PRECISION NOT NULL,
    "laborBudget" DOUBLE PRECISION NOT NULL,
    "foodPct" DOUBLE PRECISION NOT NULL,
    "foodBudget" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,
    "setById" TEXT,
    "setByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaborBudgetApproval" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "requestedByName" TEXT NOT NULL,
    "scheduledLabor" DOUBLE PRECISION NOT NULL,
    "laborBudget" DOUBLE PRECISION NOT NULL,
    "overage" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approvedLimit" DOUBLE PRECISION,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaborBudgetApproval_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyBudget_storeId_weekId_key" ON "WeeklyBudget"("storeId", "weekId");

-- CreateIndex
CREATE INDEX "LaborBudgetApproval_storeId_weekId_idx" ON "LaborBudgetApproval"("storeId", "weekId");

-- AddForeignKey
ALTER TABLE "WeeklyBudget" ADD CONSTRAINT "WeeklyBudget_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyBudget" ADD CONSTRAINT "WeeklyBudget_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaborBudgetApproval" ADD CONSTRAINT "LaborBudgetApproval_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaborBudgetApproval" ADD CONSTRAINT "LaborBudgetApproval_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

