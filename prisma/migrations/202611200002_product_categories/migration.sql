-- CreateTable
CREATE TABLE IF NOT EXISTS "ProductCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ProductCategory_name_key" ON "ProductCategory"("name");

-- Seed existing distinct Product.department values into ProductCategory
INSERT INTO "ProductCategory" ("id", "name", "isActive", "createdAt")
SELECT 'cat_' || md5(TRIM("department")), TRIM("department"), true, CURRENT_TIMESTAMP
FROM "Product"
WHERE "department" IS NOT NULL AND TRIM("department") <> ''
GROUP BY TRIM("department")
ON CONFLICT ("name") DO NOTHING;
