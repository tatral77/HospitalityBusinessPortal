-- AlterTable
ALTER TABLE "InventoryCount" ADD COLUMN     "netFoodPurchasesOverride" DOUBLE PRECISION,
ADD COLUMN     "netFoodPurchasesOverrideReason" TEXT,
ADD COLUMN     "netNonFoodPurchasesOverride" DOUBLE PRECISION,
ADD COLUMN     "netNonFoodPurchasesOverrideReason" TEXT;
