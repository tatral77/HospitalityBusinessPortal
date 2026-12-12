-- AlterTable
ALTER TABLE "VendorInvoice" ADD COLUMN     "customerNumber" TEXT,
ADD COLUMN     "deliveryDate" TIMESTAMP(3),
ADD COLUMN     "glSummary" JSONB,
ADD COLUMN     "originalInvoiceNo" TEXT;

