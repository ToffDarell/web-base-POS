-- CreateEnum
CREATE TYPE "RestockRequestMode" AS ENUM ('PRODUCT', 'CATEGORY');

-- CreateEnum
CREATE TYPE "RestockRequestStatus" AS ENUM ('REQUESTED', 'PLANNED', 'RECEIVED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeliveryPlanStatus" AS ENUM ('PLANNED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('RESTOCK_REQUEST', 'RESTOCK_DECLINED', 'DELIVERY_PLANNED', 'DELIVERY_RECEIVED');

-- CreateEnum
CREATE TYPE "NotificationTarget" AS ENUM ('STORE', 'SUPPLIER');

-- CreateTable
CREATE TABLE "RestockRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "mode" "RestockRequestMode" NOT NULL DEFAULT 'PRODUCT',
    "categoryName" TEXT,
    "neededByDate" TIMESTAMP(3),
    "notes" TEXT,
    "supplierReply" TEXT,
    "status" "RestockRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "branchId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,

    CONSTRAINT "RestockRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RestockRequestItem" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "requestedQty" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "RestockRequestItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPlan" (
    "id" TEXT NOT NULL,
    "planNumber" TEXT NOT NULL,
    "expectedDate" TIMESTAMP(3),
    "notes" TEXT,
    "status" "DeliveryPlanStatus" NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "branchId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "restockRequestId" TEXT,
    "receivingId" TEXT,

    CONSTRAINT "DeliveryPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPlanItem" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "plannedQty" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "DeliveryPlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "targetRole" "NotificationTarget" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "entityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "branchId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationRead" (
    "notificationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationRead_pkey" PRIMARY KEY ("notificationId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "RestockRequest_requestNumber_key" ON "RestockRequest"("requestNumber");

-- CreateIndex
CREATE INDEX "RestockRequest_branchId_createdAt_idx" ON "RestockRequest"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "RestockRequest_supplierId_createdAt_idx" ON "RestockRequest"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "RestockRequest_status_idx" ON "RestockRequest"("status");

-- CreateIndex
CREATE INDEX "RestockRequestItem_requestId_idx" ON "RestockRequestItem"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "DeliveryPlan_planNumber_key" ON "DeliveryPlan"("planNumber");

-- CreateIndex
CREATE INDEX "DeliveryPlan_branchId_createdAt_idx" ON "DeliveryPlan"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryPlan_supplierId_createdAt_idx" ON "DeliveryPlan"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryPlan_status_idx" ON "DeliveryPlan"("status");

-- CreateIndex
CREATE INDEX "DeliveryPlanItem_planId_idx" ON "DeliveryPlanItem"("planId");

-- CreateIndex
CREATE INDEX "Notification_targetRole_branchId_createdAt_idx" ON "Notification"("targetRole", "branchId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_targetRole_supplierId_createdAt_idx" ON "Notification"("targetRole", "supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationRead_userId_idx" ON "NotificationRead"("userId");

-- AddForeignKey
ALTER TABLE "RestockRequest" ADD CONSTRAINT "RestockRequest_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockRequest" ADD CONSTRAINT "RestockRequest_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockRequest" ADD CONSTRAINT "RestockRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockRequestItem" ADD CONSTRAINT "RestockRequestItem_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "RestockRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RestockRequestItem" ADD CONSTRAINT "RestockRequestItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_restockRequestId_fkey" FOREIGN KEY ("restockRequestId") REFERENCES "RestockRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlan" ADD CONSTRAINT "DeliveryPlan_receivingId_fkey" FOREIGN KEY ("receivingId") REFERENCES "ReceivingDelivery"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlanItem" ADD CONSTRAINT "DeliveryPlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "DeliveryPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPlanItem" ADD CONSTRAINT "DeliveryPlanItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
