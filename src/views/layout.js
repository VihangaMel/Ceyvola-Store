import { h, raw } from '../lib/html.js';
import { money, waLink, productUrl, categoryUrl, imageUrl, isCutout, stockState, paperFor } from '../lib/util.js';

const ICONS = {
  cart: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3 4h2.2l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L21 8H6.1"/><circle cx="9.5" cy="20" r="1.4" fill="currentColor"/><circle cx="17.5" cy="20" r="1.4" fill="currentColor"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.6 3.8a.5.5 0 0 1-.8-.4V16.1A2.5 2.5 0 0 1 4 13.5z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 8.5h8M8 11.5h5"/></svg>',
  mail: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  truck: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.2V16h-7z"/><circle cx="6.5" cy="17.5" r="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="17.5" r="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  cash: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.2V12l3.2 2.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
};
export const icon = (name) => raw(ICONS[name] || '');

// Bump this when CSS/JS change so browsers fetch the new files.
export const ASSET_V = '5';
export const asset = (p) => `${p}?v=${ASSET_V}`;

// Gemunu Libre (headings, names, prices) is drawn by Mooniak in Colombo and also covers Sinhala.
export const FONTS = 'https://fonts.googleapis.com/css2?family=Gemunu+Libre:wght@500..800&family=Hanken+Grotesk:wght@400..700&display=swap';

/** Admin still uses the original signage-style wordmark */
export const brandSign = (s, cls = '') => h`<span class="sign ${cls}">${String(s.store_name).toUpperCase()}</span>`;

const MARK = '<svg class="logo-mark" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"><defs><linearGradient id="lg-mark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3D6BF0"/><stop offset="1" stop-color="#0E1D5C"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lg-mark)"/><g transform="rotate(45 16 16)" fill="#fff"><rect x="14.6" y="5" width="2.8" height="22" rx="1.4"/><path d="M16 12.5 28 18.2v1.9l-12-3.1-12 3.1v-1.9z"/><path d="M16 23.2 20.6 26v1.3L16 26.2l-4.6 1.1V26z"/></g></svg>';
export const logo = (s) => h`<span class="logo">${raw(MARK)}<span class="logo-word">${s.store_name}</span></span>`;

export function page(ctx, { title = '', description, image, canonical, type = 'website', jsonld, bodyClass = '', cats = [], noindex = false, preload = '' }, body) {
  const s = ctx.settings;
  const fullTitle = title === '' ? `${s.store_name} — ${s.tagline}` : `${title} | ${s.store_name}`;
  const desc = String(description || s.hero_text).slice(0, 160);
  const img = image || ctx.abs('/uploads/products/seed-emirates-a380-1.jpg');
  const path = ctx.url.pathname;
  const cur = (href) => (path === href ? raw(' aria-current="page"') : '');
  const q = path.startsWith('/shop') ? ctx.q('q').slice(0, 60) : '';
  // While you're signed in to the admin, your own visits aren't counted.
  const own = !!ctx.cookies.cv_admin;
  return h`<!doctype html>
<html lang="en-LK">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${fullTitle}</title>
<meta name="description" content="${desc}">
${canonical ? h`<link rel="canonical" href="${canonical}">` : ''}
${noindex ? raw('<meta name="robots" content="noindex">') : ''}
<meta property="og:site_name" content="${s.store_name}">
<meta property="og:title" content="${fullTitle}">
<meta property="og:description" content="${desc}">
<meta property="og:type" content="${type}">
<meta property="og:image" content="${img}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#10264A">
${s.google_verify ? h`<meta name="google-site-verification" content="${s.google_verify}">` : ''}
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
${preload ? h`<link rel="preload" as="image" href="${preload}" fetchpriority="high">` : ''}
<link rel="stylesheet" href="${asset('/assets/css/site.css')}">
${s.ga_id && !own ? h`<script src="${asset('/assets/js/analytics.js')}" data-ga="${s.ga_id}" defer></script>` : ''}
<script src="${asset('/assets/js/site.js')}" defer></script>
${jsonld ? raw(`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`) : ''}
</head>
<body class="${bodyClass}"${own ? raw(' data-own-visit') : ''}>
<a class="skip-link" href="#main">Skip to content</a>
${s.announcement.trim() ? h`<div class="announce"><div class="wrap">${s.announcement}</div></div>` : ''}
<header class="site-header" data-header>
  <div class="wrap header-row">
    <a class="logo-link" href="/" aria-label="${s.store_name} home">${logo(s)}</a>
    <nav class="main-nav" id="main-nav" aria-label="Main">
      <a href="/shop"${cur('/shop')}>All Products</a>
      ${cats.map((c) => h`<a href="${categoryUrl(c)}"${cur(categoryUrl(c))}>${c.name}${Number(c.product_count) === 0 ? raw(' <span class="soon">Soon</span>') : ''}</a>`)}
      <a class="nav-extra" href="/page/shipping"${cur('/page/shipping')}>Delivery</a>
      <a class="nav-extra" href="/page/contact"${cur('/page/contact')}>Contact</a>
      <a class="nav-wa" href="${waLink(s, `Hi ${s.store_name}, `)}" target="_blank" rel="noopener">${icon('chat')} WhatsApp ${s.phone_display}</a>
    </nav>
    <form class="header-search" action="/shop" method="get" role="search">
      <label class="visually-hidden" for="site-q">Search products</label>
      ${icon('search')}
      <input id="site-q" type="search" name="q" value="${q}" placeholder="Search products" enterkeyhint="search">
    </form>
    <div class="header-actions">
      <a class="icon-btn search-link" href="/shop#q">${icon('search')}<span class="visually-hidden">Search products</span></a>
      <a class="cart-btn" href="/cart" data-open-cart${cur('/cart')}>
        ${icon('cart')}<span class="cart-label">Cart</span><span class="visually-hidden">,</span>
        <span class="cart-count" data-cart-count>0</span><span class="visually-hidden">items</span>
      </a>
      <button class="icon-btn nav-toggle" type="button" aria-expanded="false" aria-controls="main-nav"><span class="bars" aria-hidden="true"></span><span class="visually-hidden">Menu</span></button>
    </div>
  </div>
</header>
${body}
${footer(ctx, cats)}
</body>
</html>`;
}

function footer(ctx, cats) {
  const s = ctx.settings;
  const socials = [['Facebook', s.facebook], ['Instagram', s.instagram], ['TikTok', s.tiktok]].filter(([, v]) => v);
  return h`<footer class="site-footer">
  <div class="wrap footer-grid">
    <div class="footer-help">
      <h2>Need a hand choosing?</h2>
      <p>Message us on WhatsApp. We usually reply within a few hours.</p>
      <a class="btn btn-light" href="${waLink(s, `Hi ${s.store_name}, can you help me choose?`)}" target="_blank" rel="noopener">${icon('chat')} WhatsApp ${s.phone_display}</a>
      ${s.email ? h`<a class="footer-mail" href="mailto:${s.email}">${s.email}</a>` : ''}
    </div>
    <nav aria-label="Shop">
      <h3>Shop</h3>
      <a href="/shop">All Products</a>
      ${cats.map((c) => h`<a href="${categoryUrl(c)}">${c.name}</a>`)}
      <a href="/cart">Your cart</a>
    </nav>
    <nav aria-label="Help">
      <h3>Help</h3>
      <a href="/page/shipping">Delivery</a>
      <a href="/page/returns">Returns</a>
      <a href="/page/about">About us</a>
      <a href="/page/contact">Contact</a>
      <a href="/page/privacy">Privacy</a>
    </nav>
    ${socials.length ? h`<nav aria-label="Social media">
      <h3>Follow us</h3>
      ${socials.map(([l, v]) => h`<a href="${v}" rel="noopener" target="_blank">${l}</a>`)}
    </nav>` : ''}
  </div>
  <div class="wrap footer-base">
    <a class="logo-link" href="/" aria-label="${s.store_name} home">${logo(s)}</a>
    <p>${s.tagline}. © ${new Date().getUTCFullYear()}</p>
  </div>
</footer>
<a class="wa-float" href="${waLink(s, `Hi ${s.store_name}, `)}" target="_blank" rel="noopener">${icon('chat')}<span class="visually-hidden">Chat with us on WhatsApp</span></a>
<dialog class="drawer" id="cart-drawer" aria-labelledby="drawer-title">
  <div class="drawer-head">
    <h2 id="drawer-title">Your cart</h2>
    <button class="icon-btn" type="button" data-close-cart>${icon('close')}<span class="visually-hidden">Close cart</span></button>
  </div>
  <p class="drawer-status" role="status" data-drawer-status></p>
  <div class="drawer-items" data-cart-items></div>
  <div class="drawer-foot" data-cart-summary hidden>
    ${cartTotals()}
    <a class="btn btn-primary btn-lg btn-block" href="/checkout">Go to checkout</a>
    <button class="btn btn-quiet btn-block" type="button" data-close-cart>Keep shopping</button>
  </div>
</dialog>`;
}

/** Subtotal, delivery and total; the browser fills in the numbers from the cart. */
export const cartTotals = () => h`<dl class="totals">
  <div><dt>Subtotal</dt><dd data-subtotal>—</dd></div>
  <div><dt>Delivery<small data-delivery-note></small></dt><dd data-delivery>—</dd></div>
  <div class="grand"><dt>Total</dt><dd data-total>—</dd></div>
</dl>
<p class="free-note" data-free-note hidden></p>`;

/** Product image with the right treatment for cut-outs vs ordinary photos */
export function productImg(path, alt = '', { eager = false, width = 700, height = 525 } = {}) {
  return h`<img src="${imageUrl(path)}" alt="${alt}" ${eager ? raw('fetchpriority="high"') : raw('loading="lazy"')} decoding="async" width="${width}" height="${height}">`;
}

export function productCard(p, s) {
  const state = stockState(p, s);
  const onSale = Number(p.compare_price) > Number(p.price);
  return h`<article class="pcard paper-${paperFor(p)}">
  <a class="pcard-media ${isCutout(p.image) ? 'is-cutout' : 'is-photo'}" href="${productUrl(p)}" tabindex="-1" aria-hidden="true">
    ${productImg(p.image)}
    ${state.key === 'out' ? h`<span class="tag tag-out">Sold out</span>` : state.key === 'low' ? h`<span class="tag tag-low">${state.label}</span>` : onSale ? h`<span class="tag tag-sale">Sale</span>` : ''}
  </a>
  <h3 class="pcard-name"><a href="${productUrl(p)}">${p.name}</a></h3>
  <p class="price">${money(p.price)}${onSale ? h` <s>${money(p.compare_price)}</s>` : ''}</p>
  ${state.key === 'out'
    ? h`<a class="btn btn-line btn-sm" href="${productUrl(p)}">View details</a>`
    : h`<button class="btn btn-line btn-sm" type="button" data-add-to-cart="${p.id}" data-name="${p.name}" data-price="${p.price}" aria-label="Add ${p.name} to cart"><span>Add to cart</span></button>`}
</article>`;
}

/** Three across while the range is small, four once it grows. */
export const productGrid = (products, s) =>
  h`<div class="product-grid${products.length > 3 ? ' is-wide' : ''}">${products.map((p) => productCard(p, s))}</div>`;

/** Links between All Products and each category */
export function categoryTabs(cats, current) {
  const on = (is) => (is ? raw(' aria-current="page"') : '');
  return h`<nav class="cat-tabs" aria-label="Product categories">
    <a href="/shop"${on(!current)}>All Products</a>
    ${cats.map((c) => h`<a href="${categoryUrl(c)}"${on(current === c.slug)}>${c.name}${Number(c.product_count) === 0 ? raw(' <span class="soon">Soon</span>') : ''}</a>`)}
  </nav>`;
}
