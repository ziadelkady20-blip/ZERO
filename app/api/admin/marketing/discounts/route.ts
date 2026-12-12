import { NextResponse } from "next/server";
import { hasSameOrigin } from "@/lib/security";
import { isAdminSessionValid } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const validDate = (value: unknown) => {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

export async function GET() {
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const [products, categories] = await Promise.all([
      prisma.product.findMany({ where: { active: true, deletedAt: null }, select: { id: true, nameEn: true, nameAr: true, price: true, promotionType: true, promotionValue: true, promotionStartsAt: true, promotionEndsAt: true, categoryId: true }, orderBy: { nameEn: "asc" } }),
      prisma.category.findMany({ select: { id: true, nameEn: true, nameAr: true }, orderBy: { nameEn: "asc" } }),
    ]);
    return NextResponse.json({ products, categories }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not load marketing data." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: { scope?: unknown; productIds?: unknown; categoryIds?: unknown; promotionType?: unknown; promotionValue?: unknown; startsAt?: unknown; endsAt?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }

  const scope = body.scope;
  const productIds = Array.isArray(body.productIds) ? [...new Set(body.productIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map(id => id.trim()))] : [];
  const categoryIds = Array.isArray(body.categoryIds) ? [...new Set(body.categoryIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map(id => id.trim()))] : [];
  const promotionType = body.promotionType;
  const promotionValue = Number(body.promotionValue ?? 0);
  const startsAt = validDate(body.startsAt);
  const endsAt = validDate(body.endsAt);

  if (!["ALL", "PRODUCTS", "CATEGORIES"].includes(String(scope))) return NextResponse.json({ error: "Choose products, categories, or the whole store." }, { status: 400 });
  if (!["NONE", "PERCENT", "FIXED", "BUY2GET1"].includes(String(promotionType))) return NextResponse.json({ error: "Choose a valid discount type." }, { status: 400 });
  if (promotionType === "PERCENT" && (!Number.isInteger(promotionValue) || promotionValue < 1 || promotionValue > 90)) return NextResponse.json({ error: "Percentage discounts must be between 1% and 90%." }, { status: 400 });
  if (promotionType === "FIXED" && (!Number.isInteger(promotionValue) || promotionValue < 1)) return NextResponse.json({ error: "Enter a fixed discount in whole EGP." }, { status: 400 });
  if (startsAt === undefined || endsAt === undefined || (startsAt && endsAt && endsAt <= startsAt)) return NextResponse.json({ error: "Check the promotion start and end dates." }, { status: 400 });
  if (scope === "PRODUCTS" && productIds.length === 0) return NextResponse.json({ error: "Select at least one product." }, { status: 400 });
  if (scope === "CATEGORIES" && categoryIds.length === 0) return NextResponse.json({ error: "Select at least one category." }, { status: 400 });

  const where = scope === "ALL"
    ? { active: true, deletedAt: null }
    : scope === "PRODUCTS"
      ? { active: true, deletedAt: null, id: { in: productIds } }
      : { active: true, deletedAt: null, categoryId: { in: categoryIds } };

  try {
    if (scope === "PRODUCTS") {
      const found = await prisma.product.count({ where: { id: { in: productIds }, active: true, deletedAt: null } });
      if (found !== productIds.length) return NextResponse.json({ error: "One or more selected products are unavailable." }, { status: 400 });
    }
    if (scope === "CATEGORIES") {
      const found = await prisma.category.count({ where: { id: { in: categoryIds } } });
      if (found !== categoryIds.length) return NextResponse.json({ error: "One or more selected categories are unavailable." }, { status: 400 });
    }
    const result = await prisma.product.updateMany({
      where,
      data: {
        promotionType: String(promotionType),
        promotionValue: promotionType === "PERCENT" || promotionType === "FIXED" ? promotionValue : 0,
        promotionStartsAt: promotionType === "NONE" ? null : startsAt,
        promotionEndsAt: promotionType === "NONE" ? null : endsAt,
      },
    });
    return NextResponse.json({ updated: result.count, promotionType, promotionValue, startsAt, endsAt });
  } catch {
    return NextResponse.json({ error: "Could not save this promotion." }, { status: 503 });
  }
}
