import { h, raw, nl2br } from '../lib/html.js';
import {
  money, int, listOr, parseSpecs, formatText, normalizePhone, waLink, productUrl, categoryUrl, imageUrl, stockState,
  deliveryFeeFor, paymentMethods, isCutout, paymentLabel, payhereReady, orderWhatsappText, DISTRICTS, PAYMENT_STATUSES, randomHex, safeEqual,
} from '../lib/util.js';
import { activeCategories, attachImages, findProductBySlug } from '../lib/queries.js';
import { page, productCard, departuresBoard, icon, productImg } from '../views/layout.js';
import { payhereFields, payhereCheckoutUrl, payhereVerify, payhereAmount } from '../lib/payhere.js';

const VISIBLE = 'p.is_active = 1 AND (c.id IS NULL OR c.is_active = 1)';

export async function notFound(ctx) {
  const cats = await activeCategories(ctx.db);
  return ctx.html(page(ctx, { title: 'Page not found', cats, noindex: true }, h`
<main id="main" class="wrap page-narrow">
  <h1 class="page-title">We couldn’t find that page</h1>
  <p class="lede">The link may be old, or the item may no longer be listed.</p>
  <p><a class="btn btn-primary" href="/shop">Browse all models</a></p>
</main>`), 404);
}

/* ---------- Home ---------- */
export async function home(ctx) {
  const s = ctx.settings;
  const { results } = await ctx.db.prepare(`SELECT p.* FROM products p LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${VISIBLE} ORDER BY p.is_featured DESC, p.sort_order, p.id`).all();
  const all = await attachImages(ctx.db, results);
  const featured = all.filter((p) => Number(p.is_featured) === 1);
  const show = (featured.length ? featured : all).slice(0, 4);
  const board = (featured.length ? featured : all).slice(0, 6);
  const grid = all.slice(0, 8);
  const cats = await activeCategories(ctx.db);
  const emptyCat = cats.find((c) => Number(c.product_count) === 0);
  const methods = paymentMethods(s);
  const jsonld = { '@context': 'https://schema.org', '@type': 'Store', name: s.store_name, url: ctx.abs('/'), email: s.email, telephone: s.whatsapp, areaServed: 'LK', currenciesAccepted: 'LKR' };

  const slides = show.map((p) => ({
    id: p.id, name: p.name, brand: p.brand, code: p.short_code || '', price: money(p.price), url: productUrl(p),
    img: imageUrl(p.image), cut: isCutout(p.image), spec: [p.scale && `${p.scale} scale`, p.size].filter(Boolean).join(', '),
    out: Number(p.stock) <= 0,
  }));
  const first = slides[0];
  const titleLen = String(s.hero_title).length;
  const fee = int(s.delivery_fee);
  const free = int(s.free_delivery_over);
  const detailPhoto = all.find((p) => p.images.some((i) => i === 'seed-emirates-a380-2.jpg')) ? 'seed-emirates-a380-2.jpg' : (all.find((p) => p.images[1])?.images[1] || null);
  const standPhoto = all.find((p) => p.images.some((i) => i === 'seed-srilankan-a320-1.jpg')) ? 'seed-srilankan-a320-1.jpg' : null;

  return ctx.html(page(ctx, { canonical: ctx.abs('/'), jsonld, bodyClass: 'home', cats, preload: first?.img }, h`
<main id="main">
  <section class="hero" data-hero>
    <div class="hero-sky" aria-hidden="true"><span class="cloud c1"></span><span class="cloud c2"></span><span class="cloud c3"></span></div>
    <div class="wrap hero-inner">
      <div class="hero-copy">
        <h1 class="${titleLen > 44 ? 'h1-long' : ''}">${s.hero_title}</h1>
        <p class="hero-lede">${s.hero_text}</p>
        <div class="hero-actions">
          <a class="btn btn-light btn-lg" href="/shop"><span>Shop<span class="hide-sm"> the collection</span></span>${icon('arrow')}</a>
          <a class="btn btn-glass btn-lg" href="${waLink(s, `Hi ${s.store_name}, I’d like to order a model.`)}" target="_blank" rel="noopener">${icon('chat')}<span><span class="hide-sm">Order on </span>WhatsApp</span></a>
        </div>
        <ul class="hero-facts" aria-label="Why order from ${s.store_name}">
          <li>${icon('truck')} Islandwide delivery</li>
          ${methods.cod ? h`<li>${icon('cash')} Cash on delivery</li>` : ''}
          <li>${icon('cube')} Die-cast metal</li>
        </ul>
      </div>
      ${first ? h`
      <div class="showcase" data-showcase>
        <span class="showcase-code" data-sc-code aria-hidden="true">${first.code}</span>
        <span class="showcase-glow" aria-hidden="true"></span>
        <a class="showcase-plane ${first.cut ? 'is-cutout' : 'is-photo'}" href="${first.url}" data-sc-link aria-label="${first.name}">
          <img src="${first.img}" alt="${first.name}" fetchpriority="high" decoding="async" width="1400" height="600" data-sc-img>
        </a>
        <div class="showcase-card">
          <div>
            <p class="sc-brand" data-sc-brand>${first.brand}</p>
            <p class="sc-name"><a href="${first.url}" data-sc-name>${first.name}</a></p>
            <p class="sc-spec" data-sc-spec>${first.spec}</p>
          </div>
          <div class="sc-foot">
            <span class="sc-price" data-sc-price>${first.price}</span>
            <button class="btn btn-ink btn-sm" type="button" data-add-to-cart="${first.id}" data-name="${first.name}" data-sc-add${first.out ? raw(' disabled') : ''}>${first.out ? 'Sold out' : 'Add to cart'}</button>
          </div>
        </div>
      </div>` : ''}
    </div>
    ${slides.length > 1 ? h`
    <div class="wrap">
      <div class="sc-tabs" role="group" aria-label="Choose a model to preview">
        ${slides.map((sl, i) => h`<button type="button" class="sc-tab" data-sc-index="${i}" aria-pressed="${i === 0 ? 'true' : 'false'}">
          <span class="sc-thumb"><img src="${sl.img}" alt="" loading="lazy" width="120" height="60"></span>
          <span class="sc-tab-text"><strong>${sl.code || sl.name}</strong><small>${sl.brand || sl.price}</small></span>
          <span class="sc-progress" aria-hidden="true"></span>
        </button>`)}
      </div>
    </div>
    <script type="application/json" id="showcase-data">${raw(JSON.stringify(slides).replace(/</g, '\\u003c'))}</script>` : ''}
  </section>

  <section class="section" aria-labelledby="models-heading">
    <div class="wrap">
      <div class="section-head" data-reveal>
        <div>
          <h2 id="models-heading">The collection</h2>
          <p class="section-sub">${all.length} ${all.length === 1 ? 'model' : 'models'} ready to ship, each ${s.delivery_time} from your door.</p>
        </div>
        <a class="btn btn-soft" href="/shop">View all ${icon('arrow')}</a>
      </div>
      ${grid.length
        ? h`<div class="product-grid">${grid.map((p) => productCard(p, s))}</div>`
        : h`<p class="empty">New models are being added. Message us on WhatsApp to ask what’s arriving next.</p>`}
    </div>
  </section>

  <section class="section section-tint" aria-labelledby="why-heading">
    <div class="wrap">
      <div class="section-head" data-reveal>
        <div>
          <h2 id="why-heading">Made to sit on your desk</h2>
          <p class="section-sub">Small enough for a shelf, detailed enough to start a collection.</p>
        </div>
      </div>
      <div class="bento">
        ${board.length ? h`<div class="tile tile-board" data-reveal>
          <div class="tile-text">
            <h3>Live departures</h3>
            <p>Every model on the board is in stock right now, at today’s price. Tap one to see it.</p>
          </div>
          ${departuresBoard(board, s)}
        </div>` : ''}
        ${detailPhoto ? h`<div class="tile tile-photo" data-reveal>
          <img src="${imageUrl(detailPhoto)}" alt="" loading="lazy" width="960" height="960">
          <div class="tile-text">
            <h3>Die-cast, not plastic</h3>
            <p>A heavy metal body with the airline’s livery printed on. 16 cm long at 1:400 scale.</p>
          </div>
        </div>` : ''}
        <div class="tile tile-stand" data-reveal>
          ${standPhoto ? h`<img src="${imageUrl(standPhoto)}" alt="" loading="lazy" width="526" height="526">` : ''}
          <div class="tile-text">
            <h3>Stand included</h3>
            <p>Every model comes with its own clear display stand.</p>
          </div>
        </div>
        <div class="tile tile-delivery" data-reveal>
          <span class="tile-icon">${icon('truck')}</span>
          <div class="tile-text">
            <h3>All 25 districts</h3>
            <p>Delivered in ${s.delivery_time}. ${fee > 0 ? `Delivery ${money(fee)}${free > 0 ? `, free over ${money(free)}` : ''}.` : 'Free delivery.'}</p>
          </div>
        </div>
        <div class="tile tile-pay" data-reveal>
          <div class="tile-text">
            <h3>Pay the way you like</h3>
            <p>Order on the site or straight on WhatsApp.</p>
          </div>
          <ul class="pay-chips">
            ${Object.values(methods).map(([label]) => h`<li>${icon('check')} ${label}</li>`)}
            <li>${icon('chat')} WhatsApp orders</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <section class="section" aria-labelledby="how-heading">
    <div class="wrap">
      <div class="section-head" data-reveal><div><h2 id="how-heading">Order in three steps</h2></div></div>
      <ol class="steps" data-reveal>
        <li><span class="step-n">1</span><h3>Pick your models</h3><p>Add them to your cart. Every price includes the display stand.</p></li>
        <li><span class="step-n">2</span><h3>Tell us where to deliver</h3><p>Choose ${listOr(Object.values(methods).map((m) => m[0].toLowerCase())) || 'how to pay'} at checkout.</p></li>
        <li><span class="step-n">3</span><h3>Confirm on WhatsApp</h3><p>Send us your order number and we’ll dispatch it. It arrives in ${s.delivery_time}.</p></li>
      </ol>
    </div>
  </section>

  ${emptyCat ? h`
  <section class="section section-flush" aria-labelledby="soon-heading">
    <div class="wrap">
      <div class="teaser" data-reveal>
        <div class="teaser-text">
          <h2 id="soon-heading">${emptyCat.name} are on the way</h2>
          <p>We’re adding a new range soon. Tell us which model you want and we’ll message you when it lands.</p>
          <div class="hero-actions">
            <a class="btn btn-light btn-lg" href="${waLink(s, `Hi ${s.store_name}, I’m looking for ${emptyCat.name.toLowerCase()}: `)}" target="_blank" rel="noopener">${icon('chat')} Request a model</a>
            <a class="btn btn-glass btn-lg" href="${categoryUrl(emptyCat)}">See what’s coming</a>
          </div>
        </div>
        <span class="teaser-road" aria-hidden="true"></span>
      </div>
    </div>
  </section>` : ''}
</main>`));
}

/* ---------- Shop ---------- */
export async function shop(ctx) {
  const s = ctx.settings;
  const catSlug = ctx.params.cat || '';
  const q = ctx.q('q').slice(0, 60);
  const sort = ctx.q('sort', 'featured');
  let category = null;
  if (catSlug) {
    category = await ctx.db.prepare('SELECT * FROM categories WHERE slug = ? AND is_active = 1').bind(catSlug).first();
    if (!category) return notFound(ctx);
  }
  const where = [VISIBLE];
  const args = [];
  if (category) { where.push('p.category_id = ?'); args.push(category.id); }
  if (q) {
    where.push('(p.name LIKE ? OR p.brand LIKE ? OR p.short_code LIKE ? OR p.description LIKE ?)');
    const like = `%${q}%`;
    args.push(like, like, like, like);
  }
  const order = { 'price-asc': 'p.price ASC, p.id', 'price-desc': 'p.price DESC, p.id', newest: 'p.created_at DESC, p.id DESC' }[sort] || 'p.is_featured DESC, p.sort_order, p.id';
  const { results } = await ctx.db.prepare(`SELECT p.* FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${where.join(' AND ')} ORDER BY ${order}`).bind(...args).all();
  const products = await attachImages(ctx.db, results);
  const cats = await activeCategories(ctx.db);
  const title = category ? category.name : 'All models';
  const base = category ? categoryUrl(category) : '/shop';
  const opt = (v, l) => h`<option value="${v}"${sort === v ? raw(' selected') : ''}>${l}</option>`;
  const catLower = category ? category.name.toLowerCase() : 'a model';

  let content;
  if (products.length) {
    content = h`<p class="result-count">${products.length} ${products.length === 1 ? 'model' : 'models'}${q ? ` matching “${q}”` : ''}</p>
    <div class="product-grid">${products.map((p) => productCard(p, s))}</div>`;
  } else if (q) {
    content = h`<div class="empty">
      <h2>No models match “${q}”</h2>
      <p>Try a shorter search, like an aircraft type or airline name. Or ask us on WhatsApp — we may be able to get it.</p>
      <p><a class="btn btn-ghost" href="${base}">Clear search</a>
         <a class="btn btn-primary" href="${waLink(s, `Hi ${s.store_name}, do you have “${q}”?`)}" target="_blank" rel="noopener">Ask on WhatsApp</a></p>
    </div>`;
  } else {
    content = h`<div class="empty">
      <h2>${category ? `${category.name} are on the way` : 'New models are on the way'}</h2>
      <p>We’re adding this range soon. Tell us which model you’re after and we’ll let you know when it lands.</p>
      <p><a class="btn btn-primary" href="${waLink(s, `Hi ${s.store_name}, I’m looking for ${catLower}: `)}" target="_blank" rel="noopener">${icon('chat')} Request a model on WhatsApp</a>
         <a class="btn btn-ghost" href="/shop">See available models</a></p>
    </div>`;
  }

  return ctx.html(page(ctx, { title, description: category?.description || s.tagline, canonical: ctx.abs(base), cats }, h`
<main id="main" class="wrap shop">
  <div class="shop-head">
    <div>
      <h1 class="page-title">${title}</h1>
      ${category && category.description && products.length ? h`<p class="lede">${category.description}</p>` : ''}
    </div>
    <form class="shop-tools" method="get" action="${base}" role="search">
      <label class="visually-hidden" for="q">Search models</label>
      <input id="q" type="search" name="q" value="${q}" placeholder="Search A380, Emirates…">
      <label class="visually-hidden" for="sort">Sort by</label>
      <select id="sort" name="sort" data-autosubmit>
        ${opt('featured', 'Featured first')}${opt('price-asc', 'Price: low to high')}${opt('price-desc', 'Price: high to low')}${opt('newest', 'Newest')}
      </select>
      <button class="btn btn-ghost" type="submit">Search</button>
    </form>
  </div>
  ${content}
</main>`));
}

/* ---------- Product ---------- */
export async function product(ctx) {
  const s = ctx.settings;
  const p = await findProductBySlug(ctx.db, ctx.params.slug);
  if (!p) return notFound(ctx);
  const state = stockState(p, s);
  const specs = parseSpecs(p.specs);
  const descText = String(p.description).replace(/\s+/g, ' ').trim();
  const { results: rel } = await ctx.db.prepare(`SELECT p.* FROM products p LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${VISIBLE} AND p.id != ? AND (p.category_id = ? OR ? IS NULL) ORDER BY p.is_featured DESC, p.sort_order LIMIT 4`)
    .bind(p.id, p.category_id, p.category_id).all();
  const related = await attachImages(ctx.db, rel);
  const cats = await activeCategories(ctx.db);
  const fee = int(s.delivery_fee);
  const free = int(s.free_delivery_over);
  const canonical = ctx.abs(productUrl(p));
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name,
    image: p.images.map((i) => ctx.abs(imageUrl(i))), description: descText,
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    offers: { '@type': 'Offer', priceCurrency: 'LKR', price: String(p.price), url: canonical,
      availability: state.key === 'out' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' },
  };
  const enquiry = `Hi ${s.store_name}, I’m interested in the ${p.name} (${money(p.price)}). Is it available?`;

  return ctx.html(page(ctx, { title: p.name, description: descText, image: p.image ? ctx.abs(imageUrl(p.image)) : null, canonical, type: 'product', jsonld, cats, bodyClass: 'page-product' }, h`
<main id="main" class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb">
    <a href="/shop">All models</a>
    ${p.category_slug ? h`<span aria-hidden="true">/</span> <a href="/shop/${p.category_slug}">${p.category_name}</a>` : ''}
  </nav>
  <div class="pdp">
    <div class="gallery" data-gallery>
      <div class="gallery-main ${isCutout(p.image) ? 'is-cutout' : 'is-photo'}" data-gallery-frame><img src="${imageUrl(p.image)}" alt="${p.name}" width="1200" height="900" fetchpriority="high" data-gallery-main></div>
      ${p.images.length > 1 ? h`<div class="gallery-thumbs" role="group" aria-label="Product photos">
        ${p.images.map((img, i) => h`<button type="button" class="thumb ${isCutout(img) ? 'is-cutout' : 'is-photo'}" data-src="${imageUrl(img)}" data-cut="${isCutout(img) ? '1' : '0'}" aria-label="Show photo ${i + 1} of ${p.images.length}" aria-pressed="${i === 0 ? 'true' : 'false'}">
          <img src="${imageUrl(img)}" alt="" loading="lazy" width="120" height="120"></button>`)}
      </div>` : ''}
    </div>
    <div class="pdp-info">
      <p class="pcard-chips">${p.brand ? h`<span class="chip">${p.brand}</span>` : ''}${p.scale ? h`<span class="chip">${p.scale} scale</span>` : ''}${p.size ? h`<span class="chip">${p.size}</span>` : ''}</p>
      <h1 class="pdp-title">${p.name}</h1>
      <p class="pdp-price">${Number(p.compare_price) > Number(p.price) ? h`<s>${money(p.compare_price)}</s>` : ''} ${money(p.price)}</p>
      <p class="stock stock-${state.key}">${state.label}</p>
      ${state.key !== 'out' ? h`
      <div class="buy-row">
        <div class="qty" data-qty>
          <button type="button" data-qty-step="-1" aria-label="Decrease quantity">−</button>
          <label class="visually-hidden" for="qty">Quantity</label>
          <input id="qty" type="number" inputmode="numeric" min="1" max="${Math.min(20, Number(p.stock))}" value="1">
          <button type="button" data-qty-step="1" aria-label="Increase quantity">+</button>
        </div>
        <button class="btn btn-primary btn-lg" type="button" data-add-to-cart="${p.id}" data-name="${p.name}" data-qty-input="#qty">Add to cart</button>
      </div>
      <a class="btn btn-wa btn-block" href="${waLink(s, enquiry)}" target="_blank" rel="noopener">${icon('chat')} Order or ask on WhatsApp</a>` : h`
      <a class="btn btn-primary btn-block" href="${waLink(s, `Hi ${s.store_name}, please let me know when the ${p.name} is back in stock.`)}" target="_blank" rel="noopener">${icon('chat')} Tell me when it’s back</a>`}
      <p class="pdp-delivery">${icon('truck')} Islandwide delivery in ${s.delivery_time}.
        ${fee > 0 ? `Delivery ${money(fee)}${free > 0 ? `, free on orders over ${money(free)}` : ''}.` : 'Free delivery.'}</p>
      ${specs.length ? h`<h2 class="pdp-sub">Specifications</h2>
      <dl class="specs">${specs.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>` : ''}
      ${String(p.description).trim() ? h`<h2 class="pdp-sub">About this model</h2><div class="prose">${formatText(p.description)}</div>` : ''}
    </div>
  </div>
  ${related.length ? h`<section class="section related" aria-labelledby="related-heading">
    <h2 id="related-heading">More models</h2>
    <div class="product-grid">${related.map((r) => productCard(r, s))}</div>
  </section>` : ''}
</main>`));
}

/* ---------- Cart ---------- */
export async function cart(ctx) {
  const cats = await activeCategories(ctx.db);
  return ctx.html(page(ctx, { title: 'Your cart', bodyClass: 'page-cart', cats, noindex: true }, h`
<main id="main" class="wrap cart-page">
  <h1 class="page-title">Your cart</h1>
  <div class="cart-layout" data-cart-page>
    <div class="cart-items" data-cart-items><p class="loading">Loading your cart…</p></div>
    <aside class="summary" data-cart-summary hidden>
      <h2>Order summary</h2>
      <dl class="totals">
        <div><dt>Subtotal</dt><dd data-subtotal>—</dd></div>
        <div><dt>Delivery</dt><dd data-delivery>—</dd></div>
        <div class="grand"><dt>Total</dt><dd data-total>—</dd></div>
      </dl>
      <p class="summary-note" data-free-note hidden></p>
      <a class="btn btn-primary btn-lg btn-block" href="/checkout">Continue to checkout</a>
      <p class="summary-note">Islandwide delivery in ${ctx.settings.delivery_time}.</p>
    </aside>
  </div>
  <template id="cart-empty">
    <div class="empty">
      <h2>Your cart is empty</h2>
      <p>Pick a model from the collection and it’ll show up here.</p>
      <p><a class="btn btn-primary" href="/shop">Browse models</a></p>
    </div>
  </template>
</main>`));
}

export async function apiCart(ctx) {
  const ids = [...new Set(ctx.q('ids').split(',').map((x) => parseInt(x, 10)).filter((n) => n > 0))].slice(0, 50);
  let items = [];
  if (ids.length) {
    const { results } = await ctx.db.prepare(`SELECT p.id, p.name, p.slug, p.price, p.stock, p.scale, p.size
      FROM products p LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id IN (${ids.map(() => '?').join(',')}) AND ${VISIBLE}`).bind(...ids).all();
    items = (await attachImages(ctx.db, results)).map((r) => ({
      id: r.id, name: r.name, price: r.price, stock: r.stock,
      spec: [r.scale, r.size].filter(Boolean).join(' scale, '),
      image: imageUrl(r.image), url: productUrl(r),
    }));
  }
  const s = ctx.settings;
  return ctx.json({ items, delivery_fee: Math.max(0, int(s.delivery_fee)), free_delivery_over: Math.max(0, int(s.free_delivery_over)) });
}

/* ---------- Checkout ---------- */
export async function checkout(ctx) {
  const s = ctx.settings;
  let methods = paymentMethods(s);
  if (!Object.keys(methods).length) methods = { whatsapp: ['Arrange payment on WhatsApp', 'We’ll confirm how to pay when you message us your order.'] };
  const errors = {};
  const old = { name: '', phone: '', email: '', address: '', city: '', district: '', notes: '', payment: Object.keys(methods)[0] };

  if (ctx.req.method === 'POST') {
    await ctx.parseForm();
    for (const k of Object.keys(old)) old[k] = ctx.f(k);
    if (!methods[old.payment]) old.payment = Object.keys(methods)[0];
    if (!ctx.verifyCsrf()) errors.form = 'This page was open too long and your session expired. Please check your details and place the order again.';
    if (ctx.f('website') !== '') errors.form = 'We couldn’t place this order. Please try again, or order on WhatsApp.';

    // Only ids and quantities come from the browser; prices come from the database.
    const lines = new Map();
    try {
      const cartIn = JSON.parse(ctx.fRaw('cart') || '[]');
      if (Array.isArray(cartIn)) for (const row of cartIn) {
        const id = parseInt(row?.id, 10), qty = parseInt(row?.qty, 10);
        if (id > 0 && qty > 0) lines.set(id, Math.min(20, (lines.get(id) || 0) + qty));
      }
    } catch { /* empty cart */ }
    const entries = [...lines.entries()].slice(0, 30);

    const name = old.name.replace(/\s+/g, ' ').slice(0, 80);
    const phone = normalizePhone(old.phone);
    const email = old.email.slice(0, 120);
    const address = old.address.slice(0, 300);
    const city = old.city.slice(0, 60);
    const notes = old.notes.slice(0, 500);
    if (name.length < 2) errors.name = 'Enter your full name.';
    if (!phone) errors.phone = 'Enter a Sri Lankan mobile number, like 077 123 4567.';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address, or leave it blank.';
    if (old.payment === 'card' && !email) errors.email = 'Card payments need an email address for your receipt.';
    if (address.length < 5) errors.address = 'Enter your street address, including house number.';
    if (city.length < 2) errors.city = 'Enter your city or town.';
    if (!DISTRICTS.includes(old.district)) errors.district = 'Choose your district.';

    const products = new Map();
    let subtotal = 0;
    if (!entries.length) {
      errors.cart = 'Your cart is empty. Add a model before checking out.';
    } else {
      const ids = entries.map(([id]) => id);
      const { results } = await ctx.db.prepare(`SELECT p.* FROM products p LEFT JOIN categories c ON c.id = p.category_id
        WHERE p.id IN (${ids.map(() => '?').join(',')}) AND ${VISIBLE}`).bind(...ids).all();
      for (const r of results) products.set(r.id, r);
      for (const [id, qty] of entries) {
        const p = products.get(id);
        if (!p) { errors.cart = 'An item in your cart is no longer available. Review your cart and try again.'; continue; }
        if (p.stock < qty) {
          errors.cart = p.stock > 0
            ? `Only ${p.stock} of the ${p.name} left. Lower the quantity in your cart and try again.`
            : `The ${p.name} has just sold out. Remove it from your cart to continue.`;
        }
        subtotal += p.price * qty;
      }
    }

    if (!Object.keys(errors).length) {
      const fee = deliveryFeeFor(subtotal, s);
      const key = randomHex(16);
      const stmts = [
        ctx.db.prepare(`INSERT INTO orders (access_key, customer_name, phone, email, address, city, district, notes, subtotal, delivery_fee, total, payment_method)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(key, name, phone, email, address, city, old.district, notes, subtotal, fee, subtotal + fee, old.payment),
        ctx.db.prepare("UPDATE orders SET ref = 'CV' || (1000 + id) WHERE access_key = ?").bind(key),
      ];
      for (const [id, qty] of entries) {
        const p = products.get(id);
        stmts.push(ctx.db.prepare('INSERT INTO order_items (order_id, product_id, name, price, qty) VALUES ((SELECT id FROM orders WHERE access_key = ?), ?, ?, ?, ?)')
          .bind(key, id, p.name, p.price, qty));
        // The CHECK (stock >= 0) constraint aborts the whole batch if stock ran out meanwhile.
        stmts.push(ctx.db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').bind(qty, id));
      }
      try {
        await ctx.db.batch(stmts);
        const order = await ctx.db.prepare('SELECT ref FROM orders WHERE access_key = ?').bind(key).first();
        if (old.payment === 'card') return ctx.redirect(`/pay/${order.ref}?key=${key}`);
        return ctx.redirect(`/order/${order.ref}?key=${key}&new=1`);
      } catch (e) {
        console.error('Checkout failed', e);
        errors.cart = 'Stock changed while you were checking out. Review your cart and try again.';
      }
    }
  }

  const fe = (k) => (errors[k] ? h`<p class="field-error" id="err-${k}">${errors[k]}</p>` : '');
  const inv = (k) => (errors[k] ? raw(` aria-invalid="true" aria-describedby="err-${k}"`) : '');
  const hasFieldErrors = Object.keys(errors).some((k) => k !== 'form' && k !== 'cart');
  const cats = await activeCategories(ctx.db);

  return ctx.html(page(ctx, { title: 'Checkout', bodyClass: 'page-checkout', cats, noindex: true }, h`
<main id="main" class="wrap checkout-page">
  <h1 class="page-title">Checkout</h1>
  ${Object.keys(errors).length ? h`<div class="alert alert-error" role="alert" tabindex="-1" data-focus>
    <p><strong>We couldn’t place your order yet.</strong></p>
    <ul>
      ${['form', 'cart'].filter((k) => errors[k]).map((k) => h`<li>${errors[k]}</li>`)}
      ${hasFieldErrors ? h`<li>Check the highlighted fields below.</li>` : ''}
    </ul>
  </div>` : ''}
  <form class="checkout-layout" method="post" action="/checkout" data-checkout novalidate>
    <input type="hidden" name="csrf" value="${ctx.csrfToken()}">
    <input type="hidden" name="cart" value="" data-cart-field>
    <div class="hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="checkout-form">
      <fieldset>
        <legend>Delivery details</legend>
        <div class="field">
          <label for="name">Full name</label>
          <input id="name" name="name" autocomplete="name" required value="${old.name}"${inv('name')}>
          ${fe('name')}
        </div>
        <div class="field-row">
          <div class="field">
            <label for="phone">Mobile number</label>
            <input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="07X XXX XXXX" required value="${old.phone}"${inv('phone')}>
            <p class="hint">We’ll use this for WhatsApp updates and the courier.</p>
            ${fe('phone')}
          </div>
          <div class="field">
            <label for="email">Email <span class="optional" data-email-optional>(optional)</span></label>
            <input id="email" name="email" type="email" autocomplete="email" value="${old.email}"${inv('email')}>
            ${fe('email')}
          </div>
        </div>
        <div class="field">
          <label for="address">Address</label>
          <textarea id="address" name="address" rows="2" autocomplete="street-address" required${inv('address')}>${old.address}</textarea>
          ${fe('address')}
        </div>
        <div class="field-row">
          <div class="field">
            <label for="city">City or town</label>
            <input id="city" name="city" autocomplete="address-level2" required value="${old.city}"${inv('city')}>
            ${fe('city')}
          </div>
          <div class="field">
            <label for="district">District</label>
            <select id="district" name="district" required${inv('district')}>
              <option value="">Choose district</option>
              ${DISTRICTS.map((d) => h`<option${old.district === d ? raw(' selected') : ''}>${d}</option>`)}
            </select>
            ${fe('district')}
          </div>
        </div>
        <div class="field">
          <label for="notes">Order note <span class="optional">(optional)</span></label>
          <textarea id="notes" name="notes" rows="2" placeholder="Gift wrapping, delivery instructions, nearest landmark…">${old.notes}</textarea>
        </div>
      </fieldset>
      <fieldset class="pay-options">
        <legend>Payment</legend>
        ${Object.entries(methods).map(([k, [label, help]]) => h`<label class="pay-option">
          <input type="radio" name="payment" value="${k}"${old.payment === k ? raw(' checked') : ''} data-pay-method>
          <span class="pay-text"><strong>${label}</strong><span>${help}</span></span>
        </label>`)}
      </fieldset>
    </div>
    <aside class="summary" data-checkout-summary>
      <h2>Your order</h2>
      <ul class="summary-items" data-summary-items><li class="loading">Loading…</li></ul>
      <dl class="totals">
        <div><dt>Subtotal</dt><dd data-subtotal>—</dd></div>
        <div><dt>Delivery</dt><dd data-delivery>—</dd></div>
        <div class="grand"><dt>Total</dt><dd data-total>—</dd></div>
      </dl>
      <button class="btn btn-primary btn-lg btn-block" type="submit" data-submit-label>Place order</button>
      <p class="summary-note">After you place the order you’ll get an order number and a button to confirm it with us on WhatsApp.</p>
      <a class="text-link" href="/cart">Edit cart</a>
    </aside>
  </form>
</main>`), Object.keys(errors).length ? 422 : 200);
}

/* ---------- Order confirmation ---------- */
async function loadOrder(ctx) {
  const order = await ctx.db.prepare('SELECT * FROM orders WHERE ref = ?').bind(ctx.params.ref).first();
  if (!order || !safeEqual(order.access_key, ctx.q('key'))) return null;
  return order;
}

export async function orderPage(ctx) {
  const s = ctx.settings;
  const order = await loadOrder(ctx);
  if (!order) return notFound(ctx);
  const { results: items } = await ctx.db.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(order.id).all();
  const isNew = ctx.q('new') === '1' || ctx.q('paid') === '1';
  const card = order.payment_method === 'card';
  const paid = order.payment_status === 'paid';
  const cancelled = order.status === 'cancelled';
  const waText = orderWhatsappText(order, items, s);
  const cats = await activeCategories(ctx.db);
  const ref = order.ref;

  let heading;
  if (cancelled) heading = h`<h1 class="page-title">Order ${ref} was cancelled</h1><p class="lede">If this is a mistake, message us on WhatsApp and we’ll sort it out.</p>`;
  else if (card && ctx.q('cancelled') === '1' && !paid) heading = h`<h1 class="page-title">Your card payment wasn’t completed</h1><p class="lede">Order ${ref} is saved. You can try the payment again, or message us on WhatsApp to pay another way.</p>`;
  else if (card && paid) heading = h`<h1 class="page-title">Payment received. Thank you!</h1><p class="lede">Order <strong>${ref}</strong> is paid and we’re getting it ready. We’ll message you on WhatsApp when it ships.</p>`;
  else if (card && ctx.q('paid') === '1') heading = h`<h1 class="page-title">Thanks! We’re confirming your payment</h1><p class="lede">PayHere is sending us the result for order <strong>${ref}</strong>. This usually takes a few seconds — refresh this page to see the update.</p>`;
  else heading = h`<h1 class="page-title">Order ${ref} is placed</h1><p class="lede">Send it to us on WhatsApp so we can confirm and dispatch it. Keep this page — it has your order details.</p>`;

  let payInfo = '';
  if (order.payment_method === 'cod') payInfo = h`<p>Pay ${money(order.total)} in cash to the courier when your order arrives.</p>`;
  else if (order.payment_method === 'bank' && !paid) payInfo = h`<p>Transfer ${money(order.total)} to the account below, using <strong>${ref}</strong> as the reference. Then send us the payment slip on WhatsApp.</p><div class="bank">${nl2br(s.bank_details)}</div>`;
  else if (order.payment_method === 'whatsapp') payInfo = h`<p>We’ll confirm how to pay when you message us your order.</p>`;

  return ctx.html(page(ctx, { title: `Order ${ref}`, bodyClass: 'page-order', cats, noindex: true }, h`
<main id="main" class="wrap order-page"${isNew ? raw(' data-clear-cart') : ''}>
  <div class="order-hero">
    ${heading}
    <div class="order-actions">
      ${!cancelled && card && !paid && payhereReady(s) ? h`<a class="btn btn-primary btn-lg" href="/pay/${ref}?key=${order.access_key}">Pay ${money(order.total)} by card</a>` : ''}
      <a class="btn ${card ? 'btn-ghost' : 'btn-wa'} btn-lg" href="${waLink(s, waText)}" target="_blank" rel="noopener">${icon('chat')} ${card ? 'Message us on WhatsApp' : 'Confirm order on WhatsApp'}</a>
    </div>
  </div>
  <div class="order-grid">
    <section class="order-box" aria-labelledby="items-h">
      <h2 id="items-h">Items</h2>
      <ul class="summary-items">${items.map((it) => h`<li><span>${it.name} <span class="muted">× ${it.qty}</span></span><span>${money(it.price * it.qty)}</span></li>`)}</ul>
      <dl class="totals">
        <div><dt>Subtotal</dt><dd>${money(order.subtotal)}</dd></div>
        <div><dt>Delivery</dt><dd>${Number(order.delivery_fee) > 0 ? money(order.delivery_fee) : 'Free'}</dd></div>
        <div class="grand"><dt>Total</dt><dd>${money(order.total)}</dd></div>
      </dl>
    </section>
    <section class="order-box" aria-labelledby="pay-h">
      <h2 id="pay-h">Payment</h2>
      <p><strong>${paymentLabel(order.payment_method)}</strong> — ${PAYMENT_STATUSES[order.payment_status] || order.payment_status}</p>
      ${payInfo}
      <h2>Delivery to</h2>
      <p>${order.customer_name}<br>${nl2br(order.address)}<br>${order.city}, ${order.district}<br>${order.phone}</p>
      <p class="muted">Delivery takes ${s.delivery_time} after we confirm your order.</p>
    </section>
  </div>
  <p><a class="text-link" href="/shop">Continue shopping</a></p>
</main>`));
}

/* ---------- PayHere ---------- */
export async function pay(ctx) {
  const s = ctx.settings;
  const order = await loadOrder(ctx);
  if (!order) return notFound(ctx);
  const back = `/order/${order.ref}?key=${order.access_key}`;
  if (order.payment_status === 'paid' || order.status === 'cancelled' || !payhereReady(s)) return ctx.redirect(back);
  if (order.payment_method !== 'card') {
    await ctx.db.prepare("UPDATE orders SET payment_method = 'card', updated_at = datetime('now','+330 minutes') WHERE id = ?").bind(order.id).run();
  }
  const fields = payhereFields(ctx, order);
  return ctx.html(h`<!doctype html>
<html lang="en-LK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Redirecting to PayHere…</title><link rel="stylesheet" href="/assets/css/site.css"></head>
<body class="pay-redirect"><main class="wrap page-narrow">
  <h1 class="page-title">Taking you to PayHere</h1>
  <p class="lede">You’ll pay ${money(order.total)} for order ${order.ref} on PayHere’s secure page.</p>
  <form id="payhere" method="post" action="${payhereCheckoutUrl(s)}">
    ${Object.entries(fields).map(([k, v]) => h`<input type="hidden" name="${k}" value="${v}">`)}
    <button class="btn btn-primary btn-lg" type="submit">Continue to PayHere</button>
  </form>
  <p><a class="text-link" href="${back}">Back to your order</a></p>
</main><script>document.getElementById('payhere').submit();</script></body></html>`, 200, { 'Cache-Control': 'no-store' });
}

export async function payhereNotify(ctx) {
  const s = ctx.settings;
  await ctx.parseForm();
  const p = {};
  for (const k of ['merchant_id', 'order_id', 'payment_id', 'payhere_amount', 'payhere_currency', 'status_code', 'md5sig', 'method', 'status_message']) p[k] = ctx.f(k);
  if (!payhereVerify(s, p) || p.merchant_id !== s.payhere_merchant_id.trim()) {
    console.warn('PayHere notify: signature check failed for', p.order_id);
    return ctx.text('Invalid signature', 400);
  }
  const order = await ctx.db.prepare('SELECT * FROM orders WHERE ref = ?').bind(p.order_id).first();
  if (!order) return ctx.text('Unknown order', 404);
  if (p.payhere_currency !== 'LKR' || p.payhere_amount !== payhereAmount(order.total)) {
    console.warn('PayHere notify: amount mismatch for', order.ref);
    return ctx.text('Amount mismatch', 400);
  }
  const code = parseInt(p.status_code, 10);
  let paymentStatus = order.payment_status;
  if (code === 2) paymentStatus = 'paid';
  else if (code === -3) paymentStatus = 'refunded';
  else if (code === -1 || code === -2) paymentStatus = order.payment_status === 'paid' ? 'paid' : 'failed';
  const status = code === 2 && order.status === 'new' ? 'confirmed' : order.status;
  const stamp = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ');
  const note = `${order.admin_note}\n${stamp} PayHere: ${p.status_message || 'status ' + code}${p.method ? ` (${p.method})` : ''}${p.payment_id ? ` #${p.payment_id}` : ''}`.trim();
  await ctx.db.prepare("UPDATE orders SET payment_status = ?, status = ?, payment_ref = ?, admin_note = ?, updated_at = datetime('now','+330 minutes') WHERE id = ?")
    .bind(paymentStatus, status, p.payment_id, note, order.id).run();
  return ctx.text('OK');
}

/* ---------- Info pages ---------- */
export async function infoPage(ctx) {
  const s = ctx.settings;
  const pages = {
    about: [`About ${s.store_name}`, 'about_text'],
    shipping: ['Delivery', 'shipping_text'],
    returns: ['Returns and damaged items', 'returns_text'],
    contact: ['Contact us', null],
  };
  const entry = pages[ctx.params.page];
  if (!entry) return notFound(ctx);
  const [title, key] = entry;
  const cats = await activeCategories(ctx.db);
  const body = key ? h`<div class="prose">${formatText(s[key])}</div>` : h`
    <p class="lede">The quickest way to reach us is WhatsApp. We usually reply within a few hours.</p>
    <div class="contact-list">
      <a class="contact-item" href="${waLink(s, `Hi ${s.store_name}, `)}" target="_blank" rel="noopener">${icon('chat')}<span><strong>WhatsApp</strong><span>${s.phone_display}</span></span></a>
      ${s.email ? h`<a class="contact-item" href="mailto:${s.email}">${icon('mail')}<span><strong>Email</strong><span>${s.email}</span></span></a>` : ''}
    </div>
    <h2>Before you message</h2>
    <p>If it’s about an order, include your order number (it starts with CV) so we can find it quickly.</p>
    <p>Looking for a model we don’t list yet? Send us the airline and aircraft type, or the car make and scale, and we’ll check if we can get it.</p>`;
  return ctx.html(page(ctx, { title, canonical: ctx.abs(`/page/${ctx.params.page}`), description: key ? String(s[key]).slice(0, 160) : `Message ${s.store_name} on WhatsApp or email us.`, cats }, h`
<main id="main" class="wrap page-narrow"><h1 class="page-title">${title}</h1>${body}</main>`));
}

/* ---------- Sitemap ---------- */
export async function sitemap(ctx) {
  const urls = ['/', '/shop'];
  for (const c of await activeCategories(ctx.db)) urls.push(categoryUrl(c));
  const { results } = await ctx.db.prepare('SELECT slug FROM products WHERE is_active = 1').all();
  for (const p of results) urls.push(productUrl(p));
  for (const pg of ['about', 'shipping', 'returns', 'contact']) urls.push(`/page/${pg}`);
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map((u) => `  <url><loc>${h`${ctx.abs(u)}`}</loc></url>`).join('\n') + '\n</urlset>';
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}

/* ---------- Uploaded photos (stored in D1) ---------- */
export async function media(ctx) {
  const cache = caches.default;
  const cacheKey = new Request(ctx.url.origin + ctx.url.pathname);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  const row = await ctx.db.prepare('SELECT content_type, data FROM media WHERE key = ?').bind(ctx.params.key).first();
  if (!row) return new Response('Not found', { status: 404 });
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : Uint8Array.from(row.data);
  const res = new Response(bytes, { headers: { 'Content-Type': row.content_type, 'Cache-Control': 'public, max-age=31536000, immutable' } });
  ctx.exec.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
