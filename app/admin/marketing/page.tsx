"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Layers, Percent, RefreshCw, Tag, Ticket } from "lucide-react";
import "../admin.css";

type Product = { id:string; nameEn:string; nameAr:string; price:number; categoryId:string; promotionType:string; promotionValue:number; promotionStartsAt:string|null; promotionEndsAt:string|null };
type Category = { id:string; nameEn:string; nameAr:string };
type Coupon = { id:string; code:string; discountType:string; discountValue:number; active:boolean; startsAt:string|null; expiresAt:string|null; usageLimit:number|null; usageCount:number; perCustomerLimit:number|null; minimumSubtotal:number|null };
type Bundle = { id:string; titleEn:string; titleAr:string; selectionMode:string; discountType:string; discountValue:number; totalPrice:number; active:boolean; minItems:number; maxItems:number };
type ApiResult = { products?:Product[]; categories?:Category[]; coupons?:Coupon[]; bundles?:Bundle[]; error?:string };

async function request(path:string, init?:RequestInit) {
  const response = await fetch(path, { ...init, cache:"no-store", headers: { "Content-Type":"application/json", ...(init?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Request failed"), { status:response.status });
  return data;
}
const toIso = (value:string) => value ? new Date(value).toISOString() : null;
const money = (value:number) => new Intl.NumberFormat("en-EG",{maximumFractionDigits:0}).format(value)+" EGP";

export default function MarketingCenterPage() {
  const [products,setProducts] = useState<Product[]>([]);
  const [categories,setCategories] = useState<Category[]>([]);
  const [coupons,setCoupons] = useState<Coupon[]>([]);
  const [bundles,setBundles] = useState<Bundle[]>([]);
  const [unauthorized,setUnauthorized] = useState(false);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");

  const [scope,setScope] = useState<"ALL"|"PRODUCTS"|"CATEGORIES">("ALL");
  const [selectedProducts,setSelectedProducts] = useState<string[]>([]);
  const [selectedCategories,setSelectedCategories] = useState<string[]>([]);
  const [promotionType,setPromotionType] = useState<"PERCENT"|"FIXED"|"BUY2GET1"|"NONE">("PERCENT");
  const [promotionValue,setPromotionValue] = useState("15");
  const [promotionStarts,setPromotionStarts] = useState("");
  const [promotionEnds,setPromotionEnds] = useState("");

  const [coupon,setCoupon] = useState({code:"",discountType:"PERCENT" as "PERCENT"|"FIXED",discountValue:"10",minimumSubtotal:"",maximumDiscount:"",usageLimit:"",perCustomerLimit:"",startsAt:"",expiresAt:""});
  const [couponProducts,setCouponProducts] = useState<string[]>([]);
  const [couponCategories,setCouponCategories] = useState<string[]>([]);

  const [bundle,setBundle] = useState({titleEn:"",titleAr:"",descriptionEn:"",descriptionAr:"",imageUrl:"",minItems:"2",maxItems:"3",discountType:"PERCENT" as "PERCENT"|"FIXED",discountValue:"10"});
  const [bundleProducts,setBundleProducts] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [marketing,couponData,bundleData] = await Promise.all([
        request("/api/admin/marketing/discounts") as Promise<ApiResult>,
        request("/api/admin/coupons") as Promise<ApiResult>,
        request("/api/admin/bundles") as Promise<ApiResult>,
      ]);
      setProducts(marketing.products || []);
      setCategories(marketing.categories || []);
      setCoupons(couponData.coupons || []);
      setBundles(bundleData.bundles || []);
      setUnauthorized(false);
    } catch (e) {
      const err = e as Error & {status?:number};
      if (err.status === 401) setUnauthorized(true);
      else setError(err.message);
    } finally { setLoading(false); }
  },[]);
  useEffect(() => { void load(); },[load]);

  async function savePromotion(e:FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const result = await request("/api/admin/marketing/discounts", { method:"POST", body:JSON.stringify({
        scope, productIds:selectedProducts, categoryIds:selectedCategories, promotionType,
        promotionValue:Number(promotionValue), startsAt:toIso(promotionStarts), endsAt:toIso(promotionEnds),
      }) });
      setNotice(promotionType === "NONE" ? "Selected product discounts have been cleared." : "Discount saved for "+result.updated+" products.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save discount."); }
    finally { setBusy(false); }
  }

  async function createCoupon(e:FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await request("/api/admin/coupons", { method:"POST", body:JSON.stringify({
        ...coupon, code:coupon.code.toUpperCase().replace(/\s/g,""), discountValue:Number(coupon.discountValue),
        minimumSubtotal:coupon.minimumSubtotal ? Number(coupon.minimumSubtotal) : null,
        maximumDiscount:coupon.maximumDiscount ? Number(coupon.maximumDiscount) : null,
        usageLimit:coupon.usageLimit ? Number(coupon.usageLimit) : null,
        perCustomerLimit:coupon.perCustomerLimit ? Number(coupon.perCustomerLimit) : null,
        startsAt:toIso(coupon.startsAt), expiresAt:toIso(coupon.expiresAt),
        productIds:couponProducts, categoryIds:couponCategories, active:true,
      }) });
      setCoupon({code:"",discountType:"PERCENT",discountValue:"10",minimumSubtotal:"",maximumDiscount:"",usageLimit:"",perCustomerLimit:"",startsAt:"",expiresAt:""});
      setCouponProducts([]); setCouponCategories([]);
      setNotice("Promo code created and ready to use.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create promo code."); }
    finally { setBusy(false); }
  }

  async function createBundle(e:FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await request("/api/admin/bundles", { method:"POST", body:JSON.stringify({
        ...bundle, selectionMode:"CUSTOM", eligibleProductIds:bundleProducts,
        minItems:Number(bundle.minItems), maxItems:Number(bundle.maxItems),
        discountValue:Number(bundle.discountValue), totalPrice:0, position:0,
      }) });
      setBundle({titleEn:"",titleAr:"",descriptionEn:"",descriptionAr:"",imageUrl:"",minItems:"2",maxItems:"3",discountType:"PERCENT",discountValue:"10"});
      setBundleProducts([]);
      setNotice("Build-your-own bundle published to the storefront.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create bundle."); }
    finally { setBusy(false); }
  }

  async function toggleCoupon(item:Coupon) {
    setBusy(true); setError(""); setNotice("");
    try { await request("/api/admin/coupons",{method:"PATCH",body:JSON.stringify({id:item.id,active:!item.active})}); setNotice("Promo code status updated."); await load(); }
    catch(e) { setError(e instanceof Error?e.message:"Could not update promo code."); }
    finally { setBusy(false); }
  }
  async function toggleBundle(item:Bundle) {
    setBusy(true); setError(""); setNotice("");
    try { await request("/api/admin/bundles",{method:"PATCH",body:JSON.stringify({id:item.id,active:!item.active})}); setNotice("Bundle visibility updated."); await load(); }
    catch(e) { setError(e instanceof Error?e.message:"Could not update bundle."); }
    finally { setBusy(false); }
  }
  async function deleteCoupon(item:Coupon) {
    if (!window.confirm("Delete promo code "+item.code+"?")) return;
    setBusy(true); setError(""); setNotice("");
    try { await request("/api/admin/coupons",{method:"DELETE",body:JSON.stringify({id:item.id})}); setNotice("Promo code deleted."); await load(); }
    catch(e) { setError(e instanceof Error?e.message:"Could not delete promo code."); }
    finally { setBusy(false); }
  }

  async function clearProductDiscount(item:Product) {
    setBusy(true); setError(""); setNotice("");
    try {
      await request("/api/admin/marketing/discounts",{method:"POST",body:JSON.stringify({scope:"PRODUCTS",productIds:[item.id],promotionType:"NONE",promotionValue:0})});
      setNotice("Discount removed from "+item.nameEn+"."); await load();
    } catch(e) { setError(e instanceof Error?e.message:"Could not clear discount."); }
    finally { setBusy(false); }
  }
  async function deleteBundle(item:Bundle) {
    if (!window.confirm("Delete bundle "+item.titleEn+"?")) return;
    setBusy(true); setError(""); setNotice("");
    try { await request("/api/admin/bundles",{method:"DELETE",body:JSON.stringify({id:item.id})}); setNotice("Bundle deleted."); await load(); }
    catch(e) { setError(e instanceof Error?e.message:"Could not delete bundle."); }
    finally { setBusy(false); }
  }

  if (unauthorized) return <main className="admin-login-shell"><section className="admin-login-card"><Link className="admin-monogram" href="/">ZERO<span>.</span></Link><p className="admin-kicker">SECURE ADMIN ACCESS</p><h1>Sign in to manage marketing.</h1><p className="admin-muted">Sign in to the main dashboard, then open Marketing Center again.</p><Link className="admin-primary" href="/admin">Go to admin sign in <ArrowLeft size={15}/></Link></section></main>;

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <Link href="/" className="admin-monogram">ZERO<span>.</span></Link>
      <p className="admin-sidebar-caption">STORE MANAGEMENT</p>
      <Link className="admin-nav" href="/admin">← Main dashboard</Link>
      <Link className="admin-nav active" href="/admin/marketing"><Tag size={16}/> Marketing Center</Link>
      <Link className="admin-nav" href="/admin/coupons"><Ticket size={16}/> Promo codes</Link>
      <div className="admin-sidebar-bottom"><Link href="/admin/setup">+ Add product</Link><Link href="/">View storefront ↗</Link><span>ZERO CLOTHING · CONTROL CENTER</span></div>
    </aside>
    <section className="admin-main admin-marketing-page">
      <header className="admin-topbar"><div><p className="admin-kicker">ZERO CLOTHING / GROWTH</p><h1>Marketing Center</h1><p className="admin-page-subtitle">Create discounts, promo codes and customer-choice bundles without developer help.</p></div><button className="admin-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></header>
      {error&&<p className="admin-alert error" role="alert">{error}</p>}{notice&&<p className="admin-alert success" role="status">{notice}</p>}
      <div className="marketing-summary">
        <div><span>ACTIVE DISCOUNTS</span><strong>{products.filter(p=>p.promotionType!=="NONE").length}</strong><small>Products currently configured with offers</small></div>
        <div><span>ACTIVE PROMO CODES</span><strong>{coupons.filter(c=>c.active).length}</strong><small>Codes customers can apply</small></div>
        <div><span>LIVE BUNDLES</span><strong>{bundles.filter(b=>b.active).length}</strong><small>Fixed and build-your-own offers</small></div>
      </div>

      <section className="admin-panel marketing-panel">
        <div className="admin-panel-heading"><div><h2><Percent size={18}/> Product discounts</h2><p>Apply a discount to selected products, entire categories, or every active product. Scheduled offers switch on and off automatically.</p></div></div>
        <form className="marketing-form" onSubmit={savePromotion}>
          <label>Apply discount to<select value={scope} onChange={e=>setScope(e.target.value as typeof scope)}><option value="ALL">All active products</option><option value="PRODUCTS">Selected products</option><option value="CATEGORIES">Selected categories</option></select></label>
          {scope==="PRODUCTS"&&<fieldset className="marketing-picker"><legend>Choose products</legend><div className="marketing-check-grid">{products.map(p=><label key={p.id}><input type="checkbox" checked={selectedProducts.includes(p.id)} onChange={e=>setSelectedProducts(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/><span>{p.nameEn}<small>{money(p.price)}</small></span></label>)}</div></fieldset>}
          {scope==="CATEGORIES"&&<fieldset className="marketing-picker"><legend>Choose categories</legend><div className="marketing-check-grid">{categories.map(c=><label key={c.id}><input type="checkbox" checked={selectedCategories.includes(c.id)} onChange={e=>setSelectedCategories(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/><span>{c.nameEn}<small>{c.nameAr}</small></span></label>)}</div></fieldset>}
          <label>Discount type<select value={promotionType} onChange={e=>setPromotionType(e.target.value as typeof promotionType)}><option value="PERCENT">Percentage off</option><option value="FIXED">Fixed EGP off per item</option><option value="BUY2GET1">Buy 2 Get 1 Free</option><option value="NONE">Remove current discount</option></select></label>
          {promotionType!=="BUY2GET1"&&promotionType!=="NONE"&&<label>Discount value {promotionType==="PERCENT"?"(%)":"(EGP)"}<input type="number" min="1" max={promotionType==="PERCENT"?90:undefined} step="1" value={promotionValue} onChange={e=>setPromotionValue(e.target.value)} required/></label>}
          <label>Start date (optional)<input type="datetime-local" value={promotionStarts} onChange={e=>setPromotionStarts(e.target.value)}/></label>
          <label>End date (optional)<input type="datetime-local" value={promotionEnds} onChange={e=>setPromotionEnds(e.target.value)}/></label>
          <div className="marketing-form-note">Discounts apply to product prices only. Delivery fees are never discounted. Only one automatic product offer applies to an item.</div>
          <button className="admin-primary" disabled={busy||(scope==="PRODUCTS"&&!selectedProducts.length)||(scope==="CATEGORIES"&&!selectedCategories.length)}>{busy?"Saving…":"Save discount"}</button>
        </form>
        <div className="marketing-list">
          <div className="marketing-list-heading"><strong>Configured product offers</strong><span>{products.filter(p=>p.promotionType!=="NONE").length} products</span></div>
          {products.filter(p=>p.promotionType!=="NONE").map(p=>{const now=Date.now();const scheduled=Boolean(p.promotionStartsAt&&new Date(p.promotionStartsAt).getTime()>now);const expired=Boolean(p.promotionEndsAt&&new Date(p.promotionEndsAt).getTime()<now);const status=scheduled?"Scheduled":expired?"Expired":"Configured";return <article className="marketing-list-row" key={p.id}><div><strong>{p.nameEn}</strong><small>{p.promotionType==="PERCENT"?p.promotionValue+"% OFF":p.promotionType==="FIXED"?money(p.promotionValue)+" OFF":"BUY 2 GET 1 FREE"} · {status}</small><small>{p.promotionStartsAt?"Starts "+new Date(p.promotionStartsAt).toLocaleString():"Starts immediately"}{p.promotionEndsAt?" · Ends "+new Date(p.promotionEndsAt).toLocaleString():" · No end date"}</small></div><button className="admin-secondary" disabled={busy} onClick={()=>void clearProductDiscount(p)}>Clear</button></article>;})}
          {!products.some(p=>p.promotionType!=="NONE")&&<p className="admin-empty">No product discounts are configured.</p>}
        </div>
      </section>

      <section className="admin-panel marketing-panel">
        <div className="admin-panel-heading"><div><h2><Ticket size={18}/> Promo codes</h2><p>Set validity, minimum order, maximum savings, usage limits and eligible products or categories.</p></div></div>
        <form className="marketing-form" onSubmit={createCoupon}>
          <label>Promo code<input required minLength={2} maxLength={32} pattern="[A-Za-z0-9_-]{2,32}" placeholder="ZERO20" value={coupon.code} onChange={e=>setCoupon(v=>({...v,code:e.target.value.toUpperCase().replace(/\s/g,"")}))}/></label>
          <label>Discount type<select value={coupon.discountType} onChange={e=>setCoupon(v=>({...v,discountType:e.target.value as "PERCENT"|"FIXED"}))}><option value="PERCENT">Percentage (%)</option><option value="FIXED">Fixed amount (EGP)</option></select></label>
          <label>Discount value<input required type="number" min="1" max={coupon.discountType==="PERCENT"?100:undefined} value={coupon.discountValue} onChange={e=>setCoupon(v=>({...v,discountValue:e.target.value}))}/></label>
          <label>Minimum eligible subtotal (EGP)<input type="number" min="1" value={coupon.minimumSubtotal} onChange={e=>setCoupon(v=>({...v,minimumSubtotal:e.target.value}))} placeholder="No minimum"/></label>
          <label>Maximum discount (EGP)<input type="number" min="1" value={coupon.maximumDiscount} onChange={e=>setCoupon(v=>({...v,maximumDiscount:e.target.value}))} placeholder="No cap"/></label>
          <label>Total uses allowed<input type="number" min="1" value={coupon.usageLimit} onChange={e=>setCoupon(v=>({...v,usageLimit:e.target.value}))} placeholder="Unlimited"/></label>
          <label>Uses per phone number<input type="number" min="1" value={coupon.perCustomerLimit} onChange={e=>setCoupon(v=>({...v,perCustomerLimit:e.target.value}))} placeholder="Unlimited"/></label>
          <label>Starts at<input type="datetime-local" value={coupon.startsAt} onChange={e=>setCoupon(v=>({...v,startsAt:e.target.value}))}/></label>
          <label>Expires at<input type="datetime-local" value={coupon.expiresAt} onChange={e=>setCoupon(v=>({...v,expiresAt:e.target.value}))}/></label>
          <fieldset className="marketing-picker"><legend>Limit to products (optional)</legend><div className="marketing-check-grid">{products.map(p=><label key={p.id}><input type="checkbox" checked={couponProducts.includes(p.id)} onChange={e=>setCouponProducts(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/><span>{p.nameEn}</span></label>)}</div></fieldset>
          <fieldset className="marketing-picker"><legend>Limit to categories (optional)</legend><div className="marketing-check-grid">{categories.map(c=><label key={c.id}><input type="checkbox" checked={couponCategories.includes(c.id)} onChange={e=>setCouponCategories(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/><span>{c.nameEn}</span></label>)}</div></fieldset>
          <div className="marketing-form-note">If no products or categories are selected, the code applies to all products. If you select both, products in either group qualify. Shipping is excluded.</div>
          <button className="admin-primary" disabled={busy}>{busy?"Creating…":"+ Create promo code"}</button>
        </form>
        <div className="marketing-list">
          <div className="marketing-list-heading"><strong>Existing codes</strong><span>{coupons.filter(c=>c.active).length} active / {coupons.length} total</span></div>
          {coupons.map(c=><article className="marketing-list-row" key={c.id}><div><strong>{c.code}</strong><small>{c.discountType==="PERCENT"?c.discountValue+"% OFF":money(c.discountValue)+" OFF"} · {c.usageCount}{c.usageLimit===null?"":"/"+c.usageLimit} uses</small><small>{c.expiresAt?"Expires "+new Date(c.expiresAt).toLocaleString():"No expiry"}{c.minimumSubtotal?" · Min "+money(c.minimumSubtotal):""}</small></div><span className={c.active?"admin-pill active":"admin-pill"}>{c.active?"Active":"Inactive"}</span><button className="admin-secondary" disabled={busy} onClick={()=>void toggleCoupon(c)}>{c.active?"Pause":"Activate"}</button><button className="admin-secondary" disabled={busy} onClick={()=>void deleteCoupon(c)}>Delete</button></article>)}
          {!loading&&coupons.length===0&&<p className="admin-empty">No promo codes yet.</p>}
        </div>
      </section>

      <section className="admin-panel marketing-panel">
        <div className="admin-panel-heading"><div><h2><Layers size={18}/> Build-your-own bundles</h2><p>Choose a product pool. Customers select their preferred products and sizes on the storefront, while ZERO calculates the saving securely at checkout.</p></div></div>
        <form className="marketing-form" onSubmit={createBundle}>
          <label>Bundle title (English)<input required maxLength={120} value={bundle.titleEn} onChange={e=>setBundle(v=>({...v,titleEn:e.target.value}))} placeholder="Build Your Training Set"/></label>
          <label>اسم الباقة بالعربي<input dir="rtl" value={bundle.titleAr} onChange={e=>setBundle(v=>({...v,titleAr:e.target.value}))}/></label>
          <label>Description (English)<textarea rows={2} value={bundle.descriptionEn} onChange={e=>setBundle(v=>({...v,descriptionEn:e.target.value}))}/></label>
          <label>وصف الباقة بالعربي<textarea dir="rtl" rows={2} value={bundle.descriptionAr} onChange={e=>setBundle(v=>({...v,descriptionAr:e.target.value}))}/></label>
          <label>Bundle image URL<input type="url" required value={bundle.imageUrl} onChange={e=>setBundle(v=>({...v,imageUrl:e.target.value}))} placeholder="https://..."/></label>
          <fieldset className="marketing-picker"><legend>Products customers can choose from</legend><div className="marketing-check-grid">{products.map(p=><label key={p.id}><input type="checkbox" checked={bundleProducts.includes(p.id)} onChange={e=>setBundleProducts(old=>e.target.checked?[...old,p.id]:old.filter(id=>id!==p.id))}/><span>{p.nameEn}<small>{money(p.price)}</small></span></label>)}</div></fieldset>
          <label>Minimum items<input required type="number" min="1" max="20" value={bundle.minItems} onChange={e=>setBundle(v=>({...v,minItems:e.target.value}))}/></label>
          <label>Maximum items<input required type="number" min="1" max="20" value={bundle.maxItems} onChange={e=>setBundle(v=>({...v,maxItems:e.target.value}))}/></label>
          <label>Customer saving type<select value={bundle.discountType} onChange={e=>setBundle(v=>({...v,discountType:e.target.value as "PERCENT"|"FIXED"}))}><option value="PERCENT">Percentage off total</option><option value="FIXED">Fixed EGP off total</option></select></label>
          <label>Saving value<input required type="number" min="1" max={bundle.discountType==="PERCENT"?90:undefined} value={bundle.discountValue} onChange={e=>setBundle(v=>({...v,discountValue:e.target.value}))}/></label>
          <div className="marketing-form-note">Customers can select one variant per product. The minimum and maximum count includes each unit. Bundle discounts cannot be stacked with promo codes or automatic product discounts.</div>
          <button className="admin-primary" disabled={busy||bundleProducts.length===0||bundleProducts.length>20||Number(bundle.minItems)<1||Number(bundle.maxItems)<Number(bundle.minItems)||Number(bundle.maxItems)>bundleProducts.length}>{busy?"Publishing…":"+ Publish custom bundle"}</button>
        </form>
        <div className="marketing-list">
          <div className="marketing-list-heading"><strong>Existing bundles</strong><span>{bundles.filter(b=>b.active).length} live / {bundles.length} total</span></div>
          {bundles.map(b=><article className="marketing-list-row" key={b.id}><div><strong>{b.titleEn}</strong><small>{b.selectionMode==="CUSTOM"?"Build your own · "+b.minItems+"–"+b.maxItems+" items · "+(b.discountType==="PERCENT"?b.discountValue+"% off":money(b.discountValue)+" off"):"Fixed-price bundle · "+money(b.totalPrice)}</small></div><span className={b.active?"admin-pill active":"admin-pill"}>{b.active?"Visible":"Hidden"}</span><button className="admin-secondary" disabled={busy} onClick={()=>void toggleBundle(b)}>{b.active?"Hide":"Publish"}</button><button className="admin-secondary" disabled={busy} onClick={()=>void deleteBundle(b)}>Delete</button></article>)}
          {!loading&&bundles.length===0&&<p className="admin-empty">No bundles yet.</p>}
        </div>
      </section>
      <footer className="admin-footer"><span>ZERO CLOTHING · MARKETING CONTROL</span><span>SERVER-VALIDATED PRICING · DELIVERY EXCLUDED FROM DISCOUNTS</span></footer>
    </section>
  </main>;
}
