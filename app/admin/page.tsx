"use client";

import Image from "next/image";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, ArrowRight, Box, ClipboardList, ExternalLink, ImagePlus, LogOut, PackagePlus, RefreshCw, Search, Settings2, Tag, Ticket, Truck } from "lucide-react";
import "./admin.css";

type OrderItem = { id:string; productNameEn:string; productNameAr:string; size:string; color:string; quantity:number; unitPrice:number; lineTotal:number; bundleId?:string|null; components?:{product:{nameEn:string;nameAr:string};variant:{size:string;color:string};quantity:number}[] };
type Order = { id:string; code:string; customerName:string; phone:string; email?:string|null; address:string; notes?:string|null; createdAt:string; subtotal:number; discountAmount:number; couponCode?:string|null; shippingCost:number; total:number; status:string; governorate:string; city:string; items:OrderItem[] };
type Product = { id:string; slug:string; nameEn:string; nameAr:string; price:number; active:boolean; featured:boolean; categoryId:string; variants:{id:string;size:string;color:string;stock:number}[] };
type Rate = { id:string; governorate:string; city:string; price:number; active:boolean };
type Category = { id:string; nameEn:string; nameAr:string; slug:string; imageUrl?:string|null };
type Review = { id:string; imageUrl:string; customerName:string; caption:string; active:boolean; position:number };
type Bundle = { id:string; titleEn:string; titleAr:string; descriptionEn:string; descriptionAr:string; imageUrl:string; totalPrice:number; active:boolean; position:number; items?:{productId:string;variantId:string|null;quantity:number;product:{id:string;nameEn:string;nameAr:string;price:number}}[] };
const STATUSES=["PENDING","CONFIRMED","PREPARING","SHIPPED","DELIVERED","CANCELLED"];
const STATUS_LABEL:Record<string,string>={PENDING:"Pending",CONFIRMED:"Confirmed",PREPARING:"Preparing",SHIPPED:"Shipped",DELIVERED:"Delivered",CANCELLED:"Cancelled"};
const money=(value:number)=>new Intl.NumberFormat("en-EG",{maximumFractionDigits:0}).format(value)+" EGP";

export default function AdminPage() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [signedIn,setSignedIn]=useState(false);
  const [orders,setOrders]=useState<Order[]>([]);
  const [products,setProducts]=useState<Product[]>([]);
  const [rates,setRates]=useState<Rate[]>([]);
  const [categories,setCategories]=useState<Category[]>([]),[categoryDrafts,setCategoryDrafts]=useState<Record<string,{slug:string;nameEn:string;nameAr:string;imageUrl:string}>>({});
  const [tab,setTab]=useState<"orders"|"products"|"shipping"|"categories"|"reviews"|"bundles">("orders");
  const [reviews,setReviews]=useState<Review[]>([]);
  const [bundles,setBundles]=useState<Bundle[]>([]),[bundleProductDrafts,setBundleProductDrafts]=useState<Record<string,string[]>>({}),[bundleVariantDrafts,setBundleVariantDrafts]=useState<Record<string,Record<string,string>>>({});
  const [bundleDraft,setBundleDraft]=useState({titleEn:"",titleAr:"",descriptionEn:"",descriptionAr:"",imageUrl:"",totalPrice:"",position:"0",productIds:[] as string[],variantIds:{} as Record<string,string>});
  const [reviewDraft,setReviewDraft]=useState({imageUrl:"",customerName:"",caption:""});
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [query,setQuery]=useState("");
  const [statusFilter,setStatusFilter]=useState("ALL");
  const [shippingDrafts,setShippingDrafts]=useState<Record<string,{price:string;active:boolean}>>({});
  const [expandedOrder,setExpandedOrder]=useState<string|null>(null);

  async function api(path:string,init?:RequestInit) {
    const response=await fetch(path,{...init,cache:"no-store",headers:{"Content-Type":"application/json",...(init?.headers||{})}});
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error||"Request failed");
    return data;
  }
  async function load(showSpinner=true) {
    if(showSpinner)setBusy(true);
    setError("");
    try {
      const [o,p,s,r,b]=await Promise.all([api("/api/admin/orders"),api("/api/admin/products"),api("/api/admin/shipping"),api("/api/admin/reviews"),api("/api/admin/bundles")]);
      setOrders(o.orders||[]);setProducts(p.products||[]);setCategories(p.categories||[]);setReviews(r.reviews||[]);setBundles(b.bundles||[]);setBundleProductDrafts(Object.fromEntries((b.bundles||[]).map((bundle:Bundle)=>[bundle.id,(bundle.items||[]).map(item=>item.productId)])));setBundleVariantDrafts(Object.fromEntries((b.bundles||[]).map((bundle:Bundle)=>[bundle.id,Object.fromEntries((bundle.items||[]).map(item=>[item.productId,item.variantId||""]))])));const nextCategories:Record<string,{slug:string;nameEn:string;nameAr:string;imageUrl:string}>={};(p.categories||[]).forEach((category:Category)=>nextCategories[category.id]={slug:category.slug,nameEn:category.nameEn,nameAr:category.nameAr,imageUrl:category.imageUrl||""});setCategoryDrafts(nextCategories);setRates(s.rates||[]);
      const drafts:Record<string,{price:string;active:boolean}>={};
      (s.rates||[]).forEach((r:Rate)=>drafts[r.id]={price:String(r.price),active:r.active});
      setShippingDrafts(drafts);setSignedIn(true);
    } catch(e) {
      const message=e instanceof Error?e.message:"Could not load admin data";
      if(message==="Unauthorized.")setSignedIn(false);else setError(message);
    } finally {if(showSpinner)setBusy(false);}
  }
  useEffect(()=>{void load();},[]);
  async function signIn(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setBusy(true);setError("");
    try {await api("/api/admin/login",{method:"POST",body:JSON.stringify({email,password})});setPassword("");const next=new URLSearchParams(window.location.search).get("next");if(next&&next.startsWith("/admin/")){window.location.assign(next);return;}await load();}
    catch(e){setError(e instanceof Error?e.message:"Sign in failed");setBusy(false);}
  }
  async function changeStatus(code:string,status:string) {
    setBusy(true);setError("");setNotice("");
    try {const result=await api("/api/admin/orders",{method:"PATCH",body:JSON.stringify({code,status})});setNotice(result.changed===false?"Order status was already up to date.":result.whatsapp?.sent?"Order status updated and WhatsApp notification sent.":result.whatsapp?.optedIn===false?"Order status updated. Customer did not opt in to WhatsApp updates.":result.whatsapp?.configured?"Order status updated, but WhatsApp notification could not be delivered.":"Order status updated. WhatsApp notifications are not connected yet.");await load(false);}
    catch(e){setError(e instanceof Error?e.message:"Update failed");}
    finally{setBusy(false);}
  }
  async function saveRate(rate:Rate) {
    const draft=shippingDrafts[rate.id];if(!draft)return;
    setBusy(true);setError("");setNotice("");
    try {await api("/api/admin/shipping",{method:"POST",body:JSON.stringify({governorate:rate.governorate,city:rate.city,price:Number(draft.price),active:draft.active})});setNotice("Delivery rate saved. Checkout will use the updated rate.");await load(false);}
    catch(e){setError(e instanceof Error?e.message:"Could not save delivery rate");}
    finally{setBusy(false);}
  }
  async function saveCategory(category:Category) {
    const draft=categoryDrafts[category.id];if(!draft)return;
    setBusy(true);setError("");setNotice("");
    try {await api("/api/admin/categories",{method:"PATCH",body:JSON.stringify({id:category.id,...draft,imageUrl:draft.imageUrl.trim()||null})});setNotice("Category saved. Store filters and product category labels now use the updated details.");await load(false);}
    catch(e){setError(e instanceof Error?e.message:"Could not save category");}
    finally{setBusy(false);}
  }
  async function signOut(){await api("/api/admin/logout",{method:"POST"}).catch(()=>{});setSignedIn(false);}
  const filteredOrders=useMemo(()=>orders.filter(o=>{
    const q=query.trim().toLowerCase();
    const matchesQuery=!q||[o.code,o.customerName,o.phone,o.governorate,o.city,...(o.items||[]).map(i=>`${i.productNameEn} ${i.productNameAr} ${i.size} ${i.color}`)].join(" ").toLowerCase().includes(q);
    return matchesQuery&&(statusFilter==="ALL"||o.status===statusFilter);
  }),[orders,query,statusFilter]);
  const lowStock=products.reduce((n,p)=>n+p.variants.filter(v=>v.stock>0&&v.stock<=3).length,0);
  const outOfStock=products.reduce((n,p)=>n+p.variants.filter(v=>v.stock===0).length,0);
  if(!signedIn) return <main className="admin-login-shell"><form className="admin-login-card" onSubmit={signIn}><Link className="admin-monogram" href="/">ZERO<span>.</span></Link><p className="admin-kicker">SECURE ADMIN ACCESS</p><h1>Store control.</h1><p className="admin-muted">One place to manage orders, products, inventory and delivery rates.</p>{error&&<p className="admin-alert error" role="alert">{error}</p>}<label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="admin-primary" disabled={busy}>{busy?"PLEASE WAIT":"SIGN IN"} <ArrowRight size={15}/></button><small>Admin credentials are configured securely in Vercel environment variables.</small></form></main>;
  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <Link href="/" className="admin-monogram">ZERO<span>.</span></Link>
      <p className="admin-sidebar-caption">STORE MANAGEMENT</p>
      <button className={tab==="orders"?"admin-nav active":"admin-nav"} onClick={()=>setTab("orders")}><ClipboardList size={16}/> Orders <span>{orders.filter(o=>o.status==="PENDING").length||0}</span></button>
      <button className={tab==="products"?"admin-nav active":"admin-nav"} onClick={()=>setTab("products")}><Box size={16}/> Products & stock <span>{products.length}</span></button>
      <button className={tab==="shipping"?"admin-nav active":"admin-nav"} onClick={()=>setTab("shipping")}><Truck size={16}/> Delivery rates <span>{rates.length}</span></button>
      <button className={tab==="categories"?"admin-nav active":"admin-nav"} onClick={()=>setTab("categories")}><Settings2 size={16}/> Categories <span>{categories.length}</span></button>
      <button className={tab==="reviews"?"admin-nav active":"admin-nav"} onClick={()=>setTab("reviews")}><ImagePlus size={16}/> Customer reviews <span>{reviews.length}</span></button>
      <button className={tab==="bundles"?"admin-nav active":"admin-nav"} onClick={()=>setTab("bundles")}><PackagePlus size={16}/> Bundles <span>{bundles.length}</span></button>
      <div className="admin-sidebar-bottom">
        <Link href="/admin/marketing"><Tag size={15}/> Marketing Center <ArrowRight size={13}/></Link>
        <Link href="/admin/coupons"><Ticket size={15}/> Promo codes <ArrowRight size={13}/></Link>\n        <Link href="/admin/setup"><PackagePlus size={15}/> Add product / setup <ArrowRight size={13}/></Link>
        <Link href="/admin/products"><ArrowDownUp size={15}/> Full product editor <ArrowRight size={13}/></Link>
        <Link href="/"><ExternalLink size={15}/> View storefront <ArrowRight size={13}/></Link>
        <button onClick={()=>void signOut()}><LogOut size={15}/> Sign out</button>
        <span>ZERO CLOTHING · CONTROL CENTER</span>
      </div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><p className="admin-kicker">ZERO CLOTHING / CONTROL CENTER</p><h1>{tab==="orders"?"Orders":tab==="products"?"Products & inventory":tab==="shipping"?"Delivery rates":tab==="categories"?"Categories":tab==="reviews"?"Customer reviews":"Bundles"}</h1><p className="admin-page-subtitle">Changes are saved to the store database and used by the live storefront.</p></div><button className="admin-secondary" onClick={()=>void load()} disabled={busy}><RefreshCw size={14} className={busy?"admin-spin":""}/> Refresh data</button></header>
      {error&&<p className="admin-alert error" role="alert">{error}</p>}{notice&&<p className="admin-alert success" role="status">{notice}</p>}
      <div className="admin-stats">
        <button onClick={()=>{setTab("orders");setStatusFilter("ALL");}}><span>TOTAL ORDERS</span><strong>{orders.length}</strong><small>Latest 200 orders</small></button>
        <button onClick={()=>setTab("products")}><span>LIVE PRODUCTS</span><strong>{products.filter(p=>p.active).length}<small> / {products.length} total</small></strong><small>{lowStock} low-stock variants · {outOfStock} sold out</small></button>
        <button onClick={()=>setTab("shipping")}><span>ACTIVE DELIVERY ZONES</span><strong>{rates.filter(r=>r.active).length}</strong><small>Shipping options at checkout</small></button>
        <div><span>PAYMENT METHOD</span><strong>COD</strong><small>Cash on delivery only</small></div>
      </div>
      {tab==="orders"&&<section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>Order management</h2><p>Search by order code, customer, phone, area or item. Update a status to track fulfilment.</p></div><span className="admin-result-count">{filteredOrders.length} orders</span></div>
        <div className="admin-toolbar"><label className="admin-search"><Search size={16}/><input aria-label="Search orders" placeholder="Search order, customer, phone…" value={query} onChange={e=>setQuery(e.target.value)}/></label><select aria-label="Filter order status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="ALL">All statuses</option>{STATUSES.map(s=><option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
        <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>ORDER / ITEMS</th><th>CUSTOMER</th><th>DELIVERY</th><th>TOTAL</th><th>STATUS</th><th>DETAILS</th></tr></thead><tbody>
          {filteredOrders.map(o=><tr key={o.id}><td><strong>{o.code}</strong><small>{new Date(o.createdAt).toLocaleString("en-EG",{dateStyle:"medium",timeStyle:"short"})}</small><div className="admin-order-items">{(o.items||[]).map((item,i)=><div key={item.id||i}><small>{item.productNameEn} {item.bundleId?"· BUNDLE":`· ${item.color} / ${item.size}`} × {item.quantity} — {money(item.lineTotal)}</small>{item.bundleId&&item.components?.map((part,j)=><small key={j} style={{display:"block",paddingLeft:12}}>↳ {part.product.nameEn} · {part.variant.color} / {part.variant.size} × {part.quantity}</small>)}</div>)}</div></td><td><strong>{o.customerName}</strong><small>{o.phone}</small>{o.email&&<small>{o.email}</small>}</td><td>{o.governorate}<small>{o.city}</small><small>{o.address}</small></td><td><strong>{money(o.total)}</strong><small>Items {money(o.subtotal)}{o.discountAmount>0?" · Promo "+(o.couponCode||"")+" −"+money(o.discountAmount):""} + delivery {money(o.shippingCost)}</small></td><td><select className={"admin-status-select status-"+o.status.toLowerCase()} aria-label={"Status for "+o.code} value={o.status} disabled={busy||o.status==="CANCELLED"} onChange={e=>void changeStatus(o.code,e.target.value)}>{STATUSES.map(s=><option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>{o.status==="CANCELLED"&&<small>Cancelled orders are locked.</small>}</td><td><button className="admin-text-button" onClick={()=>setExpandedOrder(expandedOrder===o.id?null:o.id)}>{expandedOrder===o.id?"Hide":"View"} <ArrowRight size={13}/></button>{expandedOrder===o.id&&<div className="admin-order-detail"><strong>Order notes</strong><p>{o.notes||"No notes"}</p><strong>Items</strong>{o.items.map(item=><p key={item.id}><strong>{item.productNameEn} / {item.productNameAr}</strong><br/>{item.bundleId?"Fixed bundle":" "+item.color+" · "+item.size} · Qty {item.quantity}<br/>{money(item.lineTotal)}{item.bundleId&&item.components?.map((part,j)=><span key={j} style={{display:"block",paddingLeft:12}}>↳ {part.product.nameEn} · {part.variant.color} / {part.variant.size} × {part.quantity}</span>)}</p>)}</div>}</td></tr>)}
          {filteredOrders.length===0&&<tr><td colSpan={6} className="admin-empty">{orders.length?"No orders match your search.":"No orders yet. New cash-on-delivery orders will appear here."}</td></tr>}
        </tbody></table></div>
      </section>}
      {tab==="products"&&<section className="admin-panel"><div className="admin-panel-heading"><div><h2>Product catalog</h2><p>Published products are visible in the store. Prices, photos, variants and stock come from the database.</p></div><div className="admin-actions"><Link className="admin-secondary" href="/admin/products">Edit products</Link><Link className="admin-primary" href="/admin/setup">+ Add product</Link></div></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>PRODUCT</th><th>PRICE</th><th>VISIBILITY</th><th>VARIANTS / STOCK</th><th>ACTION</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td><strong>{p.nameEn}</strong><small>{p.nameAr}</small><small>/{p.slug}</small></td><td>{money(p.price)}</td><td><span className={p.active?"admin-pill active":"admin-pill"}>{p.active?"Published":"Hidden"}</span>{p.featured&&<small>Featured</small>}</td><td>{p.variants.length} combinations<small>{p.variants.reduce((n,v)=>n+v.stock,0)} pieces in stock</small></td><td><Link className="admin-text-button" href="/admin/products">Edit <ArrowRight size={13}/></Link><small><Link href={"/product/"+p.slug} target="_blank">View product ↗</Link></small></td></tr>)}{products.length===0&&<tr><td colSpan={5} className="admin-empty">No products yet. Add the first product with its photos, sizes, colors and stock.<p><Link className="admin-primary" href="/admin/setup">Add first product</Link></p></td></tr>}</tbody></table></div></section>}
      {tab==="shipping"&&<section className="admin-panel"><div className="admin-panel-heading"><div><h2>Delivery rates</h2><p>Edit a price or deactivate an area. Checkout immediately uses active rates only.</p></div><Link className="admin-primary" href="/admin/setup">+ Add delivery area</Link></div><div className="admin-table-wrap"><table className="admin-table admin-shipping-table"><thead><tr><th>GOVERNORATE</th><th>CITY / AREA</th><th>DELIVERY PRICE (EGP)</th><th>ACTIVE AT CHECKOUT</th><th>ACTION</th></tr></thead><tbody>{rates.map(r=><tr key={r.id}><td>{r.governorate}</td><td>{r.city}</td><td><input className="admin-inline-input" type="number" min="0" step="1" aria-label={"Delivery price for "+r.city} value={shippingDrafts[r.id]?.price??String(r.price)} onChange={e=>setShippingDrafts(old=>({...old,[r.id]:{...old[r.id],price:e.target.value}}))}/></td><td><label className="admin-toggle"><input type="checkbox" checked={shippingDrafts[r.id]?.active??r.active} onChange={e=>setShippingDrafts(old=>({...old,[r.id]:{...old[r.id],active:e.target.checked}}))}/><span>{(shippingDrafts[r.id]?.active??r.active)?"Active":"Inactive"}</span></label></td><td><button className="admin-secondary" disabled={busy||!shippingDrafts[r.id]||!Number.isInteger(Number(shippingDrafts[r.id].price))||Number(shippingDrafts[r.id].price)<0} onClick={()=>void saveRate(r)}>Save rate</button></td></tr>)}{rates.length===0&&<tr><td colSpan={5} className="admin-empty">No delivery zones yet. Add governorate and city/area to enable checkout.</td></tr>}</tbody></table></div></section>}
      {tab==="categories"&&<section className="admin-panel"><div className="admin-panel-heading"><div><h2>Store categories</h2><p>Categories are retained when products are removed. Choose a category while creating or editing a product.</p></div><Link className="admin-primary" href="/admin/setup">+ Add category</Link></div><div className="admin-category-grid">{categories.map(category=>{const draft=categoryDrafts[category.id]||{slug:category.slug,nameEn:category.nameEn,nameAr:category.nameAr,imageUrl:category.imageUrl||""};const changed=JSON.stringify(draft)!==JSON.stringify({slug:category.slug,nameEn:category.nameEn,nameAr:category.nameAr,imageUrl:category.imageUrl||""});return <article key={category.id} className="admin-category-card"><span className="admin-category-slug">{category.slug}</span><label>English name<input value={draft.nameEn} onChange={e=>setCategoryDrafts(old=>({...old,[category.id]:{...draft,nameEn:e.target.value}}))}/></label><label>الاسم بالعربي<input dir="rtl" value={draft.nameAr} onChange={e=>setCategoryDrafts(old=>({...old,[category.id]:{...draft,nameAr:e.target.value}}))}/></label><label>URL slug<input value={draft.slug} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" onChange={e=>setCategoryDrafts(old=>({...old,[category.id]:{...draft,slug:e.target.value}}))}/></label><label>Category image URL<input type="url" value={draft.imageUrl} placeholder="https://.../hoodies-category.jpg" onChange={e=>setCategoryDrafts(old=>({...old,[category.id]:{...draft,imageUrl:e.target.value}}))}/></label>{draft.imageUrl.trim().startsWith("https://")&&<div className="admin-image-preview"><Image src={draft.imageUrl.trim()} alt={category.nameEn+" category preview"} width={180} height={180} unoptimized/><span>Storefront category image preview</span></div>}<small>{products.filter(p=>p.categoryId===category.id).length} product(s) assigned to this category</small><button className="admin-secondary admin-category-save" disabled={busy||!changed||!draft.nameEn.trim()||!draft.nameAr.trim()||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)} onClick={()=>void saveCategory(category)}>{busy?"Saving…":"Save category"}</button></article>})}{categories.length===0&&<p className="admin-empty">No categories have been created yet.</p>}</div></section>}
      {tab==="reviews"&&<section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>Customer reviews gallery</h2><p>Add customer review screenshots or photos. Active images appear in the Reviews section on the storefront.</p></div><span className="admin-result-count">{reviews.length} reviews</span></div>
        <form className="admin-review-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");setNotice("");try{await api("/api/admin/reviews",{method:"POST",body:JSON.stringify(reviewDraft)});setReviewDraft({imageUrl:"",customerName:"",caption:""});setNotice("Customer review added to the storefront.");await load(false);}catch(err){setError(err instanceof Error?err.message:"Could not add review.");}finally{setBusy(false);}}}>
          <label>Review image URL<input type="url" required placeholder="https://.../customer-review.jpg" value={reviewDraft.imageUrl} onChange={e=>setReviewDraft(v=>({...v,imageUrl:e.target.value}))}/></label>
          <label>Customer name (optional)<input value={reviewDraft.customerName} placeholder="Customer name" onChange={e=>setReviewDraft(v=>({...v,customerName:e.target.value}))}/></label>
          <label>Review caption (optional)<textarea rows={2} value={reviewDraft.caption} placeholder="Short customer feedback..." onChange={e=>setReviewDraft(v=>({...v,caption:e.target.value}))}/></label>
          {reviewDraft.imageUrl&&<div className="admin-review-preview"><Image src={reviewDraft.imageUrl || "/zero-image-placeholder.svg"} alt="Review preview" onError={e=>{e.currentTarget.style.opacity="0.25";}} width={900} height={1100} sizes="(max-width: 700px) 84vw, 34vw" /></div>}
          <button className="admin-primary" disabled={busy||!/^https:\/\/\S+$/i.test(reviewDraft.imageUrl.trim())}>+ Add customer review</button>
        </form>
        <div className="admin-review-grid">{reviews.map(review=><article className="admin-review-card" key={review.id}>
          <Image src={review.imageUrl || "/zero-image-placeholder.svg"} alt={review.customerName||"Customer review"}  width={900} height={1100} sizes="(max-width: 700px) 84vw, 34vw" />
          <div><strong>{review.customerName||"Customer review"}</strong>{review.caption&&<p>{review.caption}</p>}<small>Position: {review.position}</small></div>
          <label className="admin-toggle"><input type="checkbox" checked={review.active} onChange={async e=>{try{await api("/api/admin/reviews",{method:"PATCH",body:JSON.stringify({id:review.id,active:e.target.checked})});await load(false);}catch(err){setError(err instanceof Error?err.message:"Update failed.");}}}/><span>{review.active?"Visible on site":"Hidden"}</span></label>
          <button className="admin-secondary" onClick={async()=>{if(!window.confirm("Delete this customer review image?"))return;try{await api("/api/admin/reviews",{method:"DELETE",body:JSON.stringify({id:review.id})});setNotice("Review deleted.");await load(false);}catch(err){setError(err instanceof Error?err.message:"Delete failed.");}}}>Delete</button>
        </article>)}{reviews.length===0&&<p className="admin-empty">No customer reviews yet. Add the first review image above.</p>}</div>
      </section>}
      {tab==="bundles"&&<section className="admin-panel">
        <div className="admin-panel-heading"><div><h2>Bundle offers</h2><p>Create a bundle using one combined product image, one description and a single total price.</p></div><span className="admin-result-count">{bundles.length} bundles</span></div>
        <form className="admin-review-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");setNotice("");try{await api("/api/admin/bundles",{method:"POST",body:JSON.stringify({...bundleDraft,fixedItems:bundleDraft.productIds.map(productId=>({productId,variantId:bundleDraft.variantIds[productId]})),totalPrice:Number(bundleDraft.totalPrice),position:Number(bundleDraft.position)})});setBundleDraft({titleEn:"",titleAr:"",descriptionEn:"",descriptionAr:"",imageUrl:"",totalPrice:"",position:"0",productIds:[],variantIds:{}});setNotice("Bundle added to the storefront.");await load(false);}catch(err){setError(err instanceof Error?err.message:"Could not add bundle.");}finally{setBusy(false);}}}>
          <label>Bundle title (English)<input required value={bundleDraft.titleEn} onChange={e=>setBundleDraft(v=>({...v,titleEn:e.target.value}))} placeholder="2 T-Shirts Bundle"/></label>
          <label>اسم العرض بالعربي<input dir="rtl" value={bundleDraft.titleAr} onChange={e=>setBundleDraft(v=>({...v,titleAr:e.target.value}))} placeholder="عرض التيشيرتين"/></label>
          <label>Bundle description (English)<textarea rows={2} value={bundleDraft.descriptionEn} onChange={e=>setBundleDraft(v=>({...v,descriptionEn:e.target.value}))} placeholder="Choose any two everyday essentials."/></label>
          <label>وصف العرض بالعربي<textarea dir="rtl" rows={2} value={bundleDraft.descriptionAr} onChange={e=>setBundleDraft(v=>({...v,descriptionAr:e.target.value}))} placeholder="اختار أي تيشيرتين بسعر مميز."/></label>
          <fieldset className="admin-bundle-products"><legend>Fixed products in this bundle</legend><p>Select each product and lock its color. Customers will choose their size for every item when adding the bundle.</p><div className="admin-bundle-product-options">{products.filter(product=>product.active).map(product=><label key={product.id}><input type="checkbox" checked={bundleDraft.productIds.includes(product.id)} onChange={e=>setBundleDraft(v=>({...v,productIds:e.target.checked?[...v.productIds,product.id]:v.productIds.filter(id=>id!==product.id)}))}/><span>{product.nameEn}<small>{product.nameAr} · {money(product.price)}</small>{bundleDraft.productIds.includes(product.id)&&<select required value={bundleDraft.variantIds[product.id]||""} onChange={e=>setBundleDraft(v=>({...v,variantIds:{...v.variantIds,[product.id]:e.target.value}}))}><option value="">Fix color</option>{Array.from(new Map(product.variants.map(variant=>[variant.color,variant])).values()).map(variant=><option key={variant.id} value={variant.id}>{variant.color}</option>)}</select>}</span></label>)}</div></fieldset>
          <label>Combined bundle image URL<input type="url" required value={bundleDraft.imageUrl} onChange={e=>setBundleDraft(v=>({...v,imageUrl:e.target.value}))} placeholder="https://.../bundle.jpg"/></label>
          <label>Total bundle price (EGP)<input type="number" min="0" step="1" required value={bundleDraft.totalPrice} onChange={e=>setBundleDraft(v=>({...v,totalPrice:e.target.value}))} placeholder="750"/></label>
          <label>Display order<input type="number" step="1" value={bundleDraft.position} onChange={e=>setBundleDraft(v=>({...v,position:e.target.value}))}/></label>
          {bundleDraft.imageUrl&&<div className="admin-review-preview"><Image src={bundleDraft.imageUrl || "/zero-image-placeholder.svg"} alt="Bundle preview" width={900} height={1100} sizes="(max-width: 700px) 84vw, 34vw" /></div>}
          <button className="admin-primary" disabled={busy||!bundleDraft.titleEn.trim()||bundleDraft.productIds.length===0||bundleDraft.productIds.some(id=>!bundleDraft.variantIds[id])||!/^https:\/\/\S+$/i.test(bundleDraft.imageUrl.trim())||bundleDraft.totalPrice===""||!Number.isInteger(Number(bundleDraft.totalPrice))}>+ Add bundle</button>
        </form>
        <div className="admin-review-grid">{bundles.map(bundle=><article className="admin-review-card" key={bundle.id}>
          <Image src={bundle.imageUrl || "/zero-image-placeholder.svg"} alt={bundle.titleEn} width={900} height={1100} sizes="(max-width: 700px) 84vw, 34vw" />
          <div><strong>{bundle.titleEn}</strong><p>{bundle.descriptionEn}</p><strong>{money(bundle.totalPrice)}</strong><small>Fixed products: {(bundle.items||[]).map(item=>item.product?.nameEn).filter(Boolean).join(" · ")||"No products assigned"}</small><small>Display order: {bundle.position}</small><fieldset className="admin-bundle-products admin-bundle-products-existing"><legend>Included products</legend><div className="admin-bundle-product-options">{products.filter(product=>product.active).map(product=><label key={product.id}><input type="checkbox" checked={(bundleProductDrafts[bundle.id]||[]).includes(product.id)} onChange={e=>setBundleProductDrafts(old=>({...old,[bundle.id]:e.target.checked?[...(old[bundle.id]||[]),product.id]:(old[bundle.id]||[]).filter(id=>id!==product.id)}))}/><span>{product.nameEn}<small>{money(product.price)}</small>{(bundleProductDrafts[bundle.id]||[]).includes(product.id)&&<select value={bundleVariantDrafts[bundle.id]?.[product.id]||""} onChange={e=>setBundleVariantDrafts(old=>({...old,[bundle.id]:{...(old[bundle.id]||{}),[product.id]:e.target.value}}))}><option value="">Fix color</option>{Array.from(new Map(product.variants.map(variant=>[variant.color,variant])).values()).map(variant=><option key={variant.id} value={variant.id}>{variant.color}</option>)}</select>}</span></label>)}</div><button type="button" className="admin-secondary" disabled={busy||!(bundleProductDrafts[bundle.id]||[]).length||(bundleProductDrafts[bundle.id]||[]).some(productId=>!bundleVariantDrafts[bundle.id]?.[productId])||JSON.stringify([...(bundleProductDrafts[bundle.id]||[])].sort())===JSON.stringify((bundle.items||[]).map(item=>item.productId).sort())&&(bundle.items||[]).every(item=>bundleVariantDrafts[bundle.id]?.[item.productId]===item.variantId)} onClick={async()=>{setBusy(true);try{await api("/api/admin/bundles",{method:"PATCH",body:JSON.stringify({id:bundle.id,fixedItems:(bundleProductDrafts[bundle.id]||[]).map(productId=>({productId,variantId:bundleVariantDrafts[bundle.id]?.[productId]||""}))})});setNotice("Fixed products updated for this bundle.");await load(false);}catch(err){setError(err instanceof Error?err.message:"Could not update bundle products.");}finally{setBusy(false);}}}>Save included products</button></fieldset></div>
          <label className="admin-toggle"><input type="checkbox" checked={bundle.active} onChange={async e=>{try{await api("/api/admin/bundles",{method:"PATCH",body:JSON.stringify({id:bundle.id,active:e.target.checked})});await load(false);}catch(err){setError(err instanceof Error?err.message:"Update failed.");}}}/><span>{bundle.active?"Visible on site":"Hidden"}</span></label>
          <button className="admin-secondary" onClick={async()=>{if(!window.confirm("Delete this bundle?"))return;try{await api("/api/admin/bundles",{method:"DELETE",body:JSON.stringify({id:bundle.id})});setNotice("Bundle deleted.");await load(false);}catch(err){setError(err instanceof Error?err.message:"Delete failed.");}}}>Delete</button>
        </article>)}{bundles.length===0&&<p className="admin-empty">No bundles yet. Add your first bundle above.</p>}</div>
      </section>}
      <footer className="admin-footer"><span>ZERO CLOTHING · STORE OPERATIONS</span><span>PRODUCTS, INVENTORY & SHIPPING ARE DATABASE-DRIVEN</span></footer>
    </section>
  </main>;
}
