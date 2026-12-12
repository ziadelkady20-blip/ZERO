import { NextResponse } from "next/server";
import { hasSameOrigin } from "@/lib/security";
import { isAdminSessionValid } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const normalizeCode = (value: unknown) => typeof value === "string" ? value.trim().toUpperCase() : "";
const validCode = (value: string) => /^[A-Z0-9_-]{2,32}$/.test(value);
const parseDate = (value: unknown) => {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};
const optionalPositiveInt = (value: unknown) => {
  if (value === null || value === "" || value === undefined) return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
};
const stringIds = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map(id => id.trim()))] : [];

export async function GET() {
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ coupons }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not load promo codes. Check database setup." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const code = normalizeCode(body.code);
  const discountType = body.discountType === "FIXED" ? "FIXED" : body.discountType === "PERCENT" ? "PERCENT" : "";
  const discountValue = Number(body.discountValue);
  const startsAt = parseDate(body.startsAt);
  const expiresAt = parseDate(body.expiresAt);
  const minimumSubtotal = optionalPositiveInt(body.minimumSubtotal);
  const maximumDiscount = optionalPositiveInt(body.maximumDiscount);
  const usageLimit = optionalPositiveInt(body.usageLimit);
  const perCustomerLimit = optionalPositiveInt(body.perCustomerLimit);
  const productIds = stringIds(body.productIds);
  const categoryIds = stringIds(body.categoryIds);
  if (!validCode(code) || !discountType || !Number.isInteger(discountValue) || discountValue < 1 || (discountType === "PERCENT" && discountValue > 100)) {
    return NextResponse.json({ error: "Enter a code and valid discount. Percentage must be 1–100; fixed discount must be a positive whole EGP amount." }, { status: 400 });
  }
  if (startsAt === undefined || expiresAt === undefined || (startsAt && expiresAt && expiresAt <= startsAt)) return NextResponse.json({ error: "Check the promo code start and expiry dates." }, { status: 400 });
  if ([minimumSubtotal, maximumDiscount, usageLimit, perCustomerLimit].includes(undefined)) return NextResponse.json({ error: "Minimum order, maximum discount and usage limits must be positive whole numbers." }, { status: 400 });
  if (productIds.length > 100 || categoryIds.length > 100) return NextResponse.json({ error: "A promo code can target up to 100 products or categories." }, { status: 400 });
  try {
    const [productsFound, categoriesFound] = await Promise.all([
      productIds.length ? prisma.product.count({ where: { id: { in: productIds }, active: true, deletedAt: null } }) : Promise.resolve(0),
      categoryIds.length ? prisma.category.count({ where: { id: { in: categoryIds } } }) : Promise.resolve(0),
    ]);
    if (productsFound !== productIds.length || categoriesFound !== categoryIds.length) return NextResponse.json({ error: "One or more selected products or categories are unavailable." }, { status: 400 });
    const coupon = await prisma.coupon.create({
      data: {
        code, discountType, discountValue, active: body.active !== false,
        startsAt, expiresAt, minimumSubtotal, maximumDiscount, usageLimit, perCustomerLimit,
        productIds, categoryIds,
      },
    });
    return NextResponse.json({ coupon }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "That promo code already exists, or could not be saved." }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "Promo code id is required." }, { status: 400 });
  const data: Record<string, unknown> = {};
  if (body.code !== undefined) {
    const code = normalizeCode(body.code);
    if (!validCode(code)) return NextResponse.json({ error: "Code must contain 2–32 letters, numbers, hyphens or underscores." }, { status: 400 });
    data.code = code;
  }
  if (body.discountType !== undefined) {
    if (body.discountType !== "PERCENT" && body.discountType !== "FIXED") return NextResponse.json({ error: "Invalid discount type." }, { status: 400 });
    data.discountType = body.discountType;
  }
  if (body.discountValue !== undefined) {
    const value = Number(body.discountValue);
    const type = body.discountType === "FIXED" || body.discountType === "PERCENT" ? body.discountType : undefined;
    if (!Number.isInteger(value) || value < 1 || (type === "PERCENT" && value > 100)) return NextResponse.json({ error: "Invalid discount value." }, { status: 400 });
    data.discountValue = value;
  }
  for (const [field, source] of [["startsAt", body.startsAt], ["expiresAt", body.expiresAt]] as const) {
    if (source !== undefined) {
      const date = parseDate(source);
      if (date === undefined) return NextResponse.json({ error: "Invalid promo date." }, { status: 400 });
      data[field] = date;
    }
  }
  for (const [field, source] of [["minimumSubtotal", body.minimumSubtotal], ["maximumDiscount", body.maximumDiscount], ["usageLimit", body.usageLimit], ["perCustomerLimit", body.perCustomerLimit]] as const) {
    if (source !== undefined) {
      const number = optionalPositiveInt(source);
      if (number === undefined) return NextResponse.json({ error: "Limits must be positive whole numbers or empty." }, { status: 400 });
      data[field] = number;
    }
  }
  for (const field of ["productIds", "categoryIds"] as const) {
    if (body[field] !== undefined) {
      const ids = stringIds(body[field]);
      if (ids.length > 100) return NextResponse.json({ error: "A promo code can target up to 100 products or categories." }, { status: 400 });
      data[field] = ids;
    }
  }
  if (typeof body.active === "boolean") data.active = body.active;
  if (!Object.keys(data).length) return NextResponse.json({ error: "No changes supplied." }, { status: 400 });
  try {
    const current = await prisma.coupon.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: "Promo code not found." }, { status: 404 });
    const nextStartsAt = data.startsAt !== undefined ? data.startsAt as Date | null : current.startsAt;
    const nextExpiresAt = data.expiresAt !== undefined ? data.expiresAt as Date | null : current.expiresAt;
    if (nextStartsAt && nextExpiresAt && nextExpiresAt <= nextStartsAt) return NextResponse.json({ error: "Expiry must be later than the start date." }, { status: 400 });
    const nextType = data.discountType ?? current.discountType;
    const nextValue = data.discountValue ?? current.discountValue;
    if (nextType === "PERCENT" && Number(nextValue) > 100) return NextResponse.json({ error: "Percentage discounts cannot exceed 100%." }, { status: 400 });
    for (const field of ["productIds", "categoryIds"] as const) {
      if (Array.isArray(data[field])) {
        const ids = data[field] as string[];
        const found = field === "productIds"
          ? await prisma.product.count({ where: { id: { in: ids }, active: true, deletedAt: null } })
          : await prisma.category.count({ where: { id: { in: ids } } });
        if (found !== ids.length) return NextResponse.json({ error: "One or more selected products or categories are unavailable." }, { status: 400 });
      }
    }
    const coupon = await prisma.coupon.update({ where: { id }, data });
    return NextResponse.json({ coupon });
  } catch {
    return NextResponse.json({ error: "Could not update promo code. The code may already exist." }, { status: 409 });
  }
}

export async function DELETE(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: { id?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "Promo code id is required." }, { status: 400 });
  try {
    await prisma.coupon.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Could not delete this promo code." }, { status: 404 });
  }
}
