-- AlterTable Shift: add X/Z reading breakdown, voids, returns, SI range, denomination & payment snapshots
ALTER TABLE "Shift"
  ADD COLUMN IF NOT EXISTS "voidCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "voidTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "returnCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "returnTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "firstSiNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "lastSiNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "denominationJson" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentBreakdownJson" TEXT,
  ADD COLUMN IF NOT EXISTS "closingNotes" TEXT;

CREATE INDEX IF NOT EXISTS "Shift_branchId_status_openedAt_idx" ON "Shift"("branchId", "status", "openedAt");
CREATE INDEX IF NOT EXISTS "Shift_cashierId_status_idx" ON "Shift"("cashierId", "status");

-- AlterTable Order: add voidedAt and VAT-exempt override fields
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "voidedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "isVatExemptOverride" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "vatOverrideReason" TEXT;

-- AlterTable OrderItem: add price override and per-item VAT-exempt fields
ALTER TABLE "OrderItem"
  ADD COLUMN IF NOT EXISTS "originalUnitPrice" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "isPriceOverridden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "priceOverrideReason" TEXT,
  ADD COLUMN IF NOT EXISTS "isVatExempt" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable ShiftCashMovement
CREATE TABLE IF NOT EXISTS "ShiftCashMovement" (
  "id" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "reason" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShiftCashMovement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ShiftCashMovement_shiftId_createdAt_idx" ON "ShiftCashMovement"("shiftId", "createdAt");

ALTER TABLE "ShiftCashMovement"
  ADD CONSTRAINT "ShiftCashMovement_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ShiftCashMovement"
  ADD CONSTRAINT "ShiftCashMovement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable ZReading
CREATE TABLE IF NOT EXISTS "ZReading" (
  "id" TEXT NOT NULL,
  "zReadingNo" INTEGER NOT NULL,
  "businessDate" TEXT NOT NULL,
  "registerNo" TEXT NOT NULL DEFAULT 'COUNTER-1',
  "firstSiNumber" TEXT,
  "lastSiNumber" TEXT,
  "shiftCount" INTEGER NOT NULL DEFAULT 0,
  "transactionCount" INTEGER NOT NULL DEFAULT 0,
  "grossSales" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "discountTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "voidCount" INTEGER NOT NULL DEFAULT 0,
  "voidTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "returnCount" INTEGER NOT NULL DEFAULT 0,
  "returnTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "netSales" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "vatableSales" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "vatExemptSales" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "vatAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "previousGrandTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "newGrandTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "cashVarianceTotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "paymentBreakdownJson" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "branchId" TEXT NOT NULL,
  "generatedById" TEXT NOT NULL,
  CONSTRAINT "ZReading_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ZReading_branchId_zReadingNo_key" ON "ZReading"("branchId", "zReadingNo");
CREATE UNIQUE INDEX IF NOT EXISTS "ZReading_branchId_businessDate_key" ON "ZReading"("branchId", "businessDate");
CREATE INDEX IF NOT EXISTS "ZReading_branchId_createdAt_idx" ON "ZReading"("branchId", "createdAt");

ALTER TABLE "ZReading"
  ADD CONSTRAINT "ZReading_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ZReading"
  ADD CONSTRAINT "ZReading_generatedById_fkey" FOREIGN KEY ("generatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable RestockAuditEvent
CREATE TABLE IF NOT EXISTS "RestockAuditEvent" (
  "id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "detailsJson" TEXT,
  "actorName" TEXT NOT NULL,
  "actorRole" "Role" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "branchId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "restockRequestId" TEXT,
  "deliveryPlanId" TEXT,
  "receivingId" TEXT,
  CONSTRAINT "RestockAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "RestockAuditEvent_branchId_createdAt_idx" ON "RestockAuditEvent"("branchId", "createdAt");
CREATE INDEX IF NOT EXISTS "RestockAuditEvent_supplierId_createdAt_idx" ON "RestockAuditEvent"("supplierId", "createdAt");
CREATE INDEX IF NOT EXISTS "RestockAuditEvent_restockRequestId_createdAt_idx" ON "RestockAuditEvent"("restockRequestId", "createdAt");

ALTER TABLE "RestockAuditEvent"
  ADD CONSTRAINT "RestockAuditEvent_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RestockAuditEvent"
  ADD CONSTRAINT "RestockAuditEvent_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RestockAuditEvent"
  ADD CONSTRAINT "RestockAuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RestockAuditEvent"
  ADD CONSTRAINT "RestockAuditEvent_restockRequestId_fkey" FOREIGN KEY ("restockRequestId") REFERENCES "RestockRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RestockAuditEvent"
  ADD CONSTRAINT "RestockAuditEvent_deliveryPlanId_fkey" FOREIGN KEY ("deliveryPlanId") REFERENCES "DeliveryPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RestockAuditEvent"
  ADD CONSTRAINT "RestockAuditEvent_receivingId_fkey" FOREIGN KEY ("receivingId") REFERENCES "ReceivingDelivery"("id") ON DELETE SET NULL ON UPDATE CASCADE;
