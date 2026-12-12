-- Add Proof of Payment attachment columns on SupplierPayment
ALTER TABLE "SupplierPayment"
  ADD COLUMN IF NOT EXISTS "proofImageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "proofFileName" TEXT;
