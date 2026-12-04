CREATE TYPE "SupplierBranchScope" AS ENUM ('ALL_BRANCHES', 'SELECTED_BRANCHES');
CREATE TYPE "SupplierPaymentTiming" AS ENUM ('ON_DELIVERY', 'NET_DAYS', 'WEEKLY', 'BI_MONTHLY', 'PDC', 'CUSTOM');
ALTER TABLE "Supplier"
  ADD COLUMN "branchScope" "SupplierBranchScope" NOT NULL DEFAULT 'ALL_BRANCHES',
  ADD COLUMN "paymentTiming" "SupplierPaymentTiming" NOT NULL DEFAULT 'ON_DELIVERY',
  ADD COLUMN "paymentNetDays" INTEGER,
  ADD COLUMN "paymentTermsNote" TEXT;
UPDATE "Supplier" SET "paymentTiming" = 'BI_MONTHLY' WHERE terms = 'CONS';
CREATE TABLE "SupplierBranch" (
  "supplierId" TEXT NOT NULL REFERENCES "Supplier"(id) ON DELETE CASCADE,
  "branchId" TEXT NOT NULL REFERENCES "Branch"(id) ON DELETE RESTRICT,
  PRIMARY KEY ("supplierId", "branchId")
);
CREATE INDEX "SupplierBranch_branchId_idx" ON "SupplierBranch"("branchId");
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_payment_valid" CHECK (
  ("paymentNetDays" IS NULL OR "paymentNetDays" BETWEEN 1 AND 3650)
  AND ("paymentTiming" <> 'NET_DAYS' OR "paymentNetDays" IS NOT NULL)
  AND ("paymentTiming" <> 'CUSTOM' OR COALESCE(length(trim("paymentTermsNote")), 0) > 0)
  AND ("paymentTermsNote" IS NULL OR length("paymentTermsNote") <= 2000)
);

-- Deferred so the supplier and its assignments can be saved in one transaction.
CREATE FUNCTION check_supplier_coverage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE sid TEXT; scope "SupplierBranchScope"; n INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'Supplier' THEN sid := NEW.id;
  ELSIF TG_OP = 'DELETE' THEN sid := OLD."supplierId";
  ELSE sid := NEW."supplierId";
  END IF;
  SELECT "branchScope" INTO scope FROM "Supplier" WHERE id = sid FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT count(*) INTO n FROM "SupplierBranch" WHERE "supplierId" = sid;
  IF (scope = 'SELECTED_BRANCHES' AND n = 0) OR (scope = 'ALL_BRANCHES' AND n <> 0) THEN
    RAISE EXCEPTION 'Supplier coverage requires selected branches or ALL_BRANCHES with no assignments' USING ERRCODE = '23514';
  END IF;
  IF TG_TABLE_NAME = 'SupplierBranch' AND TG_OP = 'UPDATE' AND OLD."supplierId" <> NEW."supplierId" THEN
    SELECT "branchScope" INTO scope FROM "Supplier" WHERE id = OLD."supplierId" FOR UPDATE;
    IF scope = 'SELECTED_BRANCHES' AND NOT EXISTS (SELECT 1 FROM "SupplierBranch" WHERE "supplierId" = OLD."supplierId") THEN
      RAISE EXCEPTION 'Selected supplier requires a branch' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER supplier_coverage_check AFTER INSERT OR UPDATE ON "Supplier"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_supplier_coverage();
CREATE CONSTRAINT TRIGGER supplier_branch_coverage_check AFTER INSERT OR UPDATE OR DELETE ON "SupplierBranch"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_supplier_coverage();
