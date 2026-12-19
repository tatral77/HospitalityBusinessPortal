-- CreateTable
CREATE TABLE "SalesForecastUpload" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "forecastYear" INTEGER NOT NULL,
    "uploadedById" TEXT,
    "uploadedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesForecastUpload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesForecast" (
    "id" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "priorBase" DOUBLE PRECISION,
    "conservative" DOUBLE PRECISION NOT NULL,
    "base" DOUBLE PRECISION NOT NULL,
    "optimistic" DOUBLE PRECISION NOT NULL,
    "selected" DOUBLE PRECISION NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesForecast_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SalesForecastUpload_storeId_createdAt_idx" ON "SalesForecastUpload"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "SalesForecast_storeId_weekId_idx" ON "SalesForecast"("storeId", "weekId");

-- CreateIndex
CREATE INDEX "SalesForecast_uploadId_idx" ON "SalesForecast"("uploadId");

-- AddForeignKey
ALTER TABLE "SalesForecastUpload" ADD CONSTRAINT "SalesForecastUpload_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesForecast" ADD CONSTRAINT "SalesForecast_uploadId_fkey" FOREIGN KEY ("uploadId") REFERENCES "SalesForecastUpload"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesForecast" ADD CONSTRAINT "SalesForecast_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesForecast" ADD CONSTRAINT "SalesForecast_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Only one current forecast per store and week (older uploads stay as history).
CREATE UNIQUE INDEX "SalesForecast_storeId_weekId_active_key" ON "SalesForecast"("storeId", "weekId") WHERE "active";
