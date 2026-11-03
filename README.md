# Biyaheng Pasalubong — Multi-Location POS & Consignment Tracking System

<!-- BEGIN:nextjs-agent-rules -->
> Built for Philippine Highway Stopover Hubs (`SLEX Mamplasan`, `Tagaytay Rotonda`, `NLEX Lakeshore`, `Kennon-Marcos Baguio Entry`).
<!-- END:nextjs-agent-rules -->

A production-ready full-stack project structure featuring a **100% interactive, zero-backend-required ("No backend muna") React frontend** powered by an in-memory First-Expired, First-Out (`FEFO`) state engine, alongside a complete, cleanly organized **placeholder backend architecture** ready for Supabase/PostgreSQL production deployment.

---

## Project Architecture

```text
pasalubong-pos-system/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx                   # Top role switcher (Cashier / Consignment / Owner) + Branch selector
│   │   │   ├── cashier/
│   │   │   │   ├── ProductCatalog.tsx       # Grid of Philippine delicacies with FEFO & stock badges
│   │   │   │   ├── CartSummary.tsx          # Order ticket, Senior/PWD 20% discount, Cash/GCash/Maya tenders
│   │   │   │   ├── ReceiveStockModal.tsx    # Modal to accept incoming supplier batches
│   │   │   │   ├── BadOrderModal.tsx        # Modal to log crushed/moldy/expired goods
│   │   │   │   └── RemittanceModal.tsx      # Modal for end-of-day GCash settlement proof
│   │   │   ├── consignment/
│   │   │   │   ├── QuickAuditTable.tsx      # 60-sec physical shelf count table (Delivered vs Remaining)
│   │   │   │   └── CommissionCard.tsx       # Auto-calculated gross, 15% store cut, 85% net collectible
│   │   │   └── owner/
│   │   │       ├── ExpiryWatchdog.tsx       # Alerts for batches expiring in <= 3 days + Flash Promo trigger
│   │   │       ├── WorthTheDriveGrid.tsx    # Green/Yellow/Red highway logistics restock decision cards
│   │   │       └── ApprovalQueue.tsx        # Verification queue for GCash remittances & Bad Order write-offs
│   │   ├── mock/
│   │   │   └── sampleData.ts                # Authentic Philippine pasalubong SKUs, batches, and branches
│   │   ├── context/
│   │   │   └── AppStateContext.tsx          # Global in-memory state powering real-time cross-role updates
│   │   ├── App.tsx                          # Main multi-role workspace shell
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   ├── tailwind.config.js
│   └── tsconfig.json
│
├── backend/                                 # [PLACEHOLDER FILES FOR FUTURE PRODUCTION USE]
│   ├── supabase/
│   │   ├── migrations/
│   │   │   └── 001_initial_schema.sql
│   │   └── functions/
│   │       └── deduct_fefo_stock.sql
│   ├── src/
│   │   ├── config/
│   │   │   └── db.ts
│   │   ├── controllers/
│   │   │   ├── posController.ts
│   │   │   ├── inventoryController.ts
│   │   │   ├── remittanceController.ts
│   │   │   └── auditController.ts
│   │   ├── routes/
│   │   │   ├── posRoutes.ts
│   │   │   ├── inventoryRoutes.ts
│   │   │   └── reportRoutes.ts
│   │   ├── middleware/
│   │   │   └── authMiddleware.ts
│   │   └── server.ts
│   ├── .env.example
│   └── package.json
│
└── README.md
```

---

## Quick Start & Live Prototype Demo Guide

### 1. Run the Interactive Frontend

From the workspace root (`C:\pos-web`):

```bash
pnpm dev
```

Open `http://localhost:3000` in your browser.

### 2. Interactive Walkthrough (Cross-Role Real-Time State)

1. **01 · Kahera POS View (`Cashier`)**
   - Switch between highway branches (`SLEX-KM47`, `TGY-ROTONDA`, `NLEX-LAKES`, `BGO-MARCOS`) in the top bar.
   - Click any delicacy card (*Los Baños Buko Pie*, *Pagsanjan Espasol*, *Mountain Maid Ube Halaya*, *Sta. Maria Chicharon*) to add to the order ticket.
   - Toggle **Senior Citizen / PWD (20% Statutory)** or choose **CASH / GCASH / MAYA** and click **Ring Up & Deduct FEFO Stock**.
   - Notice how the batch with the shortest remaining shelf life (`FEFO`) is automatically deducted first!
   - Click **Receive Batch**, **Log Bad Order (BO)**, or **Remit GCash / EOD** in the top navigation bar to test live modal submissions.

2. **02 · Consignment Audit View (`Consignment`)**
   - Filter by consignor (*Orient & Colette Kitchens*, *Cordillera Highland Sisters*, etc.) or view all.
   - Use the `-` / `+` steppers in the **Physical Shelf Count** column to perform a 60-second rack audit.
   - Watch the **Consignment Settlement Voucher** (`CommissionCard`) automatically compute `Gross Sales (100%)`, `Store Commission Cut (15%)`, `BO Chargebacks`, and `Net Collectible by Supplier (85%)`.
   - Click **Lock 60-Sec Audit & Issue Settlement** to commit the audit voucher.

3. **03 · Owner Command View (`Owner`)**
   - **"Worth the Drive?" Logistics Grid**: Inspect Green/Yellow/Red branch cards and click **Dispatch L300 Van (+35/SKU)** on a Red branch (e.g. Tagaytay Rotonda) to replenish depleted shelves in real time.
   - **FEFO Expiry Watchdog (`<= 3 Days`)**: Trigger a **Buy-3-Take-1 Alert** on expiring Buko Pie or Cassava Cake batches to clear at-risk stock.
   - **Approval Queue**: Verify or flag Kahera GCash remittances and approve or reject Bad Order write-offs (rejecting a BO automatically restores those units back to sellable branch inventory).
