"use client";

import { trackStoreEvent } from "../../meta-pixel";
import Image from "next/image";

import { useEffect, useRef, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Variant = { id: string; size: string; color: string; stock: number; sku: string };
type Product = {
  id: string; slug: string; nameEn: string; nameAr: string; descriptionEn: string; descriptionAr: string;
  price: number; compareAtPrice?: number | null; promotionType?:string; promotionValue?:number; promotionStartsAt?:string|Date|null; promotionEndsAt?:string|Date|null; sizeChartUrl?: string | null; active: boolean; category: { nameEn: string; nameAr: string; slug: string };
  images: { url: string; alt: string; position: number }[]; variants: Variant[];
};
type CartItem = { variantId: string; productId: string; nameEn: string; nameAr: string; image: string; size: string; color: string; price: number; quantity: number; stock: number };
const CART_KEY = "zero-cart-v1";

const COLOR_SWATCHES: Record<string, string> = {
  black: "#111111", white: "#f7f7f2", "off white": "#f7f7f2", cream: "#eee8d8",
  blue: "#173b78", navy: "#17263c", "royal blue": "#2454a6", sky: "#78bce8",
  burgundy: "#800020", maroon: "#650d25", red: "#b51f2b", wine: "#722f37",
  pink: "#e78ca8", green: "#26734d", "dark green": "#14532d", olive: "#73752b",
  yellow: "#e5c12b", orange: "#e87524", purple: "#7040a0", brown: "#70452c",
  beige: "#d8c5a2", gray: "#888888", grey: "#888888", silver: "#bfc3c7",
  charcoal: "#343434", "dark gray": "#454545", "dark grey": "#454545",
  أسود: "#111111", ابيض: "#f7f7f2", أبيض: "#f7f7f2", ازرق: "#173b78", أزرق: "#173b78",
  كحلي: "#17263c", نبيتي: "#800020", احمر: "#b51f2b", أحمر: "#b51f2b",
  اخضر: "#26734d", أخضر: "#26734d", رمادي: "#888888", بيج: "#d8c5a2",
};
function getColorSwatch(colorName: string): string {
  const key = colorName.trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ");
  return COLOR_SWATCHES[key] || "#888888";
}


function isPromotionActive(product: Product): boolean {
  const now = Date.now();
  return (!product.promotionStartsAt || new Date(product.promotionStartsAt).getTime() <= now)
    && (!product.promotionEndsAt || new Date(product.promotionEndsAt).getTime() >= now);
}

export default function ProductDetailPage({ initialProduct }: { initialProduct: Product }) {
  const router = useRouter();
  const product = initialProduct;
  const viewed = useRef<string | null>(null);
  useEffect(() => {
    if (viewed.current === product.id) return;
    viewed.current = product.id;
    trackStoreEvent("ViewContent", [{ productId: product.id, quantity: 1 }], product.price);
  }, [product.id, product.price]);
  const loading = false;
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const initialVariant = initialProduct.variants.find(v => v.stock > 0) || initialProduct.variants[0];
  const [size, setSize] = useState(initialVariant?.size || "");
  const [color, setColor] = useState(initialVariant?.color || "");
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState("");
  const [selectedImage, setSelectedImage] = useState(0);
  const [showSizeChart, setShowSizeChart] = useState(false);
  const ar = locale === "ar";

  useEffect(() => {
    const nextVariant = initialProduct.variants.find(v => v.stock > 0) || initialProduct.variants[0];
    setSize(nextVariant?.size || "");
    setColor(nextVariant?.color || "");
    setQuantity(1);
    setSelectedImage(0);
    setNotice("");
  }, [initialProduct.id, initialProduct.variants]);

  const sizes = useMemo(() => Array.from(new Set((product?.variants || []).map(v => v.size))), [product]);
  const colors = useMemo(() => Array.from(new Set((product?.variants || []).filter(v => v.size === size).map(v => v.color))), [product, size]);
  const variant = product?.variants.find(v => v.size === size && v.color === color);
  const normalizedColor = color.trim().toLocaleLowerCase();
  const colorImages = product?.images.filter(item => {
    // Admin stores this exact format: ZERO_COLOR_IMAGE::<color>::<front|back>
    const parts = item.alt.split("::");
    return parts.length === 3
      && parts[0] === "ZERO_COLOR_IMAGE"
      && parts[1].trim().toLocaleLowerCase() === normalizedColor
      && (parts[2] === "front" || parts[2] === "back");
  }) || [];
  const colorImageItems = colorImages
    .slice()
    .sort((a,b) => (a.alt.endsWith("::front") ? 0 : 1) - (b.alt.endsWith("::front") ? 0 : 1))
    .map(item => ({...item, alt: item.alt.endsWith("::back") ? color+" back" : color+" front"}));
  const galleryImages = colorImageItems.length ? colorImageItems : (product?.images.filter(item => !item.alt.startsWith("ZERO_COLOR_IMAGE::")) || []);
  const image = galleryImages[selectedImage]?.url || galleryImages[0]?.url || "";
  const title = product ? (ar ? product.nameAr : product.nameEn) : "";
  const description = product ? (ar ? product.descriptionAr : product.descriptionEn) : "";

  function addToBag() {
    if (!product || !variant || variant.stock < 1) {
      setNotice(ar ? "اختار لون ومقاس متاحين الأول." : "Choose an available size and color first.");
      return;
    }
    try {
      const current = JSON.parse(localStorage.getItem(CART_KEY) || "{}") as Record<string, CartItem>;
      const existing = current[variant.id];
      if ((existing?.quantity || 0) + quantity > variant.stock) {
        setNotice(ar ? "الكمية المطلوبة أكبر من المتاح للمقاس واللون دول." : "Requested quantity exceeds stock for this size and color.");
        return;
      }
      current[variant.id] = existing
        ? { ...existing, quantity: existing.quantity + quantity, stock: variant.stock }
        : { variantId: variant.id, productId: product.id, nameEn: product.nameEn, nameAr: product.nameAr, image, size: variant.size, color: variant.color, price: product.price, quantity, stock: variant.stock };
      localStorage.setItem(CART_KEY, JSON.stringify(current));
      trackStoreEvent("AddToCart", [{ productId: product.id, quantity }], product.price * quantity);
      router.push("/shop?cart=updated");
    } catch {
      setNotice(ar ? "حصلت مشكلة في إضافة المنتج للسلة." : "Could not add this item to your bag.");
    }
  }

  return <main className="zero-detail" dir={ar ? "rtl" : "ltr"}>
    <header className="zero-detail-header">
      <Link href="/" className="zero-detail-logo">ZERO<span>.</span></Link>
      <nav><Link href="/shop">{ar ? "كل المنتجات" : "ALL PRODUCTS"}</Link><Link href="/track-order">{ar ? "تتبع الطلب" : "TRACK ORDER"}</Link><button onClick={() => setLocale(ar ? "en" : "ar")}>{ar ? "English" : "العربية"}</button></nav>
    </header>
    <div className="zero-detail-breadcrumb"><Link href="/">{ar ? "الرئيسية" : "HOME"}</Link><span>/</span><Link href="/shop">{ar ? "المتجر" : "SHOP"}</Link><span>/</span><span>{product?.category?.nameEn || "ZERO"}</span></div>
    {loading ? <div className="zero-detail-state">{ar ? "جاري تحميل المنتج…" : "LOADING PRODUCT…"}</div> : !product ? <section className="zero-detail-state"><p className="zero-detail-eyebrow">ZERO / PRODUCT</p><h1>{ar ? "المنتج مش موجود في المخزون لسه." : "This product isn't in the catalog yet."}</h1><p>{ar ? "لما تضيف المنتج من لوحة الإدارة بالصور والمقاسات والألوان، هتظهر صفحته هنا." : "Once this product is added from the admin dashboard with its images, sizes, and colors, its detail page will appear here."}</p><Link className="zero-detail-button" href="/shop">{ar ? "ارجع للمتجر" : "BACK TO SHOP"} ↗</Link></section> : <section className="zero-detail-layout">
      <div className="zero-detail-gallery-wrap">
      <div className="zero-detail-gallery">
        {image ? <Image key={image} className="zero-detail-main-image" src={image || "/zero-image-placeholder.svg"} alt={galleryImages[selectedImage]?.alt || title} onError={(event) => { event.currentTarget.style.display = "none"; }}  width={1200} height={1500} sizes="(max-width: 700px) 100vw, 58vw" /> : <div className="zero-detail-image-fallback">ZERO<span>.</span><small>{ar ? "أضف صورة المنتج من لوحة الإدارة" : "ADD PRODUCT IMAGE IN ADMIN"}</small></div>}
        <span className="zero-detail-image-tag">ZERO / PERFORMANCE ESSENTIALS</span>
      </div>
      {galleryImages.length > 1 && <div className="zero-detail-thumbnails" aria-label={ar ? "صور المنتج" : "Product images"}>{galleryImages.map((item,index)=><button type="button" key={item.url+index} className={selectedImage===index?"active":""} onClick={()=>setSelectedImage(index)} aria-label={ar?`عرض الصورة ${index+1}`:`Show image ${index+1}`}><Image src={item.url} alt={item.alt||`${title} ${index+1}`} width={900} height={1100} sizes="(max-width: 700px) 90vw, 34vw" /></button>)}</div>}
      </div>
      <div className="zero-detail-info">
        <p className="zero-detail-eyebrow">{product.category?.nameEn || "ZERO CLOTHING"} / MEN’S COLLECTION</p>
        <h1>{title}</h1>
        <p className="zero-detail-price">{isPromotionActive(product)&&product.promotionType==="PERCENT"&&product.promotionValue?<><del>{product.price.toLocaleString(ar?"ar-EG":"en-EG")} </del>{Math.round(product.price*(100-product.promotionValue)/100).toLocaleString(ar?"ar-EG":"en-EG")}</>:isPromotionActive(product)&&product.promotionType==="FIXED"&&product.promotionValue?<><del>{product.price.toLocaleString(ar?"ar-EG":"en-EG")} </del>{Math.max(0,product.price-product.promotionValue).toLocaleString(ar?"ar-EG":"en-EG")}</>:<>{product.compareAtPrice&&product.compareAtPrice>product.price&&<del>{product.compareAtPrice.toLocaleString(ar?"ar-EG":"en-EG")} </del>}{product.price.toLocaleString(ar?"ar-EG":"en-EG")}</>} <span>{ar?"جنيه":"EGP"}</span></p>{isPromotionActive(product)&&product.promotionType==="PERCENT"&&product.promotionValue?<span className="zero-product-promo-badge">{product.promotionValue}% OFF</span>:isPromotionActive(product)&&product.promotionType==="BUY2GET1"?<span className="zero-product-promo-badge">BUY 2 GET 1 FREE</span>:isPromotionActive(product)&&product.promotionType==="FIXED"&&product.promotionValue?<span className="zero-product-promo-badge">{product.promotionValue} EGP OFF</span>:null}
        <p className="zero-detail-description">{description || (ar ? "تصميم رياضي بقصة دقيقة، مناسب للحركة واللبس اليومي." : "A clean athletic fit designed for movement and everyday wear.")}</p>
        <div className="zero-detail-rule" />
        {product.sizeChartUrl && <div className="zero-size-chart-trigger"><button type="button" className="zero-size-chart-button" onClick={() => setShowSizeChart(true)}>{ar ? "عرض جدول المقاسات" : "VIEW SIZE CHART"} <span aria-hidden="true">↗</span></button></div>}
        <div className="zero-detail-option-head"><label>{ar ? "المقاس" : "SIZE"}</label><span>{size || (ar ? "اختار المقاس" : "SELECT SIZE")}</span></div>
        <div className="zero-detail-size-grid">{sizes.map(s => {
          const hasStock = product.variants.some(v => v.size === s && v.stock > 0);
          return <button key={s} className={size === s ? "selected" : ""} disabled={!hasStock} onClick={() => { setSize(s); const nextColor = product.variants.find(v => v.size === s && v.stock > 0)?.color || product.variants.find(v => v.size === s)?.color || ""; setColor(nextColor); setQuantity(1); }}>{s}</button>;
        })}</div>
        <div className="zero-detail-option-head"><label>{ar ? "اللون" : "COLOR"}</label><span>{color || (ar ? "اختار اللون" : "SELECT COLOR")}</span></div>
        <div className="zero-detail-colors">{colors.map(c => {
          const available = product.variants.some(v => v.size === size && v.color === c && v.stock > 0);
          return <button key={c} className={color === c ? "selected" : ""} disabled={!available} onClick={() => { setColor(c); setQuantity(1); setSelectedImage(0); }}><span className={"zero-color-swatch " + c.toLowerCase().replace(/[^a-z0-9]+/g, "-")} style={{ backgroundColor: getColorSwatch(c) }} />{c}{!available && <small> · {ar ? "نفد" : "SOLD OUT"}</small>}</button>;
        })}</div>
        <div className="zero-detail-stock">{variant && variant.stock > 0 ? <><span className="zero-stock-dot" />{ar ? "متاح" : "IN STOCK"} · {variant.stock} {ar ? "قطعة" : "LEFT"}</> : <span className="zero-sold-out">{ar ? "المقاس واللون غير متاحين" : "THIS COMBINATION IS SOLD OUT"}</span>}</div>
        <div className="zero-detail-buy-row"><div className="zero-detail-quantity"><button disabled={quantity <= 1} onClick={() => setQuantity(q => Math.max(1, q - 1))}>−</button><span>{quantity}</span><button disabled={!variant || quantity >= variant.stock} onClick={() => setQuantity(q => q + 1)}>+</button></div><button className="zero-detail-button" disabled={!variant || variant.stock < 1} onClick={addToBag}>{ar ? "أضف للسلة" : "ADD TO BAG"} <span>↗</span></button></div>
        {notice && <p className="zero-detail-notice">{notice}</p>}
        <div className="zero-detail-perks"><p><span>01</span>{ar ? "الدفع عند الاستلام" : "CASH ON DELIVERY"}</p><p><span>02</span>{ar ? "المقاس واللون بيتأكدوا في الطلب" : "YOUR SIZE & COLOR ARE SAVED WITH THE ORDER"}</p></div>
      </div>
    </section>}
    {showSizeChart && product?.sizeChartUrl && <div className="zero-size-chart-overlay" role="presentation" onClick={() => setShowSizeChart(false)}><section className="zero-size-chart-modal" role="dialog" aria-modal="true" aria-label={ar ? "جدول المقاسات" : "Size chart"} onClick={event => event.stopPropagation()}><div className="zero-size-chart-modal-head"><h2>{ar ? "جدول المقاسات" : "SIZE CHART"}</h2><button type="button" onClick={() => setShowSizeChart(false)} aria-label={ar ? "إغلاق" : "Close"}>×</button></div><Image src={product.sizeChartUrl} alt={ar ? "جدول مقاسات المنتج" : "Product size chart"}  width={900} height={1100} sizes="(max-width: 700px) 90vw, 34vw" /><button type="button" className="zero-size-chart-close" onClick={() => setShowSizeChart(false)}>{ar ? "إغلاق" : "CLOSE"}</button></section></div>}
    <footer className="zero-detail-footer">ZERO CLOTHING <span>MEN’S PERFORMANCE WEAR · CAIRO, EGYPT</span></footer>
  </main>;
}
