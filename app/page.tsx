import HomeClient, { type HomeClientProps } from "./home-client";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [products, bundles, reviews, categories, directSales, bundleSales] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      select: {
        id: true, slug: true, nameEn: true, nameAr: true, price: true,
        compareAtPrice: true, featured: true, bestSeller: true, newArrival: true,
        promotionType: true, promotionValue: true, promotionStartsAt: true, promotionEndsAt: true,
        category: { select: { slug: true, nameEn: true, nameAr: true } },
        images: { orderBy: { position: "asc" }, select: { url: true, alt: true } },
      },
    }).catch(() => []),
    prisma.bundle.findMany({
      where: { active: true },
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
      select: {
        id: true, titleEn: true, titleAr: true, descriptionEn: true,
        descriptionAr: true, imageUrl: true, totalPrice: true,
        selectionMode: true, minItems: true, maxItems: true, discountType: true, discountValue: true,
        items: {
          where: { product: { active: true } },
          select: {
            productId: true, variantId: true, quantity: true,
            product: {
              select: {
                id: true, nameEn: true, nameAr: true, price: true,
                images: { orderBy: { position: "asc" }, select: { url: true } },
                variants: { select: { id: true, size: true, color: true, stock: true } },
              },
            },
          },
        },
      },
    }).catch(() => []),
    prisma.customerReview.findMany({
      where: { active: true },
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
      select: { id: true, imageUrl: true, customerName: true, caption: true },
    }).catch(() => []),
    prisma.category.findMany({
      orderBy: { nameEn: "asc" },
      select: { id: true, slug: true, nameEn: true, nameAr: true, imageUrl: true },
    }).catch(() => []),
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: { productId: { not: null }, order: { status: { in: ["CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED"] } } },
      _sum: { quantity: true },
    }).catch(() => []),
    prisma.bundleOrderItem.groupBy({
      by: ["productId"],
      where: { orderItem: { order: { status: { in: ["CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED"] } } } },
      _sum: { quantity: true },
    }).catch(() => []),
  ]);
  const salesByProduct = new Map<string, number>();
  for (const sale of directSales) if (sale.productId) salesByProduct.set(sale.productId, (salesByProduct.get(sale.productId) || 0) + (sale._sum.quantity || 0));
  for (const sale of bundleSales) salesByProduct.set(sale.productId, (salesByProduct.get(sale.productId) || 0) + (sale._sum.quantity || 0));
  const productsWithSales = products.map(product => ({ ...product, salesCount: salesByProduct.get(product.id) || 0 }));

  return (
    <HomeClient
      initialProducts={productsWithSales as unknown as HomeClientProps["initialProducts"]}
      initialBundles={bundles as unknown as HomeClientProps["initialBundles"]}
      initialReviews={reviews}
      initialCategories={categories}
    />
  );
}
