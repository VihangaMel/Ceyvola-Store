import { h, raw, esc } from '../lib/html.js';
import { money, waLink, productUrl, categoryUrl, imageUrl, stockState } from '../lib/util.js';

const ICONS = {
  cart: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3 4h2.2l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L21 8H6.1"/><circle cx="9.5" cy="20" r="1.4" fill="currentColor"/><circle cx="17.5" cy="20" r="1.4" fill="currentColor"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.6 3.8a.5.5 0 0 1-.8-.4V16.1A2.5 2.5 0 0 1 4 13.5z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 8.5h8M8 11.5h5"/></svg>',
  mail: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  truck: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.2V16h-7z"/><circle cx="6.5" cy="17.5" r="1.8" fill="#fff" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="17.5" r="1.8" fill="#fff" stroke="currentColor" stroke-width="1.8"/></svg>',
};
export const icon = (name) => raw(ICONS[name] || '');

// Bump this when CSS/JS change so browsers fetch the new files.
export const ASSET_V = '2';
export const asset = (p) => `${p}?v=${ASSET_V}`;

export const brandSign = (s, cls = '') => h`<span class="sign ${cls}">${String(s.store_name).toUpperCase()}</span>`;

export function page(ctx, { title = '', description, image, canonical, type = 'website', jsonld, bodyClass = '', cats = [], noindex = false }, body) {
  const s = ctx.settings;
  const fullTitle = title === '' ? `${s.store_name} — ${s.tagline}` : `${title} | ${s.store_name}`;
  const desc = String(description ?? s.hero_text).slice(0, 160);
  const img = image || ctx.abs('/uploads/products/seed-emirates-a380-1.jpg');
  const path = ctx.url.pathname;
  const cur = (href) => (path === href ? raw(' aria-current="page"') : '');
  return h`<!doctype html>
<html lang="en-LK">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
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
<meta name="theme-color" content="#1b2129">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:ital,wght@0,400;0,500;0,600;1,400&display=swap">
<link rel="stylesheet" href="${asset('/assets/css/site.css')}">
<script src="${asset('/assets/js/site.js')}" defer></script>
${jsonld ? raw(`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`) : ''}
</head>
<body class="${bodyClass}" data-base="">
<a class="skip-link" href="#main">Skip to content</a>
${s.announcement.trim() ? h`<div class="announce"><div class="wrap">${s.announcement}</div></div>` : ''}
<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="/" aria-label="${s.store_name} home">${brandSign(s)}</a>
    <nav class="main-nav" id="main-nav" aria-label="Main">
      <a href="/shop"${cur('/shop')}>All models</a>
      ${cats.map((c) => h`<a href="${categoryUrl(c)}"${cur(categoryUrl(c))}>${c.name}${Number(c.product_count) === 0 ? raw(' <span class="soon">soon</span>') : ''}</a>`)}
      <a href="/page/contact"${cur('/page/contact')}>Contact</a>
    </nav>
    <div class="header-actions">
      <a class="cart-link" href="/cart">
        ${icon('cart')}<span class="visually-hidden">Cart,</span>
        <span class="cart-count" data-cart-count>0</span><span class="visually-hidden">items</span>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="main-nav">Menu</button>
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
    <div class="footer-brand">
      ${brandSign(s, 'sign-lg')}
      <p>${s.tagline}.</p>
    </div>
    <nav aria-label="Shop">
      <h2>Shop</h2>
      <a href="/shop">All models</a>
      ${cats.map((c) => h`<a href="${categoryUrl(c)}">${c.name}</a>`)}
      <a href="/cart">Your cart</a>
    </nav>
    <nav aria-label="Help">
      <h2>Help</h2>
      <a href="/page/shipping">Delivery</a>
      <a href="/page/returns">Returns</a>
      <a href="/page/about">About us</a>
      <a href="/page/contact">Contact</a>
    </nav>
    <div>
      <h2>Talk to us</h2>
      <a class="footer-contact" href="${waLink(s, `Hi ${s.store_name}, `)}" rel="noopener" target="_blank">${icon('chat')} WhatsApp ${s.phone_display}</a>
      ${s.email ? h`<a class="footer-contact" href="mailto:${s.email}">${icon('mail')} ${s.email}</a>` : ''}
      ${socials.length ? h`<p class="socials">${socials.map(([l, v]) => h`<a href="${v}" rel="noopener" target="_blank">${l}</a>`)}</p>` : ''}
    </div>
  </div>
  <div class="wrap footer-base">
    <p>© ${new Date().getUTCFullYear()} ${s.store_name}. Delivering to every district in Sri Lanka.</p>
  </div>
</footer>
<a class="wa-float" href="${waLink(s, `Hi ${s.store_name}, `)}" target="_blank" rel="noopener">${icon('chat')}<span>Chat on WhatsApp</span></a>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

export function productCard(p, s) {
  const state = stockState(p, s);
  const spec = [p.scale, p.size].filter(Boolean).join(' scale, ');
  return h`<article class="product">
  <a class="product-media" href="${productUrl(p)}" tabindex="-1" aria-hidden="true">
    <img src="${imageUrl(p.image)}" alt="" loading="lazy" width="600" height="600">
  </a>
  <div class="product-body">
    <h3 class="product-name"><a href="${productUrl(p)}">${p.name}</a></h3>
    ${spec ? h`<p class="product-spec">${spec}</p>` : ''}
    <div class="product-buy">
      <p class="price">${Number(p.compare_price) > Number(p.price) ? h`<s>${money(p.compare_price)}</s>` : ''} ${money(p.price)}</p>
      ${state.key === 'out'
        ? h`<span class="stock stock-out">Sold out</span>`
        : h`<button class="btn btn-primary btn-sm" type="button" data-add-to-cart="${p.id}" data-name="${p.name}">Add to cart</button>`}
    </div>
    ${state.key === 'low' ? h`<p class="stock stock-low">${state.label}</p>` : ''}
  </div>
</article>`;
}

/** Split-flap departures board listing products */
export function departuresBoard(products, s) {
  const cols = [
    { key: 'code', label: 'MODEL', w: 5 },
    { key: 'brand', label: 'OPERATOR', w: 9, cls: 'col-hide-sm' },
    { key: 'scale', label: 'SCALE', w: 5, cls: 'col-hide-sm' },
    { key: 'price', label: 'LKR', w: 5 },
    { key: 'status', label: 'STATUS', w: 8 },
  ];
  const flaps = (text, w) => {
    const chars = [...String(text).toUpperCase()].slice(0, w);
    while (chars.length < w) chars.push(' ');
    return raw(chars.map((ch) => `<span class="flap" data-ch="${esc(ch)}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join(''));
  };
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  return h`<div class="board" data-board>
  <div class="board-top">
    <span class="board-title">Departures</span>
    <span class="board-clock" aria-hidden="true">CMB <span data-clock>${now}</span></span>
  </div>
  <div class="board-head" aria-hidden="true">
    ${cols.map((c) => h`<span class="board-col ${c.cls || ''}" style="--w:${c.w}">${c.label}</span>`)}
  </div>
  <ul class="board-rows">
  ${products.map((p) => {
    const st = stockState(p, s);
    const vals = { code: p.short_code || p.name, brand: p.brand, scale: p.scale, price: Number(p.price).toLocaleString('en-US'), status: st.board };
    const label = `${p.name}, ${p.scale ? p.scale + ' scale, ' : ''}${money(p.price)}, ${st.label}`;
    return h`<li><a class="board-row status-${st.key}" href="${productUrl(p)}" aria-label="${label}">
      ${cols.map((c) => h`<span class="board-col ${c.cls || ''} col-${c.key}" style="--w:${c.w}" aria-hidden="true">${flaps(vals[c.key], c.w)}</span>`)}
    </a></li>`;
  })}
  </ul>
</div>`;
}
