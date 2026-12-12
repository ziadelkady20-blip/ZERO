ALTER TABLE "Product"
  ADD COLUMN "promotionStartsAt" TIMESTAMP(3),
  ADD COLUMN "promotionEndsAt" TIMESTAMP(3);

ALTER TABLE "Coupon"
  ADD COLUMN "startsAt" TIMESTAMP(3),
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "minimumSubtotal" INTEGER,
  ADD COLUMN "maximumDiscount" INTEGER,
  ADD COLUMN "usageLimit" INTEGER,
  ADD COLUMN "usageCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "perCustomerLimit" INTEGER,
  ADD COLUMN "productIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "categoryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Bundle"
  ADD COLUMN "selectionMode" TEXT NOT NULL DEFAULT 'FIXED',
  ADD COLUMN "minItems" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "maxItems" INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN "discountType" TEXT NOT NULL DEFAULT 'FIXED',
  ADD COLUMN "discountValue" INTEGER NOT NULL DEFAULT 0;

UPDATE "Coupon" AS coupon
SET "usageCount" = (
  SELECT COUNT(*)
  FROM "Order" AS customer_order
  WHERE customer_order."couponCode" = coupon."code"
    AND customer_order."status" <> 'CANCELLED'
);

CREATE INDEX "Coupon_active_expiresAt_idx" ON "Coupon"("active", "expiresAt");
CREATE INDEX "Product_promotionStartsAt_promotionEndsAt_idx" ON "Product"("promotionStartsAt", "promotionEndsAt");
