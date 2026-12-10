import { NextResponse } from "next/server";
import { hasSameOrigin } from "@/lib/security";
import { isAdminSessionValid } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function parseImageUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const imageUrl = value.trim();
  if (!imageUrl) return null;
  try {
    const parsed = new URL(imageUrl);
    if (parsed.protocol !== "https:" || !parsed.hostname || imageUrl.length > 2048) return undefined;
    return imageUrl;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { slug?: unknown; nameEn?: unknown; nameAr?: unknown; imageUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const nameEn = typeof body.nameEn === "string" ? body.nameEn.trim() : "";
  const nameAr = typeof body.nameAr === "string" ? body.nameAr.trim() : "";
  const imageUrl = parseImageUrl(body.imageUrl);

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !nameEn || !nameAr) {
    return NextResponse.json({ error: "Provide a valid slug and English and Arabic names." }, { status: 400 });
  }
  if (body.imageUrl !== undefined && imageUrl === undefined) {
    return NextResponse.json({ error: "Category image must be a valid HTTPS image URL." }, { status: 400 });
  }

  try {
    const category = await prisma.category.create({
      data: { slug, nameEn, nameAr, ...(imageUrl !== undefined ? { imageUrl } : {}) },
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Category slug already exists or database is unavailable." }, { status: 409 });
  }
}

export async function PATCH(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (!(await isAdminSessionValid())) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { id?: unknown; slug?: unknown; nameEn?: unknown; nameAr?: unknown; imageUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  const nameEn = typeof body.nameEn === "string" ? body.nameEn.trim() : "";
  const nameAr = typeof body.nameAr === "string" ? body.nameAr.trim() : "";
  const imageUrl = parseImageUrl(body.imageUrl);

  if (!id || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !nameEn || !nameAr) {
    return NextResponse.json({ error: "Provide a category, valid slug and English and Arabic names." }, { status: 400 });
  }
  if (body.imageUrl !== undefined && imageUrl === undefined) {
    return NextResponse.json({ error: "Category image must be a valid HTTPS image URL." }, { status: 400 });
  }

  try {
    const category = await prisma.category.update({
      where: { id },
      data: { slug, nameEn, nameAr, ...(imageUrl !== undefined ? { imageUrl } : {}) },
    });
    return NextResponse.json({ category });
  } catch {
    return NextResponse.json({ error: "Could not update category. The slug may already be in use." }, { status: 409 });
  }
}
