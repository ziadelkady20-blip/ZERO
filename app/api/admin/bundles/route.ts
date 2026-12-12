/* eslint-disable @typescript-eslint/no-explicit-any -- Request bodies are validated before database writes. */
import { NextResponse } from "next/server";
import { hasSameOrigin } from "@/lib/security";
import { isAdminSessionValid } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const validImage = (value: unknown) => typeof value === "string" && /^https:\/\/\S+$/i.test(value.trim());
const uniqueIds = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map(id => id.trim()))] : [];
const bundleInclude = { items: { include: { product: { select: { id: true, nameEn: true, nameAr: true, price: true, active: true, variants: { select: { id: true, size: true, color: true, stock: true } } } } } } };

export async function GET() {
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const bundles = await prisma.bundle.findMany({ include: bundleInclude, orderBy: [{ position: "asc" }, { createdAt: "desc" }] });
    return NextResponse.json({ bundles }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not load bundle offers." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (!validImage(body.imageUrl)) return NextResponse.json({ error: "Enter a direct HTTPS image URL." }, { status: 400 });
  const titleEn = typeof body.titleEn === "string" ? body.titleEn.trim().slice(0, 120) : "";
  const selectionMode = body.selectionMode === "CUSTOM" ? "CUSTOM" : "FIXED";
  const totalPrice = selectionMode === "CUSTOM" ? 0 : Number(body.totalPrice);
  const fixedItems: { productId: string; variantId: string }[] = Array.isArray(body.fixedItems)
    ? body.fixedItems.filter((item: any) => item && typeof item.productId === "string" && typeof item.variantId === "string").map((item: any) => ({ productId: item.productId.trim(), variantId: item.variantId.trim() }))
    : [];
  const eligibleProductIds = uniqueIds(body.eligibleProductIds);
  const productIds = selectionMode === "CUSTOM" ? eligibleProductIds : [...new Set(fixedItems.map(item => item.productId))];
  const minItems = Number(body.minItems ?? 2);
  const maxItems = Number(body.maxItems ?? productIds.length);
  const discountType = body.discountType === "FIXED" ? "FIXED" : body.discountType === "PERCENT" ? "PERCENT" : "";
  const discountValue = Number(body.discountValue ?? 0);

  if (!titleEn || productIds.length === 0 || productIds.length > 20 || (selectionMode === "FIXED" && (!Number.isInteger(totalPrice) || totalPrice < 0 || fixedItems.length !== productIds.length))) {
    return NextResponse.json({ error: "Enter a title, image and select between 1 and 20 products." }, { status: 400 });
  }
  if (selectionMode === "CUSTOM" && (!Number.isInteger(minItems) || !Number.isInteger(maxItems) || minItems < 1 || maxItems < minItems || maxItems > 20 || maxItems > productIds.length || !discountType || !Number.isInteger(discountValue) || discountValue < 1 || (discountType === "PERCENT" && discountValue > 90))) {
    return NextResponse.json({ error: "Set valid minimum and maximum item counts and a percentage or fixed bundle saving." }, { status: 400 });
  }

  try {
    const products = await prisma.product.findMany({ where: { id: { in: productIds }, active: true, deletedAt: null }, select: { id: true, price: true, variants: { select: { id: true } } } });
    if (products.length !== productIds.length) return NextResponse.json({ error: "One or more selected products are unavailable." }, { status: 400 });
    if (selectionMode === "FIXED" && fixedItems.some(item => !products.find(product => product.id === item.productId)?.variants.some(variant => variant.id === item.variantId))) {
      return NextResponse.json({ error: "One or more selected product variants are unavailable." }, { status: 400 });
    }
    if (selectionMode === "FIXED" && totalPrice > products.reduce((sum, product) => sum + product.price, 0)) {
      return NextResponse.json({ error: "Bundle price must not exceed the combined price of its fixed products." }, { status: 400 });
    }
    const bundle = await prisma.bundle.create({
      data: {
        titleEn,
        titleAr: typeof body.titleAr === "string" ? body.titleAr.trim().slice(0, 120) : "",
        descriptionEn: typeof body.descriptionEn === "string" ? body.descriptionEn.trim().slice(0, 500) : "",
        descriptionAr: typeof body.descriptionAr === "string" ? body.descriptionAr.trim().slice(0, 500) : "",
        imageUrl: body.imageUrl.trim(),
        totalPrice,
        selectionMode,
        minItems: selectionMode === "CUSTOM" ? minItems : 1,
        maxItems: selectionMode === "CUSTOM" ? maxItems : 20,
        discountType: selectionMode === "CUSTOM" ? discountType : "FIXED",
        discountValue: selectionMode === "CUSTOM" ? discountValue : 0,
        position: Number.isInteger(Number(body.position)) ? Number(body.position) : 0,
        items: { create: selectionMode === "CUSTOM" ? eligibleProductIds.map(productId => ({ productId, variantId: null, quantity: 1 })) : fixedItems.map(item => ({ productId: item.productId, variantId: item.variantId, quantity: 1 })) },
      },
      include: bundleInclude,
    });
    return NextResponse.json({ bundle }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not create this bundle." }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.id !== "string" || !body.id.trim()) return NextResponse.json({ error: "Bundle ID is required." }, { status: 400 });

  const current = await prisma.bundle.findUnique({ where: { id: body.id }, include: { items: { include: { product: { select: { price: true } } } } } });
  if (!current) return NextResponse.json({ error: "Bundle not found." }, { status: 404 });
  const data: any = {};
  for (const field of ["titleEn", "titleAr", "descriptionEn", "descriptionAr"] as const) if (typeof body[field] === "string") data[field] = body[field].trim().slice(0, field.startsWith("description") ? 500 : 120);
  if (body.imageUrl !== undefined) {
    if (!validImage(body.imageUrl)) return NextResponse.json({ error: "Enter a direct HTTPS image URL." }, { status: 400 });
    data.imageUrl = body.imageUrl.trim();
  }
  if (body.totalPrice !== undefined) {
    const price = Number(body.totalPrice);
    if (!Number.isInteger(price) || price < 0) return NextResponse.json({ error: "Enter a valid total price." }, { status: 400 });
    data.totalPrice = price;
  }
  if (typeof body.active === "boolean") data.active = body.active;
  if (Number.isInteger(Number(body.position))) data.position = Number(body.position);
  if (body.selectionMode !== undefined) {
    if (body.selectionMode !== "FIXED" && body.selectionMode !== "CUSTOM") return NextResponse.json({ error: "Invalid bundle mode." }, { status: 400 });
    data.selectionMode = body.selectionMode;
  }
  for (const field of ["minItems", "maxItems", "discountValue"] as const) {
    if (body[field] !== undefined) {
      const value = Number(body[field]);
      if (!Number.isInteger(value) || value < 0) return NextResponse.json({ error: "Bundle limits and discounts must be whole numbers." }, { status: 400 });
      data[field] = value;
    }
  }
  if (body.discountType !== undefined) {
    if (body.discountType !== "PERCENT" && body.discountType !== "FIXED") return NextResponse.json({ error: "Invalid bundle discount type." }, { status: 400 });
    data.discountType = body.discountType;
  }

  const selectionMode = data.selectionMode ?? current.selectionMode;
  const eligibleProductIds = body.eligibleProductIds === undefined ? undefined : uniqueIds(body.eligibleProductIds);
  const fixedItems: { productId: string; variantId: string }[] | undefined = body.fixedItems === undefined ? undefined : Array.isArray(body.fixedItems)
    ? body.fixedItems.filter((item: any) => item && typeof item.productId === "string" && typeof item.variantId === "string").map((item: any) => ({ productId: item.productId.trim(), variantId: item.variantId.trim() }))
    : [];
  const nextProductIds = eligibleProductIds ?? fixedItems?.map(item => item.productId);
  if (nextProductIds && (nextProductIds.length === 0 || nextProductIds.length > 20 || new Set(nextProductIds).size !== nextProductIds.length)) return NextResponse.json({ error: "Select between 1 and 20 unique products." }, { status: 400 });
  if (selectionMode === "CUSTOM") {
    const minItems = data.minItems ?? current.minItems;
    const maxItems = data.maxItems ?? current.maxItems;
    const discountType = data.discountType ?? current.discountType;
    const discountValue = data.discountValue ?? current.discountValue;
    const productCount = nextProductIds?.length ?? current.items.length;
    if (minItems < 1 || maxItems < minItems || maxItems > 20 || maxItems > productCount || !["PERCENT", "FIXED"].includes(discountType) || discountValue < 1 || (discountType === "PERCENT" && discountValue > 90)) return NextResponse.json({ error: "Set valid custom bundle limits and savings." }, { status: 400 });
  }
  const selectedIds = nextProductIds ?? current.items.map(item => item.productId);
  const selectedProducts = await prisma.product.findMany({ where: { id: { in: selectedIds }, active: true, deletedAt: null }, select: { id: true, price: true, variants: { select: { id: true } } } });
  if (selectedProducts.length !== selectedIds.length) return NextResponse.json({ error: "One or more selected products are unavailable." }, { status: 400 });
  if (selectionMode === "FIXED" && fixedItems?.some(item => !selectedProducts.find(product => product.id === item.productId)?.variants.some(variant => variant.id === item.variantId))) return NextResponse.json({ error: "One or more selected variants are unavailable." }, { status: 400 });
  if (selectionMode === "FIXED" && (data.totalPrice ?? current.totalPrice) > selectedProducts.reduce((sum, product) => sum + product.price, 0)) return NextResponse.json({ error: "Bundle price must not exceed the combined product price." }, { status: 400 });

  try {
    const bundle = await prisma.$transaction(async tx => {
      if (eligibleProductIds !== undefined || fixedItems !== undefined) {
        await tx.bundleProduct.deleteMany({ where: { bundleId: body.id } });
        const nextItems = selectionMode === "CUSTOM"
          ? (eligibleProductIds ?? selectedIds).map(productId => ({ bundleId: body.id, productId, variantId: null, quantity: 1 }))
          : (fixedItems ?? []).map(item => ({ bundleId: body.id, productId: item.productId, variantId: item.variantId, quantity: 1 }));
        if (nextItems.length) await tx.bundleProduct.createMany({ data: nextItems });
      }
      return tx.bundle.update({ where: { id: body.id }, data, include: bundleInclude });
    });
    return NextResponse.json({ bundle });
  } catch {
    return NextResponse.json({ error: "Could not update this bundle." }, { status: 409 });
  }
}

export async function DELETE(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  let body: { id?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.id !== "string" || !body.id.trim()) return NextResponse.json({ error: "Bundle ID is required." }, { status: 400 });
  try {
    await prisma.bundle.delete({ where: { id: body.id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Could not delete this bundle." }, { status: 409 });
  }
}
