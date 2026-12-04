-- AlterEnum
ALTER TYPE "RestockRequestMode" ADD VALUE IF NOT EXISTS 'CUSTOM';
ALTER TYPE "RestockRequestStatus" ADD VALUE IF NOT EXISTS 'PARTIAL';
ALTER TYPE "NotificationKind" ADD VALUE IF NOT EXISTS 'RESTOCK_REPLIED';
ALTER TYPE "NotificationKind" ADD VALUE IF NOT EXISTS 'CATALOG_SUBMITTED';
ALTER TYPE "NotificationKind" ADD VALUE IF NOT EXISTS 'CATALOG_REVIEWED';
ALTER TYPE "NotificationKind" ADD VALUE IF NOT EXISTS 'PAYABLE_PAID';

-- CreateEnum
CREATE TYPE "SupplierReplyCode" AS ENUM ('OUT_OF_STOCK', 'NOT_AVAILABLE', 'PRICE_CHANGED', 'MIN_ORDER_NOT_MET', 'PARTIAL_AVAILABLE', 'OTHER');

-- CreateEnum
CREATE TYPE "SupplierAvailability" AS ENUM ('IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK');

-- CreateEnum
CREATE TYPE "CatalogApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PayableStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID');

-- CreateEnum
CREATE TYPE "SupplierPaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'GCASH', 'CHECK_PDC');

-- AlterTable ReceivingItem (Expiry / Batch Tracking)
ALTER TABLE "ReceivingItem" ADD COLUMN "expiryDate" TIMESTAMP(3);
ALTER TABLE "ReceivingItem" ADD COLUMN "batchNo" TEXT;

-- AlterTable RestockRequest (Custom Items & Structured Supplier Replies)
ALTER TABLE "RestockRequest" ADD COLUMN "customItemName" TEXT;
ALTER TABLE "RestockRequest" ADD COLUMN "customQty" DECIMAL(10,2);
ALTER TABLE "RestockRequest" ADD COLUMN "customUom" TEXT;
ALTER TABLE "RestockRequest" ADD COLUMN "supplierReplyCode" "SupplierReplyCode";
ALTER TABLE "RestockRequest" ADD COLUMN "backInStockDate" TIMESTAMP(3);

-- CreateTable SupplierCatalogItem
CREATE TABLE "SupplierCatalogItem" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "productId" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Grocery',
    "uom" TEXT NOT NULL DEFAULT 'pcs',
    "supplierCost" DECIMAL(10,2) NOT NULL,
    "availableQty" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "availability" "SupplierAvailability" NOT NULL DEFAULT 'IN_STOCK',
    "minOrderQty" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "notes" TEXT,
    "approvalStatus" "CatalogApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierCatalogItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable SupplierPayable
CREATE TABLE "SupplierPayable" (
    "id" TEXT NOT NULL,
    "billNumber" TEXT NOT NULL,
    "receivingId" TEXT,
    "branchId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "amountDue" DECIMAL(10,2) NOT NULL,
    "amountPaid" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "termsLabel" TEXT NOT NULL,
    "status" "PayableStatus" NOT NULL DEFAULT 'UNPAID',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierPayable_pkey" PRIMARY KEY ("id")
);

-- CreateTable SupplierPayment
CREATE TABLE "SupplierPayment" (
    "id" TEXT NOT NULL,
    "payableId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "method" "SupplierPaymentMethod" NOT NULL DEFAULT 'CASH',
    "referenceNo" TEXT,
    "notes" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT NOT NULL,

    CONSTRAINT "SupplierPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SupplierCatalogItem_supplierId_approvalStatus_idx" ON "SupplierCatalogItem"("supplierId", "approvalStatus");
CREATE INDEX "SupplierCatalogItem_productId_idx" ON "SupplierCatalogItem"("productId");
CREATE UNIQUE INDEX "SupplierPayable_billNumber_key" ON "SupplierPayable"("billNumber");
CREATE INDEX "SupplierPayable_branchId_status_dueDate_idx" ON "SupplierPayable"("branchId", "status", "dueDate");
CREATE INDEX "SupplierPayable_supplierId_status_dueDate_idx" ON "SupplierPayable"("supplierId", "status", "dueDate");
CREATE INDEX "SupplierPayment_payableId_paidAt_idx" ON "SupplierPayment"("payableId", "paidAt");

-- AddForeignKey
ALTER TABLE "SupplierCatalogItem" ADD CONSTRAINT "SupplierCatalogItem_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierCatalogItem" ADD CONSTRAINT "SupplierCatalogItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupplierPayable" ADD CONSTRAINT "SupplierPayable_receivingId_fkey" FOREIGN KEY ("receivingId") REFERENCES "ReceivingDelivery"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupplierPayable" ADD CONSTRAINT "SupplierPayable_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierPayable" ADD CONSTRAINT "SupplierPayable_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_payableId_fkey" FOREIGN KEY ("payableId") REFERENCES "SupplierPayable"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
