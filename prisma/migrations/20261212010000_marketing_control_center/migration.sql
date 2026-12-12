ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "promotionStartsAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "promotionEndsAt" TIMESTAMP(3);

ALTER TABLE "Coupon"
  ADD COLUMN IF NOT EXISTS "startsAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "minimumSubtotal" INTEGER,
  ADD COLUMN IF NOT EXISTS "maximumDiscount" INTEGER,
  ADD COLUMN IF NOT EXISTS "usageLimit" INTEGER,
  ADD COLUMN IF NOT EXISTS "usageCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "perCustomerLimit" INTEGER,
  ADD COLUMN IF NOT EXISTS "productIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "categoryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Bundle"
  ADD COLUMN IF NOT EXISTS "selectionMode" TEXT NOT NULL DEFAULT 'FIXED',
  ADD COLUMN IF NOT EXISTS "minItems" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "maxItems" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS "discountType" TEXT NOT NULL DEFAULT 'FIXED',
  ADD COLUMN IF NOT EXISTS "discountValue" INTEGER NOT NULL DEFAULT 0;

UPDATE "Coupon" AS coupon
SET "usageCount" = (
  SELECT COUNT(*)
  FROM "Order" AS customer_order
  WHERE customer_order."couponCode" = coupon."code"
    AND customer_order."status" <> 'CANCELLED'
);

CREATE INDEX IF NOT EXISTS "Coupon_active_expiresAt_idx" ON "Coupon"("active", "expiresAt");
CREATE INDEX IF NOT EXISTS "Product_promotionStartsAt_promotionEndsAt_idx" ON "Product"("promotionStartsAt", "promotionEndsAt");