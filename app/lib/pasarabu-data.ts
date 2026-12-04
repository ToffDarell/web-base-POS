export type RoleType = 'ADMIN' | 'MANAGER' | 'CASHIER' | 'SUPPLIER';

export const ROLE_LABELS: Record<RoleType, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Branch Manager',
  CASHIER: 'Cashier',
  SUPPLIER: 'Supplier'
};

export type SupplierTerms = 'COD' | 'CONS';

export interface BranchInfo {
  id: string;
  code: string;
  name: string;
  shortName: string;
  address: string;
  tinNo: string;
  minNo: string;
  permitNo: string;
  shiftNo: string;
  registerNo: string;
}

export interface SupplierRecord {
  branchScope?: 'ALL_BRANCHES' | 'SELECTED_BRANCHES';
  branchIds?: string[];
  paymentTiming?: 'ON_DELIVERY' | 'NET_DAYS' | 'WEEKLY' | 'BI_MONTHLY' | 'PDC' | 'CUSTOM';
  paymentNetDays?: number | null;
  paymentTermsNote?: string | null;
  id: string;
  code: string;
  name: string;
  tinNo: string;
  terms: SupplierTerms;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  bankDetails: string;
  cutoffSchedule: string;
  isActive: boolean;
}

export interface ProductMasterRecord {
  id: string;
  barcode: string;
  itemCode: string;
  stickerName: string;
  itemName: string;
  genericName: string;
  uom: string;
  restockUom?: string;
  department: string;
  division: string;
  brand: string;
  section: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  supplierTerms: SupplierTerms;
  // Cost & 4 Pricing Tiers (Screenshot 195051.png)
  unitCost: number;
  retailPrice: number;
  wholesalePrice: number;
  wholesaleDiscount: number; // %
  specialPrice: number;
  packPrice?: number;
  markupPercent: number;
  // Stock Card Quantities (Screenshot 200200.png: Beg + Del - Sales - Pullout + Adj = Bal)
  beginningQty: number;
  deliveriesQty: number;
  salesQty: number;
  pulloutQty: number;
  returnQty: number;
  adjustmentQty: number;
  lastPhysicalCount?: number;
  transferInQty?: number;
  transferOutQty?: number;
  minStockAlert: number;
  qtyPerBox: number;
  // Tags (Screenshot 195051.png)
  vatTag: 'V' | 'E';
  isSeniorEligible: boolean;
  isScaleTag: boolean;
  isPharmaTag: boolean;
  isSerialTag: boolean;
  isActive: boolean;
  lastModified: string;
}

export interface ReceivingDeliveryRecord {
  id: string;
  drNumber: string;
  poNumber: string;
  receivedAt: string;
  supplierCode: string;
  supplierName: string;
  supplierTerms: SupplierTerms;
  receivedBy: string;
  branchCode: string;
  itemsCount: number;
  totalQty: number;
  totalCost: number;
  status: 'POSTED' | 'VERIFIED';
  notes: string;
  lines: {
    barcode: string;
    itemName: string;
    qty: number;
    uom: string;
    unitCost: number;
    lineTotal: number;
  }[];
}

export interface PulloutRecord {
  branchId?: string;
  id: string;
  pulloutNumber: string;
  createdAt: string;
  supplierCode: string;
  supplierName: string;
  barcode: string;
  itemName: string;
  uom: string;
  qty: number;
  unitCost: number;
  totalCost: number;
  reason: 'EXPIRED' | 'BAD_ORDER' | 'STORE_RECALL';
  notes: string;
  loggedBy: string;
  status: 'DEDUCTED' | 'PENDING_PICKUP';
}

export interface SalesInvoiceRecord {
  branchId?: string;
  id: string;
  siNumber: string;
  transNumber: string;
  createdAt: string;
  dateOnly: string;
  customerName: string;
  cashierName: string;
  pricingTier: 'RETAIL' | 'WHOLESALE' | 'SPECIAL';
  paymentMethod: 'CASH' | 'GCASH' | 'MAYA' | 'CREDIT_CARD' | 'CHARGE_ACCOUNT';
  paymentRef?: string;
  grossAmount: number;
  discountType: 'NONE' | 'SENIOR' | 'PWD' | 'REGULAR';
  scPwdId?: string;
  discountAmount: number;
  vatableSales: number;
  vatExemptSales: number;
  vatAmount: number;
  netAmount: number;
  amountTendered: number;
  changeAmount: number;
  status: 'COMPLETED' | 'VOIDED' | 'RETURNED';
  shiftId?: string;
  supervisorVoidBy?: string;
  voidReason?: string;
  voidedAt?: string;
  isVatExemptOverride?: boolean;
  vatOverrideReason?: string;
  agentName?: string;
  items: {
    productId?: string;
    barcode: string;
    itemName: string;
    department: string;
    supplierName: string;
    qty: number;
    uom: string;
    unitPrice: number;
    originalUnitPrice?: number;
    isPriceOverridden?: boolean;
    priceOverrideReason?: string;
    isVatExempt?: boolean;
    unitCost: number;
    lineTotal: number;
  }[];
}

export interface ChargeAccountRecord {
  id: string;
  accountCode: string;
  companyName: string;
  accountType: 'TOUR_BUS_OPERATOR' | 'CORPORATE_BUYER' | 'HOTEL_PARTNER' | 'SCHOOL_COOP';
  contactPerson: string;
  phone: string;
  tinNo: string;
  creditLimit: number;
  current0to15: number;
  days30: number;
  days60: number;
  days90Plus: number;
  lastInvoiceSi: string;
  lastTransactionDate: string;
}

export interface LoyaltyMemberRecord {
  id: string;
  cardNumber: string;
  memberName: string;
  tier: 'GOLD_VIP' | 'TOUR_DRIVER_CLUB' | 'SILVER';
  phone: string;
  totalLifetimeSpend: number;
  pointsEarned: number;
  pointsRedeemed: number;
  pointsBalance: number;
  lastVisit: string;
}

export interface TourAgentCommissionRecord {
  id: string;
  date: string;
  agentCode: string;
  agentName: string;
  busCompany: string;
  busPlateNo: string;
  touristPax: number;
  siCount: number;
  grossSalesGenerated: number;
  commissionRate: number; // %
  commissionAmount: number;
  payoutStatus: 'PAID_CASH' | 'PENDING_CLAIM';
}

export interface StaffUserRecord {
  id: string;
  username: string;
  fullName: string;
  role: RoleType;
  branchName: string;
  supplierLinked?: string;
  supervisorPin?: string;
  isActive: boolean;
  lastLogin: string;
  permissions: string[];
}

// ============================================================================
// 1. BRANCHES
// ============================================================================
export const PASARABU_BRANCHES: BranchInfo[] = [
  {
    id: 'b-tagaytay',
    code: 'BRANCH-01',
    name: 'Tagaytay Main Branch (Rotonda)',
    shortName: 'Tagaytay Main Branch',
    address: 'Aguinaldo Highway, Brgy. Maharlika East, Tagaytay City, Cavite',
    tinNo: '009-482-910-001 VAT',
    minNo: '261027194142001',
    permitNo: 'FP-102026-054-0089123-00001',
    shiftNo: 'SHIFT #104 (OPEN)',
    registerNo: 'COUNTER-01'
  },
  {
    id: 'b-slex',
    code: 'BRANCH-02',
    name: 'SLEX Mamplasan Shell Northbound',
    shortName: 'SLEX Mamplasan',
    address: 'KM 38 South Luzon Expressway, Biñan, Laguna',
    tinNo: '009-482-910-002 VAT',
    minNo: '261027194142002',
    permitNo: 'FP-102026-054-0089124-00002',
    shiftNo: 'SHIFT #089 (OPEN)',
    registerNo: 'COUNTER-02'
  },
  {
    id: 'b-nlex',
    code: 'BRANCH-03',
    name: 'NLEX Lakeshore Pasalubong Center',
    shortName: 'NLEX Pampanga',
    address: 'KM 71 North Luzon Expressway, Mexico, Pampanga',
    tinNo: '009-482-910-003 VAT',
    minNo: '261027194142003',
    permitNo: 'FP-102026-054-0089125-00003',
    shiftNo: 'SHIFT #062 (OPEN)',
    registerNo: 'COUNTER-03'
  }
];

// ============================================================================
// 2. SUPPLIERS (Modeled from Screenshot 201532.png & 200200.png)
// ============================================================================
export const INITIAL_SUPPLIERS: SupplierRecord[] = [
  {
    id: 'sup-7',
    code: '2026007',
    name: 'EL RIMMS',
    tinNo: '742-819-003-000',
    terms: 'CONS',
    contactPerson: 'Rimm Dela Cruz',
    phone: '0917-842-9910',
    email: 'remittance@elrimms.ph',
    address: 'Sta. Maria Industrial Rd, Bulacan',
    bankDetails: 'BDO Unibank • 0041-8829-1024 (El Rimms Food Products)',
    cutoffSchedule: '15th & 30th Bi-Monthly Consignment Cutoff',
    isActive: true
  },
  {
    id: 'sup-1',
    code: '2026001',
    name: 'BAGUIO STRW - ARIEL',
    tinNo: '192-441-890-000',
    terms: 'COD',
    contactPerson: 'Ariel Mendoza',
    phone: '0918-334-1120',
    email: 'ariel.baguiojars@gmail.com',
    address: 'La Trinidad Strawberry Farm, Benguet',
    bankDetails: 'Cash on Delivery / GCash 0918-334-1120',
    cutoffSchedule: 'Upon Delivery (Outright COD)',
    isActive: true
  },
  {
    id: 'sup-2',
    code: '2026002',
    name: 'BREN RAPHAELS UBE',
    tinNo: '218-903-112-000',
    terms: 'COD',
    contactPerson: 'Bren Raphael',
    phone: '0917-550-2319',
    email: 'orders@brenraphaels.ph',
    address: 'Good Shepherd Rd, Mines View, Baguio City',
    bankDetails: 'BPI • 3091-4421-88 (Bren Raphaels Delicacies)',
    cutoffSchedule: 'Upon Delivery (Outright COD)',
    isActive: true
  },
  {
    id: 'sup-3',
    code: '2026003',
    name: 'RODILLAS CAKE',
    tinNo: '301-884-220-000',
    terms: 'COD',
    contactPerson: 'Maricel Rodilla',
    phone: '0920-911-8432',
    email: 'sales@rodillasyema.com',
    address: 'Tayabas City, Quezon Province',
    bankDetails: 'Metrobank • 219-7-21988410-2',
    cutoffSchedule: 'Upon Delivery (Outright COD)',
    isActive: true
  },
  {
    id: 'sup-9',
    code: '2026009',
    name: 'SAM LECHE FLAN',
    tinNo: '829-104-662-000',
    terms: 'CONS',
    contactPerson: 'Samantha Reyes',
    phone: '0917-612-4409',
    email: 'samlecheflan@yahoo.com',
    address: 'Silang Crossing West, Cavite',
    bankDetails: 'GCash • 0917-612-4409 / BPI 4429-1029-11',
    cutoffSchedule: 'Weekly Sunday Consignment Cutoff',
    isActive: true
  },
  {
    id: 'sup-8',
    code: '2026008',
    name: 'BBS',
    tinNo: '611-390-445-000',
    terms: 'CONS',
    contactPerson: 'Boyet Santos',
    phone: '0998-771-2093',
    email: 'bbs.pasalubong@gmail.com',
    address: 'Alfonso, Cavite',
    bankDetails: 'Landbank • 1421-0992-31',
    cutoffSchedule: '15th & 30th Bi-Monthly Consignment Cutoff',
    isActive: true
  },
  {
    id: 'sup-10',
    code: '2026010',
    name: 'SUPER CRISP',
    tinNo: '914-552-301-000',
    terms: 'CONS',
    contactPerson: 'Rico Villanueva',
    phone: '0917-209-8841',
    email: 'supercrisp.snacks@gmail.com',
    address: 'Imus, Cavite',
    bankDetails: 'BDO • 0082-1190-4421',
    cutoffSchedule: '15th & 30th Bi-Monthly Consignment Cutoff',
    isActive: true
  },
  {
    id: 'sup-12',
    code: '2026012',
    name: 'LITTLE MARIA',
    tinNo: '449-201-773-000',
    terms: 'CONS',
    contactPerson: 'Maria Lourdes',
    phone: '0917-998-3102',
    email: 'littlemaria.tarts@gmail.com',
    address: 'Maitim 2nd East, Tagaytay City',
    bankDetails: 'RCBC • 7710-2918-44',
    cutoffSchedule: '15th & 30th Bi-Monthly Consignment Cutoff',
    isActive: true
  },
  {
    id: 'sup-4',
    code: '2026004',
    name: 'STA ROSA - BALIBAGO',
    tinNo: '410-229-751-000',
    terms: 'COD',
    contactPerson: 'Ernesto Lim',
    phone: '0922-819-0045',
    email: 'balibago.trading@gmail.com',
    address: 'Balibago Complex, Sta. Rosa, Laguna',
    bankDetails: 'Cash on Delivery',
    cutoffSchedule: 'Upon Delivery (Outright COD)',
    isActive: true
  },
  {
    id: 'sup-5',
    code: '2026005',
    name: 'LANDERS STORE',
    tinNo: '502-118-994-000',
    terms: 'COD',
    contactPerson: 'Commercial Desk',
    phone: '02-8812-9900',
    email: 'b2b@landers.ph',
    address: 'Nuvali Blvd, Sta. Rosa, Laguna',
    bankDetails: 'Corporate Card / Cash',
    cutoffSchedule: 'Direct Purchase',
    isActive: true
  },
  {
    id: 'sup-6',
    code: '2026006',
    name: 'PUREGOLD STORE',
    tinNo: '005-882-310-000',
    terms: 'COD',
    contactPerson: 'Tindahan Ni Aling Puring Desk',
    phone: '046-413-2290',
    email: 'tagaytay@puregold.com.ph',
    address: 'San Jose, Tagaytay City',
    bankDetails: 'Direct Wholesale Purchase',
    cutoffSchedule: 'Direct Purchase',
    isActive: true
  }
];

// ============================================================================
// 3. PRODUCT MASTER LIST (Screenshots 195027.png, 195051.png, 200200.png, 195607.png)
// ============================================================================
export const INITIAL_PRODUCTS: ProductMasterRecord[] = [
  // EL RIMMS CONSIGNMENT ITEMS (Matches Screenshot 200200.png + active sales)
  {
    id: 'prod-1',
    barcode: '5510020260056',
    itemCode: '5510020260056',
    stickerName: 'ER CHICHARON BAGNET',
    itemName: 'EL RIMMS CHICHARON BAGNET',
    genericName: 'Crispy Pork Belly Chicharon',
    uom: 'pcs',
    department: 'Snacks & Chicharon',
    division: 'Savory Delicacies',
    brand: 'EL RIMMS',
    section: 'Gondola A-1 (Front Feature)',
    supplierId: 'sup-7',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    supplierTerms: 'CONS',
    unitCost: 130.00,
    retailPrice: 195.00,
    wholesalePrice: 165.00,
    wholesaleDiscount: 15.38,
    specialPrice: 160.00,
    markupPercent: 50.00,
    beginningQty: 29,
    deliveriesQty: 20,
    salesQty: 18,
    pulloutQty: 2,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10,
    qtyPerBox: 24,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-2',
    barcode: '5510020260018',
    itemCode: '5510020260018',
    stickerName: 'ER ISAW SPECIAL',
    itemName: 'EL RIMMS ISAW',
    genericName: 'Crispy Spiced Chicken Isaw',
    uom: 'pcs',
    department: 'Snacks & Chicharon',
    division: 'Savory Delicacies',
    brand: 'EL RIMMS',
    section: 'Gondola A-1 (Front Feature)',
    supplierId: 'sup-7',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    supplierTerms: 'CONS',
    unitCost: 110.00,
    retailPrice: 165.00,
    wholesalePrice: 140.00,
    wholesaleDiscount: 15.15,
    specialPrice: 135.00,
    markupPercent: 50.00,
    beginningQty: 47,
    deliveriesQty: 15,
    salesQty: 14,
    pulloutQty: 1,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12,
    qtyPerBox: 30,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-3',
    barcode: '5510020260032',
    itemCode: '5510020260032',
    stickerName: 'ER KASOY S-POUCH',
    itemName: 'EL RIMMS KASOY S-POUCH',
    genericName: 'Roasted Garlic Cashew Nuts',
    uom: 'pcs',
    department: 'Nuts & Delicacies',
    division: 'Nuts & Seeds',
    brand: 'EL RIMMS',
    section: 'Gondola A-2',
    supplierId: 'sup-7',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    supplierTerms: 'CONS',
    unitCost: 100.00,
    retailPrice: 150.00,
    wholesalePrice: 130.00,
    wholesaleDiscount: 13.33,
    specialPrice: 125.00,
    markupPercent: 50.00,
    beginningQty: 50,
    deliveriesQty: 25,
    salesQty: 25,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 15,
    qtyPerBox: 36,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-4',
    barcode: '5510020260049',
    itemCode: '5510020260049',
    stickerName: 'ER MIKI CRISP',
    itemName: 'EL RIMMS MIKI',
    genericName: 'Crunchy Seasoned Miki Noodles',
    uom: 'pcs',
    department: 'Snacks & Chicharon',
    division: 'Savory Delicacies',
    brand: 'EL RIMMS',
    section: 'Gondola A-1',
    supplierId: 'sup-7',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    supplierTerms: 'CONS',
    unitCost: 60.00,
    retailPrice: 90.00,
    wholesalePrice: 75.00,
    wholesaleDiscount: 16.67,
    specialPrice: 72.00,
    markupPercent: 50.00,
    beginningQty: 20,
    deliveriesQty: 10,
    salesQty: 22,
    pulloutQty: 1,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10, // Ending bal is 7 -> triggers Low Stock Alert!
    qtyPerBox: 40,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-5',
    barcode: '5510020260025',
    itemCode: '5510020260025',
    stickerName: 'ER SALMON SKIN',
    itemName: 'EL RIMMS SALMON SKIN',
    genericName: 'Salted Egg Crispy Salmon Skin',
    uom: 'pcs',
    department: 'Snacks & Chicharon',
    division: 'Seafood Snacks',
    brand: 'EL RIMMS',
    section: 'Gondola A-1',
    supplierId: 'sup-7',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    supplierTerms: 'CONS',
    unitCost: 110.00,
    retailPrice: 165.00,
    wholesalePrice: 140.00,
    wholesaleDiscount: 15.15,
    specialPrice: 135.00,
    markupPercent: 50.00,
    beginningQty: 50,
    deliveriesQty: 15,
    salesQty: 16,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12,
    qtyPerBox: 24,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // BAGUIO STRAWBERRY PRESERVES (Screenshot 195027.png)
  {
    id: 'prod-6',
    barcode: '1110020260045',
    itemCode: '1110020260045',
    stickerName: 'STRAW PRESERVE BIG',
    itemName: 'Strawberry Preserve - Big 450g',
    genericName: 'Whole Berry Strawberry Jam',
    uom: 'jar',
    department: 'Sweets & Jams',
    division: 'Cordillera Jars',
    brand: 'BAGUIO STRW',
    section: 'Shelf B-1',
    supplierId: 'sup-1',
    supplierCode: '2026001',
    supplierName: 'BAGUIO STRW - ARIEL',
    supplierTerms: 'COD',
    unitCost: 85.00,
    retailPrice: 220.00,
    wholesalePrice: 180.00,
    wholesaleDiscount: 18.18,
    specialPrice: 170.00,
    markupPercent: 158.82,
    beginningQty: 18,
    deliveriesQty: 12,
    salesQty: 24,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 8, // Bal is 6 -> Low Stock!
    qtyPerBox: 12,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-7',
    barcode: '1110020260038',
    itemCode: '1110020260038',
    stickerName: 'STRAW PRESERVE SML',
    itemName: 'Strawberry Preserve - Small 230g',
    genericName: 'Whole Berry Strawberry Jam Small',
    uom: 'jar',
    department: 'Sweets & Jams',
    division: 'Cordillera Jars',
    brand: 'BAGUIO STRW',
    section: 'Shelf B-1',
    supplierId: 'sup-1',
    supplierCode: '2026001',
    supplierName: 'BAGUIO STRW - ARIEL',
    supplierTerms: 'COD',
    unitCost: 55.00,
    retailPrice: 150.00,
    wholesalePrice: 130.00,
    wholesaleDiscount: 13.33,
    specialPrice: 120.00,
    markupPercent: 172.73,
    beginningQty: 40,
    deliveriesQty: 24,
    salesQty: 30,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12,
    qtyPerBox: 24,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // BREN RAPHAELS UBE JAM
  {
    id: 'prod-8',
    barcode: '4897122221859',
    itemCode: '4897122221859',
    stickerName: 'BREN UBE JAM 450G',
    itemName: 'Bren Raphaels Ube Halaya Jam 450g',
    genericName: 'Creamy Mountain Ube Halaya',
    uom: 'jar',
    department: 'Sweets & Jams',
    division: 'Cordillera Jars',
    brand: 'BREN RAPHAELS',
    section: 'Shelf B-2',
    supplierId: 'sup-2',
    supplierCode: '2026002',
    supplierName: 'BREN RAPHAELS UBE',
    supplierTerms: 'COD',
    unitCost: 180.00,
    retailPrice: 250.00,
    wholesalePrice: 220.00,
    wholesaleDiscount: 12.00,
    specialPrice: 215.00,
    markupPercent: 38.89,
    beginningQty: 36,
    deliveriesQty: 24,
    salesQty: 38,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10,
    qtyPerBox: 12,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // RODILLAS YEMA CAKE
  {
    id: 'prod-9',
    barcode: '480016027527',
    itemCode: '480016027527',
    stickerName: 'RODILLAS YEMA MINI',
    itemName: 'Rodillas Yema Cake Original Box',
    genericName: 'Quezon Custard Yema Chiffon Cake',
    uom: 'box',
    department: 'Pastries & Cakes',
    division: 'Fresh Bakeshop',
    brand: 'RODILLAS',
    section: 'Chiller Counter C-1',
    supplierId: 'sup-3',
    supplierCode: '2026003',
    supplierName: 'RODILLAS CAKE',
    supplierTerms: 'COD',
    unitCost: 220.00,
    retailPrice: 320.00,
    wholesalePrice: 280.00,
    wholesaleDiscount: 12.50,
    specialPrice: 270.00,
    markupPercent: 45.45,
    beginningQty: 25,
    deliveriesQty: 20,
    salesQty: 36,
    pulloutQty: 1,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10, // Bal is 8 -> Low stock alert!
    qtyPerBox: 10,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // SAM LECHE FLAN (Consignment)
  {
    id: 'prod-10',
    barcode: '480016027528',
    itemCode: '480016027528',
    stickerName: 'SAM LECHE FLAN',
    itemName: 'Sam Leche Flan Special Llanera',
    genericName: 'Rich Egg Yolk Caramel Custard',
    uom: 'pcs',
    department: 'Pastries & Cakes',
    division: 'Chilled Desserts',
    brand: 'SAM FLAN',
    section: 'Chiller Counter C-2',
    supplierId: 'sup-9',
    supplierCode: '2026009',
    supplierName: 'SAM LECHE FLAN',
    supplierTerms: 'CONS',
    unitCost: 90.00,
    retailPrice: 140.00,
    wholesalePrice: 115.00,
    wholesaleDiscount: 17.86,
    specialPrice: 110.00,
    markupPercent: 55.56,
    beginningQty: 30,
    deliveriesQty: 20,
    salesQty: 31,
    pulloutQty: 2,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10,
    qtyPerBox: 15,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // STA ROSA - BALIBAGO ITEMS (Screenshot 195027.png)
  {
    id: 'prod-11',
    barcode: '4809015610015',
    itemCode: '4809015610015',
    stickerName: 'SUNSHINE BISCOCHO',
    itemName: "Sunshine's BreadMart Butter Biscocho",
    genericName: 'Toasted Butter Sugar Bread',
    uom: 'pack',
    department: 'Pastries & Cakes',
    division: 'Dry Bakery',
    brand: 'SUNSHINE',
    section: 'Gondola C-1',
    supplierId: 'sup-4',
    supplierCode: '2026004',
    supplierName: 'STA ROSA - BALIBAGO',
    supplierTerms: 'COD',
    unitCost: 92.00,
    retailPrice: 160.00,
    wholesalePrice: 140.00,
    wholesaleDiscount: 12.50,
    specialPrice: 135.00,
    markupPercent: 73.91,
    beginningQty: 28,
    deliveriesQty: 0,
    salesQty: 10,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10,
    qtyPerBox: 20,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-12',
    barcode: '4800365100416',
    itemCode: '4800365100416',
    stickerName: 'SUPER CRUNCH PUFFS',
    itemName: 'Super Crunch / Cheddar Cheese Puffs',
    genericName: 'Baked Cheese Corn Puffs Tub',
    uom: 'pcs',
    department: 'Snacks & Chicharon',
    division: 'Biscuits & Tubs',
    brand: 'SUPER CRUNCH',
    section: 'Gondola C-2',
    supplierId: 'sup-4',
    supplierCode: '2026004',
    supplierName: 'STA ROSA - BALIBAGO',
    supplierTerms: 'COD',
    unitCost: 83.00,
    retailPrice: 150.00,
    wholesalePrice: 130.00,
    wholesaleDiscount: 13.33,
    specialPrice: 125.00,
    markupPercent: 80.72,
    beginningQty: 16,
    deliveriesQty: 0,
    salesQty: 12,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 8, // Bal is 4 -> Low Stock!
    qtyPerBox: 12,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // LITTLE MARIA TARTS (Consignment)
  {
    id: 'prod-13',
    barcode: '202601200043',
    itemCode: '202601200043',
    stickerName: 'LM BOAT TART ASSORT',
    itemName: 'Little Maria Tagaytay Boat Tart Box',
    genericName: 'Caramel Macapuno & Pineapple Boat Tarts',
    uom: 'box',
    department: 'Pastries & Cakes',
    division: 'Tagaytay Specialties',
    brand: 'LITTLE MARIA',
    section: 'Island Table 1',
    supplierId: 'sup-12',
    supplierCode: '2026012',
    supplierName: 'LITTLE MARIA',
    supplierTerms: 'CONS',
    unitCost: 115.00,
    retailPrice: 175.00,
    wholesalePrice: 150.00,
    wholesaleDiscount: 14.29,
    specialPrice: 145.00,
    markupPercent: 52.17,
    beginningQty: 25,
    deliveriesQty: 15,
    salesQty: 33,
    pulloutQty: 1,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 10, // Bal is 6 -> Low stock!
    qtyPerBox: 24,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // LANDERS COFFEE (Screenshot 195027.png)
  {
    id: 'prod-14',
    barcode: '14806529980327',
    itemCode: '14806529980327',
    stickerName: 'WORKERS BLEND 5IN1',
    itemName: 'Workers Blend / Barako 5-in-1 Coffee',
    genericName: 'Batangas Kapeng Barako Pouch',
    uom: 'pouch',
    department: 'Coffee & Pantry',
    division: 'Hot Beverages',
    brand: 'WORKERS BLEND',
    section: 'Shelf D-1',
    supplierId: 'sup-5',
    supplierCode: '2026005',
    supplierName: 'LANDERS STORE',
    supplierTerms: 'COD',
    unitCost: 150.00,
    retailPrice: 210.00,
    wholesalePrice: 185.00,
    wholesaleDiscount: 11.90,
    specialPrice: 180.00,
    markupPercent: 40.00,
    beginningQty: 15,
    deliveriesQty: 10,
    salesQty: 18,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 6,
    qtyPerBox: 20,
    vatTag: 'E',
    isSeniorEligible: true,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  // PUREGOLD BEVERAGES (Screenshot 195607.png)
  {
    id: 'prod-15',
    barcode: '14800016027526',
    itemCode: '14800016027526',
    stickerName: 'C2 APPLE 230ML',
    itemName: 'C2 Apple 230ML Solo Bottle',
    genericName: 'Brewed Green Tea Apple Drink',
    uom: 'bottle',
    department: 'Beverages',
    division: 'Cold Drinks',
    brand: 'URC C2',
    section: 'Beverage Cooler 1',
    supplierId: 'sup-6',
    supplierCode: '2026006',
    supplierName: 'PUREGOLD STORE',
    supplierTerms: 'COD',
    unitCost: 15.00,
    retailPrice: 25.00,
    wholesalePrice: 20.00,
    wholesaleDiscount: 20.00,
    specialPrice: 19.00,
    markupPercent: 66.67,
    beginningQty: 36,
    deliveriesQty: 24,
    salesQty: 48,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12,
    qtyPerBox: 24,
    vatTag: 'V',
    isSeniorEligible: false,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-16',
    barcode: '4801981118502',
    itemCode: '4801981118502',
    stickerName: 'COKE MISMO 290ML',
    itemName: 'COKE MISMO 290ML PET',
    genericName: 'Coca-Cola Original Mismo',
    uom: 'bottle',
    department: 'Beverages',
    division: 'Cold Drinks',
    brand: 'COCA-COLA',
    section: 'Beverage Cooler 1',
    supplierId: 'sup-6',
    supplierCode: '2026006',
    supplierName: 'PUREGOLD STORE',
    supplierTerms: 'COD',
    unitCost: 14.00,
    retailPrice: 22.00,
    wholesalePrice: 18.00,
    wholesaleDiscount: 18.18,
    specialPrice: 17.00,
    markupPercent: 57.14,
    beginningQty: 34,
    deliveriesQty: 24,
    salesQty: 48,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12, // Bal is 10 -> Low stock!
    qtyPerBox: 12,
    vatTag: 'V',
    isSeniorEligible: false,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-17',
    barcode: '4801981299362',
    itemCode: '4801981299362',
    stickerName: 'ROYAL MISMO 290ML',
    itemName: 'ROYAL MISMO 290ML PET',
    genericName: 'Royal Tru-Orange Mismo',
    uom: 'bottle',
    department: 'Beverages',
    division: 'Cold Drinks',
    brand: 'COCA-COLA',
    section: 'Beverage Cooler 2',
    supplierId: 'sup-6',
    supplierCode: '2026006',
    supplierName: 'PUREGOLD STORE',
    supplierTerms: 'COD',
    unitCost: 14.00,
    retailPrice: 22.00,
    wholesalePrice: 18.00,
    wholesaleDiscount: 18.18,
    specialPrice: 17.00,
    markupPercent: 57.14,
    beginningQty: 24,
    deliveriesQty: 12,
    salesQty: 24,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12,
    qtyPerBox: 12,
    vatTag: 'V',
    isSeniorEligible: false,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  },
  {
    id: 'prod-18',
    barcode: '4801981118601',
    itemCode: '4801981118601',
    stickerName: 'SPRITE MISMO 290ML',
    itemName: 'SPRITE MISMO 290ML PET',
    genericName: 'Sprite Lemon-Lime Mismo',
    uom: 'bottle',
    department: 'Beverages',
    division: 'Cold Drinks',
    brand: 'COCA-COLA',
    section: 'Beverage Cooler 2',
    supplierId: 'sup-6',
    supplierCode: '2026006',
    supplierName: 'PUREGOLD STORE',
    supplierTerms: 'COD',
    unitCost: 14.00,
    retailPrice: 22.00,
    wholesalePrice: 18.00,
    wholesaleDiscount: 18.18,
    specialPrice: 17.00,
    markupPercent: 57.14,
    beginningQty: 24,
    deliveriesQty: 12,
    salesQty: 24,
    pulloutQty: 0,
    returnQty: 0,
    adjustmentQty: 0,
    minStockAlert: 12,
    qtyPerBox: 12,
    vatTag: 'V',
    isSeniorEligible: false,
    isScaleTag: false,
    isPharmaTag: false,
    isSerialTag: false,
    isActive: true,
    lastModified: '10/27/2026'
  }
];

// Helper formula for Stock Card Ending Balance (Screenshot 200200.png)
export { computeEndingBalance } from './inventory';

// ============================================================================
// 4. RECEIVING DELIVERIES LOG (Screenshot 200312.png)
// ============================================================================
export const INITIAL_RECEIVINGS: ReceivingDeliveryRecord[] = [
  {
    id: 'rec-1',
    drNumber: 'DR-2026-1089',
    poNumber: 'PO-2026-0412',
    receivedAt: '10/27/2026 08:15 AM',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    supplierTerms: 'CONS',
    receivedBy: 'DBA (Inventory Clerk)',
    branchCode: 'BRANCH-01',
    itemsCount: 5,
    totalQty: 85,
    totalCost: 9050.00,
    status: 'VERIFIED',
    notes: 'Consignment restock batch — sealed vacuum packs verified intact.',
    lines: [
      { barcode: '5510020260056', itemName: 'EL RIMMS CHICHARON BAGNET', qty: 20, uom: 'pcs', unitCost: 130, lineTotal: 2600 },
      { barcode: '5510020260018', itemName: 'EL RIMMS ISAW', qty: 15, uom: 'pcs', unitCost: 110, lineTotal: 1650 },
      { barcode: '5510020260032', itemName: 'EL RIMMS KASOY S-POUCH', qty: 25, uom: 'pcs', unitCost: 100, lineTotal: 2500 },
      { barcode: '5510020260049', itemName: 'EL RIMMS MIKI', qty: 10, uom: 'pcs', unitCost: 60, lineTotal: 600 },
      { barcode: '5510020260025', itemName: 'EL RIMMS SALMON SKIN', qty: 15, uom: 'pcs', unitCost: 110, lineTotal: 1650 }
    ]
  },
  {
    id: 'rec-2',
    drNumber: 'DR-2026-1088',
    poNumber: 'PO-2026-0410',
    receivedAt: '10/26/2026 09:40 AM',
    supplierCode: '2026001',
    supplierName: 'BAGUIO STRW - ARIEL',
    supplierTerms: 'COD',
    receivedBy: 'Jomar (Stock Clerk)',
    branchCode: 'BRANCH-01',
    itemsCount: 2,
    totalQty: 36,
    totalCost: 2340.00,
    status: 'POSTED',
    notes: 'Baguio highway van drop-off; paid COD via Petty Cash voucher.',
    lines: [
      { barcode: '1110020260045', itemName: 'Strawberry Preserve - Big 450g', qty: 12, uom: 'jar', unitCost: 85, lineTotal: 1020 },
      { barcode: '1110020260038', itemName: 'Strawberry Preserve - Small 230g', qty: 24, uom: 'jar', unitCost: 55, lineTotal: 1320 }
    ]
  },
  {
    id: 'rec-3',
    drNumber: 'DR-2026-1085',
    poNumber: 'PO-2026-0408',
    receivedAt: '10/25/2026 02:10 PM',
    supplierCode: '2026009',
    supplierName: 'SAM LECHE FLAN',
    supplierTerms: 'CONS',
    receivedBy: 'DBA (Inventory Clerk)',
    branchCode: 'BRANCH-01',
    itemsCount: 1,
    totalQty: 20,
    totalCost: 1800.00,
    status: 'VERIFIED',
    notes: 'Chilled llanera tubs placed directly in Chiller C-2.',
    lines: [
      { barcode: '480016027528', itemName: 'Sam Leche Flan Special Llanera', qty: 20, uom: 'pcs', unitCost: 90, lineTotal: 1800 }
    ]
  },
  {
    id: 'rec-4',
    drNumber: 'DR-2026-1082',
    poNumber: 'PO-2026-0405',
    receivedAt: '10/24/2026 11:00 AM',
    supplierCode: '2026003',
    supplierName: 'RODILLAS CAKE',
    supplierTerms: 'COD',
    receivedBy: 'Jomar (Stock Clerk)',
    branchCode: 'BRANCH-01',
    itemsCount: 1,
    totalQty: 20,
    totalCost: 4400.00,
    status: 'POSTED',
    notes: 'Fresh Quezon batch with Nov 3 expiry.',
    lines: [
      { barcode: '480016027527', itemName: 'Rodillas Yema Cake Original Box', qty: 20, uom: 'box', unitCost: 220, lineTotal: 4400 }
    ]
  }
];

// ============================================================================
// 5. PULLOUTS / BAD ORDERS LOG
// ============================================================================
export const INITIAL_PULLOUTS: PulloutRecord[] = [
  {
    id: 'po-1',
    pulloutNumber: 'PO-202610-001',
    createdAt: '10/27/2026 04:20 PM',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    barcode: '5510020260056',
    itemName: 'EL RIMMS CHICHARON BAGNET',
    uom: 'pcs',
    qty: 2,
    unitCost: 130.00,
    totalCost: 260.00,
    reason: 'BAD_ORDER',
    notes: 'Pouch seal punctured during customer rack handling; lost crispness.',
    loggedBy: 'DBA',
    status: 'DEDUCTED'
  },
  {
    id: 'po-2',
    pulloutNumber: 'PO-202610-002',
    createdAt: '10/26/2026 06:10 PM',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    barcode: '5510020260018',
    itemName: 'EL RIMMS ISAW',
    uom: 'pcs',
    qty: 1,
    unitCost: 110.00,
    totalCost: 110.00,
    reason: 'BAD_ORDER',
    notes: 'Crushed packaging at bottom of display basket.',
    loggedBy: 'CASHIER2',
    status: 'DEDUCTED'
  },
  {
    id: 'po-3',
    pulloutNumber: 'PO-202610-003',
    createdAt: '10/25/2026 05:00 PM',
    supplierCode: '2026007',
    supplierName: 'EL RIMMS',
    barcode: '5510020260049',
    itemName: 'EL RIMMS MIKI',
    uom: 'pcs',
    qty: 1,
    unitCost: 60.00,
    totalCost: 60.00,
    reason: 'EXPIRED',
    notes: 'Pulled 2 days prior to best-before date per FEFO policy.',
    loggedBy: 'DBA',
    status: 'DEDUCTED'
  },
  {
    id: 'po-4',
    pulloutNumber: 'PO-202610-004',
    createdAt: '10/27/2026 11:30 AM',
    supplierCode: '2026009',
    supplierName: 'SAM LECHE FLAN',
    barcode: '480016027528',
    itemName: 'Sam Leche Flan Special Llanera',
    uom: 'pcs',
    qty: 2,
    unitCost: 90.00,
    totalCost: 180.00,
    reason: 'EXPIRED',
    notes: 'Chiller shelf life reached (5 days); set aside for vendor pickup.',
    loggedBy: 'Jomar',
    status: 'DEDUCTED'
  },
  {
    id: 'po-5',
    pulloutNumber: 'PO-202610-005',
    createdAt: '10/26/2026 03:45 PM',
    supplierCode: '2026012',
    supplierName: 'LITTLE MARIA',
    barcode: '202601200043',
    itemName: 'Little Maria Tagaytay Boat Tart Box',
    uom: 'box',
    qty: 1,
    unitCost: 115.00,
    totalCost: 115.00,
    reason: 'BAD_ORDER',
    notes: 'Cracked acetate box lid.',
    loggedBy: 'DBA',
    status: 'DEDUCTED'
  }
];

// ============================================================================
// 6. SEQUENTIAL SALES INVOICES (SI#) & VOID AUDIT TRAIL
// ============================================================================
export const INITIAL_SALES_INVOICES: SalesInvoiceRecord[] = [
  {
    id: 'si-23',
    siNumber: '000000000023',
    transNumber: '000000000023',
    createdAt: '10/27/2026 07:48 PM',
    dateOnly: '2026-10-27',
    customerName: 'WALK-IN',
    cashierName: 'CASHIER2',
    pricingTier: 'RETAIL',
    paymentMethod: 'CASH',
    grossAmount: 890.00,
    discountType: 'NONE',
    discountAmount: 0,
    vatableSales: 794.64,
    vatExemptSales: 0,
    vatAmount: 95.36,
    netAmount: 890.00,
    amountTendered: 1000.00,
    changeAmount: 110.00,
    status: 'COMPLETED',
    items: [
      { barcode: '5510020260056', itemName: 'EL RIMMS CHICHARON BAGNET', department: 'Snacks & Chicharon', supplierName: 'EL RIMMS', qty: 2, uom: 'pcs', unitPrice: 195, unitCost: 130, lineTotal: 390 },
      { barcode: '4897122221859', itemName: 'Bren Raphaels Ube Halaya Jam 450g', department: 'Sweets & Jams', supplierName: 'BREN RAPHAELS UBE', qty: 2, uom: 'jar', unitPrice: 250, unitCost: 180, lineTotal: 500 }
    ]
  },
  {
    id: 'si-22',
    siNumber: '000000000022',
    transNumber: '000000000022',
    createdAt: '10/27/2026 07:12 PM',
    dateOnly: '2026-10-27',
    customerName: 'LOLA CORAZON DIZON',
    cashierName: 'CASHIER2',
    pricingTier: 'RETAIL',
    paymentMethod: 'GCASH',
    paymentRef: 'GC-994810234',
    grossAmount: 685.00,
    discountType: 'SENIOR',
    scPwdId: 'OSCA-TG-44821',
    discountAmount: 195.71,
    vatableSales: 0,
    vatExemptSales: 611.61,
    vatAmount: 0,
    netAmount: 489.29,
    amountTendered: 489.29,
    changeAmount: 0,
    status: 'COMPLETED',
    items: [
      { barcode: '5510020260025', itemName: 'EL RIMMS SALMON SKIN', department: 'Snacks & Chicharon', supplierName: 'EL RIMMS', qty: 1, uom: 'pcs', unitPrice: 165, unitCost: 110, lineTotal: 165 },
      { barcode: '480016027527', itemName: 'Rodillas Yema Cake Original Box', department: 'Pastries & Cakes', supplierName: 'RODILLAS CAKE', qty: 1, uom: 'box', unitPrice: 320, unitCost: 220, lineTotal: 320 },
      { barcode: '1110020260038', itemName: 'Strawberry Preserve - Small 230g', department: 'Sweets & Jams', supplierName: 'BAGUIO STRW - ARIEL', qty: 1, uom: 'jar', unitPrice: 150, unitCost: 55, lineTotal: 150 },
      { barcode: '14800016027526', itemName: 'C2 Apple 230ML Solo Bottle', department: 'Beverages', supplierName: 'PUREGOLD STORE', qty: 2, uom: 'bottle', unitPrice: 25, unitCost: 15, lineTotal: 50 }
    ]
  },
  {
    id: 'si-21',
    siNumber: '000000000021',
    transNumber: '000000000021',
    createdAt: '10/27/2026 06:35 PM',
    dateOnly: '2026-10-27',
    customerName: 'BIYAHE TOUR TRANSPORT CORP.',
    cashierName: 'CASHIER1',
    pricingTier: 'WHOLESALE',
    paymentMethod: 'CHARGE_ACCOUNT',
    paymentRef: 'PO-TOUR-882',
    grossAmount: 4410.00,
    discountType: 'NONE',
    discountAmount: 0,
    vatableSales: 3937.50,
    vatExemptSales: 0,
    vatAmount: 472.50,
    netAmount: 4410.00,
    amountTendered: 4410.00,
    changeAmount: 0,
    status: 'COMPLETED',
    agentName: 'Kuya Bong (Bus #ALA-4492)',
    items: [
      { barcode: '5510020260056', itemName: 'EL RIMMS CHICHARON BAGNET', department: 'Snacks & Chicharon', supplierName: 'EL RIMMS', qty: 10, uom: 'pcs', unitPrice: 165, unitCost: 130, lineTotal: 1650 },
      { barcode: '5510020260032', itemName: 'EL RIMMS KASOY S-POUCH', department: 'Nuts & Delicacies', supplierName: 'EL RIMMS', qty: 12, uom: 'pcs', unitPrice: 130, unitCost: 100, lineTotal: 1560 },
      { barcode: '202601200043', itemName: 'Little Maria Tagaytay Boat Tart Box', department: 'Pastries & Cakes', supplierName: 'LITTLE MARIA', qty: 8, uom: 'box', unitPrice: 150, unitCost: 115, lineTotal: 1200 }
    ]
  },
  {
    id: 'si-20',
    siNumber: '000000000020',
    transNumber: '000000000020',
    createdAt: '10/27/2026 05:50 PM',
    dateOnly: '2026-10-27',
    customerName: 'ANTONIO REYES (PWD)',
    cashierName: 'CASHIER1',
    pricingTier: 'RETAIL',
    paymentMethod: 'MAYA',
    paymentRef: 'MY-7721904',
    grossAmount: 470.00,
    discountType: 'PWD',
    scPwdId: 'PWD-0421-9910',
    discountAmount: 134.29,
    vatableSales: 0,
    vatExemptSales: 419.64,
    vatAmount: 0,
    netAmount: 335.71,
    amountTendered: 335.71,
    changeAmount: 0,
    status: 'COMPLETED',
    items: [
      { barcode: '5510020260018', itemName: 'EL RIMMS ISAW', department: 'Snacks & Chicharon', supplierName: 'EL RIMMS', qty: 2, uom: 'pcs', unitPrice: 165, unitCost: 110, lineTotal: 330 },
      { barcode: '480016027528', itemName: 'Sam Leche Flan Special Llanera', department: 'Pastries & Cakes', supplierName: 'SAM LECHE FLAN', qty: 1, uom: 'pcs', unitPrice: 140, unitCost: 90, lineTotal: 140 }
    ]
  },
  {
    id: 'si-19',
    siNumber: '000000000019',
    transNumber: '000000000019',
    createdAt: '10/27/2026 04:15 PM',
    dateOnly: '2026-10-27',
    customerName: 'WALK-IN',
    cashierName: 'CASHIER2',
    pricingTier: 'RETAIL',
    paymentMethod: 'CASH',
    grossAmount: 390.00,
    discountType: 'NONE',
    discountAmount: 0,
    vatableSales: 0,
    vatExemptSales: 0,
    vatAmount: 0,
    netAmount: 0,
    amountTendered: 0,
    changeAmount: 0,
    status: 'VOIDED',
    supervisorVoidBy: 'DBA (Supervisor PIN #8899)',
    voidReason: 'Customer switched from Retail to Wholesale box tier; re-rung on SI#000000000021',
    items: [
      { barcode: '5510020260056', itemName: 'EL RIMMS CHICHARON BAGNET', department: 'Snacks & Chicharon', supplierName: 'EL RIMMS', qty: 2, uom: 'pcs', unitPrice: 195, unitCost: 130, lineTotal: 390 }
    ]
  },
  {
    id: 'si-07',
    siNumber: '000000000007',
    transNumber: '000000000007',
    createdAt: '10/23/2026 06:47 PM',
    dateOnly: '2026-10-23',
    customerName: 'WALK-IN | 12345',
    cashierName: 'CASHIER1',
    pricingTier: 'RETAIL',
    paymentMethod: 'CREDIT_CARD',
    paymentRef: 'VISA-4419',
    grossAmount: 60.00,
    discountType: 'SENIOR',
    scPwdId: '12345',
    discountAmount: 3.00,
    vatableSales: 0,
    vatExemptSales: 60.00,
    vatAmount: 0,
    netAmount: 57.00,
    amountTendered: 57.00,
    changeAmount: 0,
    status: 'COMPLETED',
    items: [
      { barcode: '1110020260038', itemName: 'DELMONTE PINEAPPLE / PRESERVE', department: 'Sweets & Jams', supplierName: 'BAGUIO STRW - ARIEL', qty: 1, uom: 'jar', unitPrice: 60, unitCost: 45, lineTotal: 60 }
    ]
  }
];

// ============================================================================
// 7. CREDIT & ACCOUNTS RECEIVABLE (AR) + LOYALTY POINTS
// ============================================================================
export const INITIAL_CHARGE_ACCOUNTS: ChargeAccountRecord[] = [
  {
    id: 'ar-1',
    accountCode: 'AR-TOUR-001',
    companyName: 'Biyahe Tour Transport Corp.',
    accountType: 'TOUR_BUS_OPERATOR',
    contactPerson: 'Capt. Roberto Sandoval',
    phone: '0917-801-2240',
    tinNo: '008-412-901-000',
    creditLimit: 50000,
    current0to15: 14850,
    days30: 6200,
    days60: 0,
    days90Plus: 0,
    lastInvoiceSi: '000000000021',
    lastTransactionDate: '10/27/2026'
  },
  {
    id: 'ar-2',
    accountCode: 'AR-CORP-002',
    companyName: 'Cavite Highlands Country Club',
    accountType: 'HOTEL_PARTNER',
    contactPerson: 'Ms. Katrina Yu (Purchasing)',
    phone: '046-483-9000',
    tinNo: '004-992-310-000',
    creditLimit: 100000,
    current0to15: 22400,
    days30: 12800,
    days60: 4500,
    days90Plus: 0,
    lastInvoiceSi: '000000000015',
    lastTransactionDate: '10/24/2026'
  },
  {
    id: 'ar-3',
    accountCode: 'AR-CORP-003',
    companyName: 'Laguna Technopark Employees Coop',
    accountType: 'CORPORATE_BUYER',
    contactPerson: 'Engr. Dennis Macapagal',
    phone: '0918-992-4100',
    tinNo: '007-331-882-000',
    creditLimit: 75000,
    current0to15: 8900,
    days30: 0,
    days60: 5400,
    days90Plus: 3200,
    lastInvoiceSi: '000000000012',
    lastTransactionDate: '10/18/2026'
  },
  {
    id: 'ar-4',
    accountCode: 'AR-TOUR-004',
    companyName: 'Lakbay Pilipinas Educational Tours',
    accountType: 'SCHOOL_COOP',
    contactPerson: 'Maam Evelyn Castro',
    phone: '0920-944-1182',
    tinNo: '009-112-409-000',
    creditLimit: 40000,
    current0to15: 9650,
    days30: 0,
    days60: 0,
    days90Plus: 0,
    lastInvoiceSi: '000000000018',
    lastTransactionDate: '10/26/2026'
  }
];

export const INITIAL_LOYALTY_MEMBERS: LoyaltyMemberRecord[] = [
  {
    id: 'pts-1',
    cardNumber: 'PSB-8801-2026',
    memberName: 'Bong "Kuya Bong" Alvarez',
    tier: 'TOUR_DRIVER_CLUB',
    phone: '0917-449-8821',
    totalLifetimeSpend: 184500,
    pointsEarned: 1845,
    pointsRedeemed: 600,
    pointsBalance: 1245,
    lastVisit: '10/27/2026'
  },
  {
    id: 'pts-2',
    cardNumber: 'PSB-8802-2026',
    memberName: 'Dra. Maria Victoria Solis',
    tier: 'GOLD_VIP',
    phone: '0918-221-9043',
    totalLifetimeSpend: 92400,
    pointsEarned: 924,
    pointsRedeemed: 150,
    pointsBalance: 774,
    lastVisit: '10/26/2026'
  },
  {
    id: 'pts-3',
    cardNumber: 'PSB-8803-2026',
    memberName: 'Joel "Kap" Pangilinan',
    tier: 'TOUR_DRIVER_CLUB',
    phone: '0998-310-7741',
    totalLifetimeSpend: 142000,
    pointsEarned: 1420,
    pointsRedeemed: 500,
    pointsBalance: 920,
    lastVisit: '10/27/2026'
  },
  {
    id: 'pts-4',
    cardNumber: 'PSB-8804-2026',
    memberName: 'Clarissa Montemayor',
    tier: 'SILVER',
    phone: '0917-662-1109',
    totalLifetimeSpend: 28900,
    pointsEarned: 289,
    pointsRedeemed: 0,
    pointsBalance: 289,
    lastVisit: '10/25/2026'
  }
];

// ============================================================================
// 8. TOUR BUS / AGENT REFERRAL COMMISSIONS (Screenshot 200433.png)
// ============================================================================
export const INITIAL_AGENT_COMMISSIONS: TourAgentCommissionRecord[] = [
  {
    id: 'ag-1',
    date: '10/27/2026',
    agentCode: 'AG-001',
    agentName: 'Kuya Bong Alvarez',
    busCompany: 'Biyahe Tour Transport Corp.',
    busPlateNo: 'ALA-4492 (49-Seater Coaster)',
    touristPax: 46,
    siCount: 14,
    grossSalesGenerated: 24850.00,
    commissionRate: 5.0,
    commissionAmount: 1242.50,
    payoutStatus: 'PAID_CASH'
  },
  {
    id: 'ag-2',
    date: '10/27/2026',
    agentCode: 'AG-002',
    agentName: 'Joel "Kap" Pangilinan',
    busCompany: 'Southbound Express Tours',
    busPlateNo: 'NBO-8810 (Tourist Bus)',
    touristPax: 52,
    siCount: 19,
    grossSalesGenerated: 31400.00,
    commissionRate: 6.0,
    commissionAmount: 1884.00,
    payoutStatus: 'PENDING_CLAIM'
  },
  {
    id: 'ag-3',
    date: '10/26/2026',
    agentCode: 'AG-003',
    agentName: 'Rommel Macaraeg',
    busCompany: 'Lakbay Pilipinas Educational Tours',
    busPlateNo: 'CBD-2109 (Bus #3)',
    touristPax: 58,
    siCount: 22,
    grossSalesGenerated: 19600.00,
    commissionRate: 5.0,
    commissionAmount: 980.00,
    payoutStatus: 'PAID_CASH'
  }
];

// ============================================================================
// 9. STAFF & USER ACCOUNTS (Screenshot 200456.png)
// ============================================================================
export const INITIAL_STAFF_USERS: StaffUserRecord[] = [
  {
    id: 'usr-1',
    username: 'DBA',
    fullName: 'Cristofferson (Store Owner / System Admin)',
    role: 'ADMIN',
    branchName: 'All Branches (Tagaytay / SLEX / NLEX)',
    supervisorPin: '8899',
    isActive: true,
    lastLogin: '10/28/2026 12:40 AM',
    permissions: ['POS_CONSOLE', 'PRODUCT_MASTER', 'SUPPLIER_CONSIGNMENT', 'INVENTORY_AUDIT', 'SALES_VOID', 'AR_CREDIT', 'BIR_ZREAD', 'USER_SECURITY']
  },
  {
    id: 'usr-2',
    username: 'MGR_TAGAYTAY',
    fullName: 'Marites Villanueva (Branch Supervisor)',
    role: 'MANAGER',
    branchName: 'Tagaytay Main Branch',
    supervisorPin: '4321',
    isActive: true,
    lastLogin: '10/27/2026 09:00 PM',
    permissions: ['POS_CONSOLE', 'PRODUCT_MASTER', 'SUPPLIER_CONSIGNMENT', 'INVENTORY_AUDIT', 'SALES_VOID', 'BIR_ZREAD']
  },
  {
    id: 'usr-3',
    username: 'CASHIER1',
    fullName: 'Clarissa Dizon (Morning Shift Cashier)',
    role: 'CASHIER',
    branchName: 'Tagaytay Main Branch',
    isActive: true,
    lastLogin: '10/27/2026 03:00 PM',
    permissions: ['POS_CONSOLE', 'SHIFT_XREAD']
  },
  {
    id: 'usr-4',
    username: 'CASHIER2',
    fullName: 'Jomar Bautista (Closing Shift Cashier)',
    role: 'CASHIER',
    branchName: 'Tagaytay Main Branch',
    isActive: true,
    lastLogin: '10/27/2026 10:15 PM',
    permissions: ['POS_CONSOLE', 'SHIFT_XREAD']
  },
  {
    id: 'usr-6',
    username: 'VENDOR_ELRIMMS',
    fullName: 'Rimm Dela Cruz (El Rimms Consignment)',
    role: 'SUPPLIER',
    branchName: 'External Consignment Portal',
    supplierLinked: 'EL RIMMS (2026007)',
    isActive: true,
    lastLogin: '10/27/2026 08:15 PM',
    permissions: ['SUPPLIER_PORTAL_READ', 'VOUCHER_DOWNLOAD', 'DR_PRE_ADVICE']
  }
];

export function hasPackConversion(p: {
  uom: string;
  restockUom?: string | null;
  qtyPerBox?: number | null;
}): boolean {
  const qtyPerBox = Math.max(1, Math.round(Number(p.qtyPerBox ?? 1)));
  if (qtyPerBox <= 1) return false;
  const restock = (p.restockUom || p.uom || '').trim().toLowerCase();
  const selling = (p.uom || 'pcs').trim().toLowerCase();
  return Boolean(restock) && restock !== selling;
}

export function getPackSellingPrice(p: {
  retailPrice: number;
  wholesalePrice: number;
  packPrice?: number | null;
  qtyPerBox?: number | null;
}): number {
  if (p.packPrice != null && Number.isFinite(p.packPrice) && p.packPrice > 0) {
    return p.packPrice;
  }
  const mult = Math.max(1, Math.round(Number(p.qtyPerBox ?? 1)));
  const base = p.wholesalePrice > 0 ? p.wholesalePrice : p.retailPrice;
  return Math.round(base * mult * 100) / 100;
}

export function formatStockWithPacks(
  stock: number,
  uom: string,
  restockUom?: string | null,
  qtyPerBox?: number | null
): string {
  const mult = Math.max(1, Math.round(Number(qtyPerBox ?? 1)));
  const cleanStock = Number.isInteger(stock)
    ? stock.toLocaleString('en-PH')
    : stock.toLocaleString('en-PH', { maximumFractionDigits: 2 });
  if (!hasPackConversion({ uom, restockUom, qtyPerBox: mult })) {
    return `${cleanStock} ${uom}`;
  }
  const packs = Math.floor(stock / mult);
  const remainder = Math.round((stock - packs * mult) * 100) / 100;
  const packLabel = restockUom || 'pack';
  if (packs <= 0) return `${cleanStock} ${uom}`;
  if (remainder <= 0) return `${cleanStock} ${uom} (${packs.toLocaleString('en-PH')} ${packLabel})`;
  return `${cleanStock} ${uom} (${packs.toLocaleString('en-PH')} ${packLabel} + ${remainder} ${uom})`;
}
