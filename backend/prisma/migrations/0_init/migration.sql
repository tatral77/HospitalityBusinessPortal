-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'DIR_OPS', 'ACCOUNTANT', 'GM', 'MUM', 'SHIFT_MGR', 'VIEWER');

-- CreateEnum
CREATE TYPE "RecapStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REVIEWED', 'LOCKED');

-- CreateEnum
CREATE TYPE "ApprovalLevel" AS ENUM ('GM', 'DIR_OPS', 'OWNER');

-- CreateEnum
CREATE TYPE "ApprovalDecision" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'PAID', 'BOOKED');

-- CreateTable
CREATE TABLE "Entity" (
    "id" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "adpCompanyCode" TEXT NOT NULL,
    "einLast4" TEXT,
    "bankAccounts" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Entity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Store" (
    "id" TEXT NOT NULL,
    "storeNo" TEXT NOT NULL,
    "dennysRestaurantNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "hiringEmail" TEXT,
    "gmName" TEXT,
    "secondaryContact" TEXT,
    "entityId" TEXT NOT NULL,
    "openedOn" TIMESTAMP(3),
    "targetLaborPct" DOUBLE PRECISION NOT NULL DEFAULT 28.0,
    "targetFoodPct" DOUBLE PRECISION NOT NULL DEFAULT 27.0,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Store_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT,
    "primaryRole" "Role" NOT NULL DEFAULT 'GM',
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "outOfOfficeDelegateId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserStoreRole" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "isHomeStore" BOOLEAN NOT NULL DEFAULT false,
    "startOn" TIMESTAMP(3),
    "endOn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserStoreRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignupRequest" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "requestedRole" "Role" NOT NULL DEFAULT 'GM',
    "requestedStoreNo" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionComment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignupRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DennysWeek" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "weekNo" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "periodNo" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "DennysWeek_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyRecap" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "netSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "laborSystem" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "mclaneTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "mclaneFood" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "produce" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "RecapStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedById" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "lockedById" TEXT,
    "lockedAt" TIMESTAMP(3),
    "reopenReason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyRecap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaidOutNature" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "affectsFoodCost" BOOLEAN NOT NULL DEFAULT false,
    "affectsLabor" BOOLEAN NOT NULL DEFAULT false,
    "requiresEmp" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PaidOutNature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaidInNature" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "affectsFoodCost" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PaidInNature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaidOut" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "recapId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "natureId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "employeeName" TEXT,
    "receiptFileName" TEXT,
    "receiptDataUrl" TEXT,
    "entryType" TEXT NOT NULL DEFAULT 'MANUAL',
    "approvalRequiredLevel" "ApprovalLevel" NOT NULL,
    "approvalStatus" "ApprovalDecision" NOT NULL DEFAULT 'PENDING',
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalComment" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaidOut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaidIn" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "recapId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "natureId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaidIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashDeposit" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "recapId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "depositDue" DOUBLE PRECISION NOT NULL,
    "depositMade" DOUBLE PRECISION NOT NULL,
    "overShort" DOUBLE PRECISION NOT NULL,
    "comment" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashDeposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseRequest" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "invoiceNumber" TEXT,
    "receiptFileName" TEXT,
    "requiredLevel" "ApprovalLevel" NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'SUBMITTED',
    "isOwnerSelfAppr" BOOLEAN NOT NULL DEFAULT false,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalComment" TEXT,
    "paidById" TEXT,
    "paidOn" TIMESTAMP(3),
    "paymentMethod" TEXT,
    "paymentRef" TEXT,
    "bookedById" TEXT,
    "bookedAt" TIMESTAMP(3),
    "glCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpenseRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Approval" (
    "id" TEXT NOT NULL,
    "objectType" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "levelRequired" "ApprovalLevel" NOT NULL,
    "decidedById" TEXT,
    "decision" "ApprovalDecision" NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "comment" TEXT,

    CONSTRAINT "Approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Memo" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "targetAllStores" BOOLEAN NOT NULL DEFAULT true,
    "storeIds" TEXT[],
    "signedByName" TEXT NOT NULL,
    "signedByTitle" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Memo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemoAck" (
    "id" TEXT NOT NULL,
    "memoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "storeId" TEXT,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ackNote" TEXT,

    CONSTRAINT "MemoAck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "actorRole" TEXT,
    "objectType" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "vendorItemNo" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL DEFAULT 'McLane',
    "uom" TEXT NOT NULL DEFAULT 'CA-1EA',
    "packQty" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "homeArea" TEXT NOT NULL DEFAULT 'Dry Storage',
    "category" TEXT NOT NULL DEFAULT 'FOOD',
    "glCode" TEXT NOT NULL DEFAULT '5001 Food COGS',
    "buildToQty" DOUBLE PRECISION NOT NULL DEFAULT 4,
    "avgWeeklyUsage" DOUBLE PRECISION NOT NULL DEFAULT 2,
    "casePrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "previousCasePrice" DOUBLE PRECISION,
    "partialUnit" TEXT,
    "partialPrice" DOUBLE PRECISION,
    "changeFlag" TEXT NOT NULL DEFAULT 'UNCHANGED',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ItemPrice" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "casePrice" DOUBLE PRECISION NOT NULL,
    "partialUnit" TEXT,
    "partialPrice" DOUBLE PRECISION,
    "effectiveOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceGuideDate" TEXT,

    CONSTRAINT "ItemPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorInvoice" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT,
    "vendorName" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "poNumber" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'INVOICE',
    "reasonCode" TEXT,
    "total" DOUBLE PRECISION NOT NULL,
    "foodAmount" DOUBLE PRECISION NOT NULL,
    "nonFoodAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fileName" TEXT,
    "syncedToRecap" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorInvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "qtyOrdered" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "qtyShipped" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "extended" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "exceptionCode" TEXT,

    CONSTRAINT "VendorInvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryCount" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "openingValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "closingValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "closingNonFoodValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netFoodPurchases" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netNonFoodPurchases" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "monthlySales" DOUBLE PRECISION NOT NULL DEFAULT 55000,
    "costOfFoodUsed" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "foodCostPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "nonFoodPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "countedByFreezer" TEXT,
    "countedByCooler" TEXT,
    "countedByDry" TEXT,
    "countedByProduce" TEXT,
    "warnings" JSONB,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryCount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryCountLine" (
    "id" TEXT NOT NULL,
    "countId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "boxes" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "packets" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalCases" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "InventoryCountLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WasteLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "qtyCases" DOUBLE PRECISION NOT NULL,
    "estimatedValue" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "photoFileName" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WasteLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreTransfer" (
    "id" TEXT NOT NULL,
    "fromStoreId" TEXT NOT NULL,
    "toStoreId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "qtyCases" DOUBLE PRECISION NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "xformityEmpNo" TEXT,
    "corporateId" TEXT NOT NULL,
    "adpFileNo" TEXT,
    "adpAssociateId" TEXT,
    "hireDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "workState" TEXT NOT NULL DEFAULT 'TX',
    "igniteCompletionPct" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "trainingSignedOff" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeJob" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "jobCode" TEXT NOT NULL,
    "jobDesc" TEXT NOT NULL,
    "payRate" DOUBLE PRECISION NOT NULL,
    "tipped" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "EmployeeJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayPeriod" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "startOn" TIMESTAMP(3) NOT NULL,
    "endOn" TIMESTAMP(3) NOT NULL,
    "payDate" TIMESTAMP(3) NOT NULL,
    "adpWeekNo" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "grossPay" DOUBLE PRECISION,
    "employerTaxes" DOUBLE PRECISION,
    "sutaRate" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollLine" (
    "id" TEXT NOT NULL,
    "payPeriodId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "jobCode" TEXT NOT NULL,
    "jobDesc" TEXT NOT NULL,
    "tipped" BOOLEAN NOT NULL DEFAULT false,
    "rate" DOUBLE PRECISION NOT NULL,
    "masterRate" DOUBLE PRECISION NOT NULL,
    "regHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "otHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "chargedTips" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cashTips" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalTips" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "minWageRequired" DOUBLE PRECISION NOT NULL DEFAULT 7.25,
    "tipShortfall" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "advanceDeduction" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hasUnmappedId" BOOLEAN NOT NULL DEFAULT false,
    "hasRateMismatch" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PayrollLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EpiExport" (
    "id" TEXT NOT NULL,
    "payPeriodId" TEXT NOT NULL,
    "companyCode" TEXT NOT NULL,
    "storeFolder" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "csvContent" TEXT NOT NULL,
    "auditSummary" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EpiExport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Advance" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "paidOutId" TEXT,
    "originalAmount" DOUBLE PRECISION NOT NULL,
    "installmentAmount" DOUBLE PRECISION NOT NULL,
    "totalInstallments" INTEGER NOT NULL DEFAULT 3,
    "remainingBalance" DOUBLE PRECISION NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Advance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnboardingTask" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "taskType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "stateRule" TEXT NOT NULL DEFAULT 'ALL',
    "isI9Vault" BOOLEAN NOT NULL DEFAULT false,
    "retentionDate" TIMESTAMP(3),
    "requiredBeforeSchedule" BOOLEAN NOT NULL DEFAULT true,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedOn" TIMESTAMP(3),
    "fileName" TEXT,

    CONSTRAINT "OnboardingTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleShift" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "shiftType" TEXT NOT NULL DEFAULT 'AM_6_TO_6',
    "station" TEXT NOT NULL DEFAULT 'FOH_SERVER',
    "scheduledHours" DOUBLE PRECISION NOT NULL DEFAULT 12,
    "hourlyRate" DOUBLE PRECISION NOT NULL,
    "laborCost" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScheduleShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Applicant" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'Website Careers Page',
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "employeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Applicant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DsrDay" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "reportLabel" TEXT NOT NULL,
    "isMonthlySummary" BOOLEAN NOT NULL DEFAULT false,
    "grossSales" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discounts" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "comps" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "coupons" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "voidedItems" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netSales" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cpoAdjustments" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "adjustedNetSales" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "salesTax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "creditTipsReceived" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "creditTipsPaid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "guests" INTEGER NOT NULL DEFAULT 0,
    "checks" INTEGER NOT NULL DEFAULT 0,
    "cashDue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cashDeposited" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bankDeposited" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cashOverShort" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "beverageIncidencePct" DOUBLE PRECISION NOT NULL DEFAULT 64.5,
    "appetizerIncidencePct" DOUBLE PRECISION NOT NULL DEFAULT 18.2,
    "dessertIncidencePct" DOUBLE PRECISION NOT NULL DEFAULT 11.4,
    "addOnIncidencePct" DOUBLE PRECISION NOT NULL DEFAULT 22.8,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DsrDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DsrPayment" (
    "id" TEXT NOT NULL,
    "dsrDayId" TEXT NOT NULL,
    "paymentType" TEXT NOT NULL,
    "isDeliveryTender" BOOLEAN NOT NULL DEFAULT false,
    "count" INTEGER NOT NULL DEFAULT 0,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "DsrPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DsrDestination" (
    "id" TEXT NOT NULL,
    "dsrDayId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "guests" INTEGER NOT NULL DEFAULT 0,
    "checks" INTEGER NOT NULL DEFAULT 0,
    "netSales" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "guestCheckAvg" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "DsrDestination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DsrDiscount" (
    "id" TEXT NOT NULL,
    "dsrDayId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "exceedsThreshold" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DsrDiscount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPayout" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT,
    "platform" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "merchantStoreId" TEXT NOT NULL,
    "payoutDate" TIMESTAMP(3) NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "commission" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "commissionTax" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "processingFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "marketingFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "merchantFundedDiscount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "platformFundedDiscount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "errorCharges" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "adjustments" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "dsrTenderAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gapPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hasGapAlert" BOOLEAN NOT NULL DEFAULT false,
    "bankTxnId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryPayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryOrder" (
    "id" TEXT NOT NULL,
    "payoutId" TEXT NOT NULL,
    "externalOrderId" TEXT NOT NULL,
    "posOrderId" TEXT,
    "orderDate" TIMESTAMP(3) NOT NULL,
    "brand" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "paidByPlatform" BOOLEAN NOT NULL DEFAULT true,
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fees" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "errorCharge" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "disputeStatus" TEXT NOT NULL DEFAULT 'NONE',
    "disputeReason" TEXT,
    "amountRecovered" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "DeliveryOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DfoInvoice" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "weekId" TEXT,
    "restaurantNo" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "salesBase" DOUBLE PRECISION NOT NULL,
    "dsrNetSalesCompare" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "royaltyRate" DOUBLE PRECISION NOT NULL DEFAULT 4.5,
    "royaltyCalculated" DOUBLE PRECISION NOT NULL,
    "royaltyBilled" DOUBLE PRECISION NOT NULL,
    "advertisingRate" DOUBLE PRECISION NOT NULL DEFAULT 3.0,
    "advertisingCalculated" DOUBLE PRECISION NOT NULL,
    "advertisingBilled" DOUBLE PRECISION NOT NULL,
    "bbfRate" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "bbfCalculated" DOUBLE PRECISION NOT NULL,
    "bbfBilled" DOUBLE PRECISION NOT NULL,
    "totalInvoiceAmount" DOUBLE PRECISION NOT NULL,
    "hasVarianceFlag" BOOLEAN NOT NULL DEFAULT false,
    "varianceNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DfoInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DfoInvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "lineType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "ratePct" DOUBLE PRECISION,
    "amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "DfoInvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlAccount" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "isOperating" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "GlAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankAccount" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountType" TEXT NOT NULL DEFAULT 'CHECKING',
    "last4" TEXT NOT NULL,
    "currentBalance" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankTxn" (
    "id" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "storeId" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "payee" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "glAccountId" TEXT,
    "autoCategorizedByRule" TEXT,
    "matchedObjectType" TEXT,
    "matchedObjectId" TEXT,
    "reconciled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankTxn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EntityOwner" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "ownershipPct" DOUBLE PRECISION NOT NULL,
    "shareClass" TEXT NOT NULL DEFAULT 'Membership Units / Common',
    "effectiveOn" TIMESTAMP(3) NOT NULL,
    "endedOn" TIMESTAMP(3),
    "transferStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "transferNotes" TEXT,
    "documentFileName" TEXT,
    "k1SupportNotes" TEXT,

    CONSTRAINT "EntityOwner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KpiSnapshot" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "monthLabel" TEXT NOT NULL,
    "quintile" INTEGER NOT NULL DEFAULT 2,
    "auv" DOUBLE PRECISION NOT NULL DEFAULT 1650000,
    "l12mSales" DOUBLE PRECISION NOT NULL DEFAULT 1620000,
    "compSalesPct" DOUBLE PRECISION NOT NULL DEFAULT 4.2,
    "compTrafficPct" DOUBLE PRECISION NOT NULL DEFAULT 1.8,
    "offPremiseGrowthPct" DOUBLE PRECISION NOT NULL DEFAULT 9.4,
    "bbiOverall" DOUBLE PRECISION NOT NULL DEFAULT 84.5,
    "bbiFood" DOUBLE PRECISION NOT NULL DEFAULT 86.0,
    "bbiService" DOUBLE PRECISION NOT NULL DEFAULT 83.2,
    "googleRating" DOUBLE PRECISION NOT NULL DEFAULT 4.3,
    "complaintsPer10k" DOUBLE PRECISION NOT NULL DEFAULT 2.1,
    "rraScore" DOUBLE PRECISION NOT NULL DEFAULT 91.5,
    "rraCriticalCount" INTEGER NOT NULL DEFAULT 0,
    "igniteCompletionPct" DOUBLE PRECISION NOT NULL DEFAULT 92.0,
    "dmaAvgBbi" DOUBLE PRECISION NOT NULL DEFAULT 80.0,
    "systemTop20Bbi" DOUBLE PRECISION NOT NULL DEFAULT 89.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KpiSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpeedOfServiceLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "daypart" TEXT NOT NULL,
    "tableTurnMin" DOUBLE PRECISION NOT NULL,
    "ticketTimeMin" DOUBLE PRECISION NOT NULL,
    "cookTimeMin" DOUBLE PRECISION NOT NULL,
    "winTheWeekendTicketMin" DOUBLE PRECISION NOT NULL,
    "hourlyChecks" INTEGER NOT NULL DEFAULT 28,
    "hourlySales" DOUBLE PRECISION NOT NULL DEFAULT 495.0,
    "checkAvg" DOUBLE PRECISION NOT NULL DEFAULT 17.68,
    "wowChangePct" DOUBLE PRECISION NOT NULL DEFAULT 3.4,

    CONSTRAINT "SpeedOfServiceLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuestReview" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'Google Business Profile',
    "date" TIMESTAMP(3) NOT NULL,
    "reviewerName" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "serviceScore" INTEGER NOT NULL DEFAULT 4,
    "foodScore" INTEGER NOT NULL DEFAULT 4,
    "text" TEXT NOT NULL,
    "themeTags" TEXT[],
    "responseStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "responseText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuestReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreAudit" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "auditType" TEXT NOT NULL,
    "auditDate" TIMESTAMP(3) NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "criticalCount" INTEGER NOT NULL DEFAULT 0,
    "auditorName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN_FINDINGS',

    CONSTRAINT "StoreAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditFinding" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "repeatFinding" BOOLEAN NOT NULL DEFAULT false,
    "findingText" TEXT NOT NULL,
    "correctiveAction" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "dueOn" TIMESTAMP(3) NOT NULL,
    "photoFileName" TEXT,
    "closedOn" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "AuditFinding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionPlanTask" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceRef" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assignedGm" TEXT NOT NULL,
    "dueOn" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "closedOn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionPlanTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Equipment" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "unitName" TEXT NOT NULL,
    "maker" TEXT NOT NULL,
    "modelNo" TEXT NOT NULL,
    "serialNo" TEXT NOT NULL,
    "cost" DOUBLE PRECISION NOT NULL,
    "purchasedOn" TIMESTAMP(3) NOT NULL,
    "invoiceNo" TEXT,
    "vendor" TEXT NOT NULL,
    "warrantyEndOn" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPERATIONAL',

    CONSTRAINT "Equipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "equipmentId" TEXT,
    "issueDescription" TEXT NOT NULL,
    "vendorDispatched" TEXT NOT NULL,
    "cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "downtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "photoFileName" TEXT,
    "linkedInvoiceNo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reportedOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsurancePolicy" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "carrier" TEXT NOT NULL,
    "broker" TEXT NOT NULL DEFAULT 'McGriff Insurance Services',
    "policyNo" TEXT NOT NULL,
    "coverageType" TEXT NOT NULL,
    "limitAmount" DOUBLE PRECISION NOT NULL,
    "deductible" DOUBLE PRECISION NOT NULL,
    "annualPremium" DOUBLE PRECISION NOT NULL,
    "renewsOn" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,

    CONSTRAINT "InsurancePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InsuranceClaim" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "policyId" TEXT,
    "incidentDate" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "equipmentAffected" TEXT,
    "spoilageSummary" TEXT,
    "lostSalesDays" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "insurer" TEXT NOT NULL,
    "adjusterName" TEXT,
    "deductible" DOUBLE PRECISION NOT NULL DEFAULT 2500,
    "amountClaimed" DOUBLE PRECISION NOT NULL,
    "amountRecovered" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'UNDER_REVIEW',

    CONSTRAINT "InsuranceClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovedVendor" (
    "id" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "accountNo" TEXT NOT NULL,
    "contactInfo" TEXT NOT NULL,
    "contractEndOn" TIMESTAMP(3),
    "storePricing" JSONB NOT NULL,

    CONSTRAINT "ApprovedVendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PermitLicense" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "permitType" TEXT NOT NULL,
    "licenseNo" TEXT NOT NULL,
    "holderName" TEXT,
    "issuedBy" TEXT NOT NULL,
    "expiresOn" TIMESTAMP(3) NOT NULL,
    "fileName" TEXT,

    CONSTRAINT "PermitLicense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreLease" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "landlord" TEXT NOT NULL,
    "tenantEntityName" TEXT NOT NULL,
    "startOn" TIMESTAMP(3) NOT NULL,
    "endOn" TIMESTAMP(3) NOT NULL,
    "renewalOptions" TEXT NOT NULL,
    "baseRentMonthly" DOUBLE PRECISION NOT NULL,
    "pctRentRule" TEXT NOT NULL,
    "assignmentStatus" TEXT NOT NULL DEFAULT 'ASSIGNED_EXECUTED',
    "consentDocName" TEXT,
    "keyDateReminder" TEXT,

    CONSTRAINT "StoreLease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaultDocument" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "storeNo" TEXT,
    "docType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "tags" TEXT[],
    "expiresOn" TIMESTAMP(3),
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VaultDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampaign" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "launchPhase" TEXT NOT NULL,
    "startsOn" TIMESTAMP(3) NOT NULL,
    "endsOn" TIMESTAMP(3) NOT NULL,
    "budget" DOUBLE PRECISION NOT NULL,
    "spendToDate" DOUBLE PRECISION NOT NULL,
    "googleAdsClicks" INTEGER NOT NULL DEFAULT 0,
    "salesLiftPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "guestLiftPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "agencyContact" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "MarketingCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuPriceItem" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "plu" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "previousPrice" DOUBLE PRECISION NOT NULL,
    "newPrice" DOUBLE PRECISION NOT NULL,
    "recommendedPrice" DOUBLE PRECISION NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MenuPriceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcquisitionTarget" (
    "id" TEXT NOT NULL,
    "targetName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'TX',
    "sellerName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DUE_DILIGENCE',
    "ttmSales" DOUBLE PRECISION NOT NULL,
    "ttmStoreEbitda" DOUBLE PRECISION NOT NULL,
    "proposedPurchasePrice" DOUBLE PRECISION NOT NULL,
    "loiTerms" TEXT NOT NULL,
    "remodelObligations" TEXT NOT NULL,
    "leaseSummary" TEXT NOT NULL,
    "dueDiligenceChecklist" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AcquisitionTarget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Entity_legalName_key" ON "Entity"("legalName");

-- CreateIndex
CREATE UNIQUE INDEX "Entity_adpCompanyCode_key" ON "Entity"("adpCompanyCode");

-- CreateIndex
CREATE UNIQUE INDEX "Store_storeNo_key" ON "Store"("storeNo");

-- CreateIndex
CREATE UNIQUE INDEX "Store_dennysRestaurantNo_key" ON "Store"("dennysRestaurantNo");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "UserStoreRole_userId_storeId_role_key" ON "UserStoreRole"("userId", "storeId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "SignupRequest_email_key" ON "SignupRequest"("email");

-- CreateIndex
CREATE UNIQUE INDEX "DennysWeek_year_weekNo_key" ON "DennysWeek"("year", "weekNo");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyRecap_storeId_weekId_key" ON "WeeklyRecap"("storeId", "weekId");

-- CreateIndex
CREATE UNIQUE INDEX "PaidOutNature_name_key" ON "PaidOutNature"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PaidOutNature_code_key" ON "PaidOutNature"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PaidInNature_name_key" ON "PaidInNature"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PaidInNature_code_key" ON "PaidInNature"("code");

-- CreateIndex
CREATE UNIQUE INDEX "MemoAck_memoId_userId_key" ON "MemoAck"("memoId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Item_vendorItemNo_key" ON "Item"("vendorItemNo");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCount_storeId_year_month_key" ON "InventoryCount"("storeId", "year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCountLine_countId_itemId_location_key" ON "InventoryCountLine"("countId", "itemId", "location");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_corporateId_key" ON "Employee"("corporateId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeJob_employeeId_jobCode_key" ON "EmployeeJob"("employeeId", "jobCode");

-- CreateIndex
CREATE UNIQUE INDEX "PayPeriod_storeId_adpWeekNo_key" ON "PayPeriod"("storeId", "adpWeekNo");

-- CreateIndex
CREATE UNIQUE INDEX "DfoInvoice_invoiceNo_key" ON "DfoInvoice"("invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "GlAccount_code_key" ON "GlAccount"("code");

-- CreateIndex
CREATE UNIQUE INDEX "KpiSnapshot_storeId_monthLabel_key" ON "KpiSnapshot"("storeId", "monthLabel");

-- CreateIndex
CREATE UNIQUE INDEX "InsurancePolicy_policyNo_key" ON "InsurancePolicy"("policyNo");

-- CreateIndex
CREATE UNIQUE INDEX "AcquisitionTarget_targetName_key" ON "AcquisitionTarget"("targetName");

-- AddForeignKey
ALTER TABLE "Store" ADD CONSTRAINT "Store_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_outOfOfficeDelegateId_fkey" FOREIGN KEY ("outOfOfficeDelegateId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoreRole" ADD CONSTRAINT "UserStoreRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoreRole" ADD CONSTRAINT "UserStoreRole_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyRecap" ADD CONSTRAINT "WeeklyRecap_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyRecap" ADD CONSTRAINT "WeeklyRecap_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyRecap" ADD CONSTRAINT "WeeklyRecap_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyRecap" ADD CONSTRAINT "WeeklyRecap_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyRecap" ADD CONSTRAINT "WeeklyRecap_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidOut" ADD CONSTRAINT "PaidOut_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidOut" ADD CONSTRAINT "PaidOut_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidOut" ADD CONSTRAINT "PaidOut_recapId_fkey" FOREIGN KEY ("recapId") REFERENCES "WeeklyRecap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidOut" ADD CONSTRAINT "PaidOut_natureId_fkey" FOREIGN KEY ("natureId") REFERENCES "PaidOutNature"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidOut" ADD CONSTRAINT "PaidOut_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidOut" ADD CONSTRAINT "PaidOut_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidIn" ADD CONSTRAINT "PaidIn_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidIn" ADD CONSTRAINT "PaidIn_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidIn" ADD CONSTRAINT "PaidIn_recapId_fkey" FOREIGN KEY ("recapId") REFERENCES "WeeklyRecap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidIn" ADD CONSTRAINT "PaidIn_natureId_fkey" FOREIGN KEY ("natureId") REFERENCES "PaidInNature"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaidIn" ADD CONSTRAINT "PaidIn_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashDeposit" ADD CONSTRAINT "CashDeposit_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashDeposit" ADD CONSTRAINT "CashDeposit_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashDeposit" ADD CONSTRAINT "CashDeposit_recapId_fkey" FOREIGN KEY ("recapId") REFERENCES "WeeklyRecap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashDeposit" ADD CONSTRAINT "CashDeposit_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseRequest" ADD CONSTRAINT "ExpenseRequest_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseRequest" ADD CONSTRAINT "ExpenseRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseRequest" ADD CONSTRAINT "ExpenseRequest_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseRequest" ADD CONSTRAINT "ExpenseRequest_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseRequest" ADD CONSTRAINT "ExpenseRequest_bookedById_fkey" FOREIGN KEY ("bookedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Memo" ADD CONSTRAINT "Memo_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoAck" ADD CONSTRAINT "MemoAck_memoId_fkey" FOREIGN KEY ("memoId") REFERENCES "Memo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoAck" ADD CONSTRAINT "MemoAck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemoAck" ADD CONSTRAINT "MemoAck_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ItemPrice" ADD CONSTRAINT "ItemPrice_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoice" ADD CONSTRAINT "VendorInvoice_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoice" ADD CONSTRAINT "VendorInvoice_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "DennysWeek"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoiceLine" ADD CONSTRAINT "VendorInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "VendorInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoiceLine" ADD CONSTRAINT "VendorInvoiceLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCount" ADD CONSTRAINT "InventoryCount_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCountLine" ADD CONSTRAINT "InventoryCountLine_countId_fkey" FOREIGN KEY ("countId") REFERENCES "InventoryCount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryCountLine" ADD CONSTRAINT "InventoryCountLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WasteLog" ADD CONSTRAINT "WasteLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WasteLog" ADD CONSTRAINT "WasteLog_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreTransfer" ADD CONSTRAINT "StoreTransfer_fromStoreId_fkey" FOREIGN KEY ("fromStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreTransfer" ADD CONSTRAINT "StoreTransfer_toStoreId_fkey" FOREIGN KEY ("toStoreId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreTransfer" ADD CONSTRAINT "StoreTransfer_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeJob" ADD CONSTRAINT "EmployeeJob_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeJob" ADD CONSTRAINT "EmployeeJob_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayPeriod" ADD CONSTRAINT "PayPeriod_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayPeriod" ADD CONSTRAINT "PayPeriod_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollLine" ADD CONSTRAINT "PayrollLine_payPeriodId_fkey" FOREIGN KEY ("payPeriodId") REFERENCES "PayPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollLine" ADD CONSTRAINT "PayrollLine_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EpiExport" ADD CONSTRAINT "EpiExport_payPeriodId_fkey" FOREIGN KEY ("payPeriodId") REFERENCES "PayPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Advance" ADD CONSTRAINT "Advance_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnboardingTask" ADD CONSTRAINT "OnboardingTask_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleShift" ADD CONSTRAINT "ScheduleShift_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleShift" ADD CONSTRAINT "ScheduleShift_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Applicant" ADD CONSTRAINT "Applicant_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DsrDay" ADD CONSTRAINT "DsrDay_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DsrPayment" ADD CONSTRAINT "DsrPayment_dsrDayId_fkey" FOREIGN KEY ("dsrDayId") REFERENCES "DsrDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DsrDestination" ADD CONSTRAINT "DsrDestination_dsrDayId_fkey" FOREIGN KEY ("dsrDayId") REFERENCES "DsrDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DsrDiscount" ADD CONSTRAINT "DsrDiscount_dsrDayId_fkey" FOREIGN KEY ("dsrDayId") REFERENCES "DsrDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPayout" ADD CONSTRAINT "DeliveryPayout_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryOrder" ADD CONSTRAINT "DeliveryOrder_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "DeliveryPayout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DfoInvoice" ADD CONSTRAINT "DfoInvoice_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DfoInvoiceLine" ADD CONSTRAINT "DfoInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "DfoInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankTxn" ADD CONSTRAINT "BankTxn_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankTxn" ADD CONSTRAINT "BankTxn_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankTxn" ADD CONSTRAINT "BankTxn_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankTxn" ADD CONSTRAINT "BankTxn_glAccountId_fkey" FOREIGN KEY ("glAccountId") REFERENCES "GlAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityOwner" ADD CONSTRAINT "EntityOwner_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KpiSnapshot" ADD CONSTRAINT "KpiSnapshot_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpeedOfServiceLog" ADD CONSTRAINT "SpeedOfServiceLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuestReview" ADD CONSTRAINT "GuestReview_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreAudit" ADD CONSTRAINT "StoreAudit_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditFinding" ADD CONSTRAINT "AuditFinding_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "StoreAudit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionPlanTask" ADD CONSTRAINT "ActionPlanTask_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Equipment" ADD CONSTRAINT "Equipment_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsurancePolicy" ADD CONSTRAINT "InsurancePolicy_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceClaim" ADD CONSTRAINT "InsuranceClaim_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InsuranceClaim" ADD CONSTRAINT "InsuranceClaim_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "InsurancePolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PermitLicense" ADD CONSTRAINT "PermitLicense_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreLease" ADD CONSTRAINT "StoreLease_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultDocument" ADD CONSTRAINT "VaultDocument_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingCampaign" ADD CONSTRAINT "MarketingCampaign_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuPriceItem" ADD CONSTRAINT "MenuPriceItem_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

