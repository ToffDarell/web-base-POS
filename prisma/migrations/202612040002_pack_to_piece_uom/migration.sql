-- Add Restock Unit & Pack Selling Price on Product, and Base Inventory Qty on OrderItem
ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "restockUom" TEXT,
  ADD COLUMN IF NOT EXISTS "packPrice" DECIMAL(10, 2);

ALTER TABLE "OrderItem"
  ADD COLUMN IF NOT EXISTS "baseQty" DECIMAL(10, 2);
