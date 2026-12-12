export type RestockRequestMode = 'PRODUCT' | 'CATEGORY' | 'CUSTOM';
export type RestockRequestStatus =
  | 'REQUESTED'
  | 'PARTIAL'
  | 'PLANNED'
  | 'RECEIVED'
  | 'DECLINED'
  | 'CANCELLED';

export type SupplierReplyCode =
  | 'OUT_OF_STOCK'
  | 'NOT_AVAILABLE'
  | 'PRICE_CHANGED'
  | 'MIN_ORDER_NOT_MET'
  | 'PARTIAL_AVAILABLE'
  | 'OTHER';

export type SupplierAvailability = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type CatalogApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type PayableStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type SupplierPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'GCASH' | 'CHECK_PDC';

export type DeliveryPlanStatus = 'PLANNED' | 'RECEIVED' | 'CANCELLED';
export type NotificationKind =
  | 'RESTOCK_REQUEST'
  | 'RESTOCK_DECLINED'
  | 'RESTOCK_REPLIED'
  | 'DELIVERY_PLANNED'
  | 'DELIVERY_RECEIVED'
  | 'CATALOG_SUBMITTED'
  | 'CATALOG_REVIEWED'
  | 'PAYABLE_PAID'
  | 'PULLOUT_LOGGED';
export type NotificationTarget = 'STORE' | 'SUPPLIER';

export const SUPPLIER_REPLY_LABELS: Record<SupplierReplyCode, string> = {
  OUT_OF_STOCK: 'Out of stock',
  NOT_AVAILABLE: 'Not available / Discontinued',
  PRICE_CHANGED: 'Price changed',
  MIN_ORDER_NOT_MET: 'Minimum order not met',
  PARTIAL_AVAILABLE: 'Partial quantity available',
  OTHER: 'Other update'
};

export interface RestockRequestItemRecord {
  id: string;
  productId: string;
  barcode: string;
  itemName: string;
  uom: string;
  unitCost: number;
  requestedQty: number;
  deliveredQty: number;
  plannedQty: number;
  remainingQty: number;
}

export interface RestockRequestRecord {
  id: string;
  requestNumber: string;
  mode: RestockRequestMode;
  categoryName: string | null;
  customItemName: string | null;
  customQty: number | null;
  customUom: string | null;
  neededByDate: string | null;
  notes: string;
  supplierReply: string | null;
  supplierReplyCode: SupplierReplyCode | null;
  backInStockDate: string | null;
  status: RestockRequestStatus;
  createdAt: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  requestedBy: string;
  items: RestockRequestItemRecord[];
}

export interface DeliveryPlanItemRecord {
  id: string;
  productId: string;
  barcode: string;
  itemName: string;
  uom: string;
  unitCost: number;
  plannedQty: number;
}

export interface DeliveryPlanRecord {
  id: string;
  planNumber: string;
  expectedDate: string | null;
  notes: string;
  status: DeliveryPlanStatus;
  createdAt: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  createdBy: string;
  restockRequestId: string | null;
  restockRequestNumber: string | null;
  receivingId: string | null;
  items: DeliveryPlanItemRecord[];
}

export interface SupplierCatalogItemRecord {
  id: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  productId: string | null;
  productBarcode: string | null;
  name: string;
  category: string;
  uom: string;
  supplierCost: number;
  availableQty: number;
  availability: SupplierAvailability;
  minOrderQty: number;
  notes: string;
  approvalStatus: CatalogApprovalStatus;
  rejectionReason: string | null;
  updatedAt: string;
}

export type ExpiryUrgency = 'EXPIRED' | 'EXPIRING_7D' | 'EXPIRING_30D' | 'OK';

export interface ExpiringBatchRecord {
  id: string;
  receivingId: string;
  drNumber: string;
  receivedAt: string;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  productId: string;
  barcode: string;
  itemName: string;
  uom: string;
  qtyReceived: number;
  currentBranchStock: number;
  batchNo: string | null;
  expiryDate: string;
  daysUntilExpiry: number;
  urgency: ExpiryUrgency;
}

export interface SupplierPaymentRecord {
  id: string;
  amount: number;
  method: SupplierPaymentMethod;
  referenceNo: string | null;
  notes: string;
  proofImageUrl?: string | null;
  proofFileName?: string | null;
  paidAt: string;
  recordedBy: string;
}

export interface SupplierPayableRecord {
  id: string;
  billNumber: string;
  drNumber: string | null;
  receivingId: string | null;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  amountDue: number;
  amountPaid: number;
  balanceDue: number;
  dueDate: string;
  daysUntilDue: number;
  isOverdue: boolean;
  termsLabel: string;
  status: PayableStatus;
  notes: string;
  createdAt: string;
  payments: SupplierPaymentRecord[];
}

export interface AppNotificationRecord {
  id: string;
  kind: NotificationKind;
  targetRole: NotificationTarget;
  title: string;
  message: string;
  entityId: string | null;
  createdAt: string;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierName: string;
  isRead: boolean;
}

export type RestockAuditAction =
  | 'REQUEST_CREATED'
  | 'SUPPLIER_REPLIED'
  | 'REQUEST_DECLINED'
  | 'REQUEST_CLOSED'
  | 'REQUEST_CANCELLED'
  | 'DELIVERY_PLANNED'
  | 'DELIVERY_PLAN_CANCELLED'
  | 'DELIVERY_RECEIVED';

export interface RestockAuditEventRecord {
  id: string;
  action: RestockAuditAction | string;
  summary: string;
  details: Record<string, unknown> | null;
  actorName: string;
  actorRole: 'ADMIN' | 'MANAGER' | 'CASHIER' | 'SUPPLIER';
  createdAt: string;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierName: string;
  restockRequestId: string | null;
  restockRequestNumber: string | null;
  deliveryPlanId: string | null;
  deliveryPlanNumber: string | null;
  receivingId: string | null;
  drNumber: string | null;
}

export interface RestockSyncPayload {
  restockRequests: RestockRequestRecord[];
  deliveryPlans: DeliveryPlanRecord[];
  auditEvents: RestockAuditEventRecord[];
  notifications: AppNotificationRecord[];
  unreadCount: number;
  catalogItems: SupplierCatalogItemRecord[];
  expiringBatches: ExpiringBatchRecord[];
  payables: SupplierPayableRecord[];
}
