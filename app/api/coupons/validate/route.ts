import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fingerprint, hasSameOrigin, rateLimit, rateLimitedResponse, requestIp } from "@/lib/security";

export const dynamic = "force-dynamic";
type RequestedItem = { variantId?: unknown; quantity?: unknown };
export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const limit = await rateLimit(`coupon-check:ip:${fingerprint(requestIp(request))}`, 30, 60 * 60 * 1000);
  if (!limit.allowed) return rateLimitedResponse(limit.retryAfterSeconds);
  let body: { code?: unknown; items?: unknown; phone?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 32) : "";
  if (!/^[A-Z0-9_-]{2,32}$/.test(code) || !Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
    return NextResponse.json({ error: "Enter a valid promo code and add products to your bag first." }, { status: 400 });
  }
  const items = body.items as RequestedItem[];
  const quantities = new Map<string, number>();
  for (const item of items) {
    const variantId = typeof item?.variantId === "string" ? item.variantId.trim() : "";
    const quantity = Number(item?.quantity);
    if (!variantId || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) return NextResponse.json({ error: "Your bag contains an invalid item." }, { status: 400 });
    quantities.set(variantId, (quantities.get(variantId) || 0) + quantity);
  }
  if ([...quantities.values()].some(quantity => quantity > 20)) return NextResponse.json({ error: "Maximum quantity per size/color is 20." }, { status: 400 });

  try {
    const coupon = await prisma.coupon.findUnique({ where: { code } });
    const now = new Date();
    if (!coupon || !coupon.active || (coupon.startsAt && coupon.startsAt > now) || (coupon.expiresAt && coupon.expiresAt < now) || (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit)) {
      return NextResponse.json({ error: "This promo code is invalid, inactive, expired, or has reached its usage limit." }, { status: 404 });
    }
    if (phone && coupon.perCustomerLimit !== null) {
      const previousUses = await prisma.order.count({ where: { couponCode: coupon.code, phone, status: { not: "CANCELLED" } } });
      if (previousUses >= coupon.perCustomerLimit) return NextResponse.json({ error: "This promo code has already reached its limit for this phone number." }, { status: 422 });
    }
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: [...quantities.keys()] }, product: { active: true, deletedAt: null } },
      select: { id: true, productId: true, product: { select: { price: true, categoryId: true } } },
    });
    if (variants.length !== quantities.size) return NextResponse.json({ error: "One or more products in your bag are no longer available." }, { status: 409 });
    const restricted = coupon.productIds.length > 0 || coupon.categoryIds.length > 0;
    const eligibleSubtotal = variants.reduce((sum, variant) => {
      const eligible = !restricted || coupon.productIds.includes(variant.productId) || coupon.categoryIds.includes(variant.product.categoryId);
      return sum + (eligible ? variant.product.price * (quantities.get(variant.id) || 0) : 0);
    }, 0);
    if (eligibleSubtotal <= 0) return NextResponse.json({ error: "This promo code does not apply to the products in your bag." }, { status: 422 });
    if (coupon.minimumSubtotal !== null && eligibleSubtotal < coupon.minimumSubtotal) return NextResponse.json({ error: `Add ${(coupon.minimumSubtotal - eligibleSubtotal).toLocaleString("en-EG")} EGP more in eligible products to use this code.` }, { status: 422 });
    let discountAmount = coupon.discountType === "PERCENT"
      ? Math.round(eligibleSubtotal * coupon.discountValue / 100)
      : coupon.discountValue;
    discountAmount = Math.min(eligibleSubtotal, discountAmount);
    if (coupon.maximumDiscount !== null) discountAmount = Math.min(discountAmount, coupon.maximumDiscount);
    return NextResponse.json({
      coupon: { code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue },
      discountAmount,
      eligibleSubtotal,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not validate the promo code right now." }, { status: 503 });
  }
}
