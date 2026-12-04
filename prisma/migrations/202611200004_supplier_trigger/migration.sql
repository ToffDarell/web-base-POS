CREATE OR REPLACE FUNCTION check_supplier_coverage() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF TG_TABLE_NAME = 'SupplierBranch' THEN
   IF TG_OP = 'UPDATE' THEN
    IF OLD."supplierId" <> NEW."supplierId" THEN
    SELECT "branchScope" INTO scope FROM "Supplier" WHERE id = OLD."supplierId" FOR UPDATE;
    IF scope = 'SELECTED_BRANCHES' AND NOT EXISTS (SELECT 1 FROM "SupplierBranch" WHERE "supplierId" = OLD."supplierId") THEN
      RAISE EXCEPTION 'Selected supplier requires a branch' USING ERRCODE = '23514';
    END IF;
  END IF;
   END IF;
  END IF;
  RETURN NULL;
END;
$$;
