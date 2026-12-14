import { h, raw, esc } from '../lib/html.js';
import { money, waLink, productUrl, categoryUrl, imageUrl, isCutout, stockState } from '../lib/util.js';

const ICONS = {
  cart: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3 4h2.2l2.3 11.2a1.6 1.6 0 0 0 1.6 1.3h8.3a1.6 1.6 0 0 0 1.6-1.2L21 8H6.1"/><circle cx="9.5" cy="20" r="1.4" fill="currentColor"/><circle cx="17.5" cy="20" r="1.4" fill="currentColor"/></svg>',
  chat: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.6 3.8a.5.5 0 0 1-.8-.4V16.1A2.5 2.5 0 0 1 4 13.5z"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M8 8.5h8M8 11.5h5"/></svg>',
  mail: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m4 7 8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  truck: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.2V16h-7z"/><circle cx="6.5" cy="17.5" r="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17" cy="17.5" r="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="m5 12.5 4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m8.8 12 2.2 2.2 4.3-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cash: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  cube: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  plane: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M21 15.5v-1.6l-7.5-4.7V4.3a1.5 1.5 0 0 0-3 0v4.9L3 13.9v1.6l7.5-2.3v4.9l-2 1.5V21l3.5-1 3.5 1v-1.4l-2-1.5v-4.9z" fill="currentColor"/></svg>',
};
export const icon = (name) => raw(ICONS[name] || '');

// Bump this when CSS/JS change so browsers fetch the new files.
export const ASSET_V = '3';
export const asset = (p) => `${p}?v=${ASSET_V}`;

/** Admin still uses the original signage-style wordmark */
export const brandSign = (s, cls = '') => h`<span class="sign ${cls}">${String(s.store_name).toUpperCase()}</span>`;

const MARK = '<svg class="logo-mark" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" focusable="false"><defs><linearGradient id="lg-mark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3D6BF0"/><stop offset="1" stop-color="#0E1D5C"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lg-mark)"/><g transform="rotate(45 16 16)" fill="#fff"><rect x="14.6" y="5" width="2.8" height="22" rx="1.4"/><path d="M16 12.5 28 18.2v1.9l-12-3.1-12 3.1v-1.9z"/><path d="M16 23.2 20.6 26v1.3L16 26.2l-4.6 1.1V26z"/></g></svg>';
export const logo = (s) => h`<span class="logo">${raw(MARK)}<span class="logo-word">${String(s.store_name).toUpperCase()}</span></span>`;

export function page(ctx, { title = '', description, image, canonical, type = 'website', jsonld, bodyClass = '', cats = [], noindex = false, preload = '' }, body) {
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
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script>document.documentElement.classList.add('js')</script>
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
<meta name="theme-color" content="#0E1D5C">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap">
${preload ? h`<link rel="preload" as="image" href="${preload}" fetchpriority="high">` : ''}
<link rel="stylesheet" href="${asset('/assets/css/site.css')}">
<script src="${asset('/assets/js/site.js')}" defer></script>
${jsonld ? raw(`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`) : ''}
</head>
<body class="${bodyClass}" data-base="">
<a class="skip-link" href="#main">Skip to content</a>
${s.announcement.trim() ? h`<div class="announce"><div class="wrap">${s.announcement}</div></div>` : ''}
<header class="site-header" data-header>
  <div class="wrap header-row">
    <a class="logo-link" href="/" aria-label="${s.store_name} home">${logo(s)}</a>
    <nav class="main-nav" id="main-nav" aria-label="Main">
      <a href="/shop"${cur('/shop')}>All models</a>
      ${cats.map((c) => h`<a href="${categoryUrl(c)}"${cur(categoryUrl(c))}>${c.name}${Number(c.product_count) === 0 ? raw(' <span class="soon">Soon</span>') : ''}</a>`)}
      <a href="/page/contact"${cur('/page/contact')}>Contact</a>
      <a class="nav-wa" href="${waLink(s, `Hi ${s.store_name}, `)}" target="_blank" rel="noopener">${icon('chat')} WhatsApp ${s.phone_display}</a>
    </nav>
    <div class="header-actions">
      <a class="cart-btn" href="/cart"${cur('/cart')}>
        ${icon('cart')}<span class="cart-label">Cart</span><span class="visually-hidden">,</span>
        <span class="cart-count" data-cart-count>0</span><span class="visually-hidden">items</span>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="main-nav"><span class="bars" aria-hidden="true"></span><span class="visually-hidden">Menu</span></button>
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
  <div class="wrap">
    <div class="footer-cta">
      <div>
        <h2>Not sure which model to pick?</h2>
        <p>Message us on WhatsApp. We usually reply within a few hours.</p>
      </div>
      <a class="btn btn-light btn-lg" href="${waLink(s, `Hi ${s.store_name}, can you help me choose a model?`)}" target="_blank" rel="noopener">${icon('chat')} Chat on WhatsApp</a>
    </div>
    <div class="footer-grid">
      <div class="footer-brand">
        <a class="logo-link" href="/" aria-label="${s.store_name} home">${logo(s)}</a>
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
        <a class="footer-contact" href="${waLink(s, `Hi ${s.store_name}, `)}" rel="noopener" target="_blank">${icon('chat')} ${s.phone_display}</a>
        ${s.email ? h`<a class="footer-contact" href="mailto:${s.email}">${icon('mail')} ${s.email}</a>` : ''}
        ${socials.length ? h`<p class="socials">${socials.map(([l, v]) => h`<a href="${v}" rel="noopener" target="_blank">${l}</a>`)}</p>` : ''}
      </div>
    </div>
    <div class="footer-base">
      <p>© ${new Date().getUTCFullYear()} ${s.store_name}. Delivering to every district in Sri Lanka.</p>
    </div>
  </div>
</footer>
<a class="wa-float" href="${waLink(s, `Hi ${s.store_name}, `)}" target="_blank" rel="noopener">${icon('chat')}<span>Chat with us</span></a>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

/** Product image with the right treatment for cut-outs vs ordinary photos */
export function productImg(path, alt = '', { eager = false, width = 700, height = 525 } = {}) {
  return h`<img src="${imageUrl(path)}" alt="${alt}" ${eager ? raw('fetchpriority="high"') : raw('loading="lazy"')} decoding="async" width="${width}" height="${height}">`;
}

export function productCard(p, s) {
  const state = stockState(p, s);
  const cut = isCutout(p.image);
  const onSale = Number(p.compare_price) > Number(p.price);
  return h`<article class="pcard" data-reveal>
  <a class="pcard-media ${cut ? 'is-cutout' : 'is-photo'}" href="${productUrl(p)}" tabindex="-1" aria-hidden="true">
    ${productImg(p.image)}
    ${state.key === 'out' ? h`<span class="tag tag-out">Sold out</span>` : state.key === 'low' ? h`<span class="tag tag-low">${state.label}</span>` : onSale ? h`<span class="tag tag-sale">Sale</span>` : ''}
  </a>
  <div class="pcard-body">
    <p class="pcard-chips">${p.brand ? h`<span class="chip">${p.brand}</span>` : ''}${p.scale ? h`<span class="chip">${p.scale}</span>` : ''}${p.size ? h`<span class="chip">${p.size}</span>` : ''}</p>
    <h3 class="pcard-name"><a href="${productUrl(p)}">${p.name}</a></h3>
    <div class="pcard-foot">
      <p class="price">${money(p.price)}${onSale ? h` <s>${money(p.compare_price)}</s>` : ''}</p>
      ${state.key === 'out'
        ? h`<a class="btn btn-soft btn-sm" href="${productUrl(p)}">View</a>`
        : h`<button class="add-btn" type="button" data-add-to-cart="${p.id}" data-name="${p.name}" aria-label="Add ${p.name} to cart">${icon('plus')}<span>Add</span></button>`}
    </div>
  </div>
</article>`;
}

/** Split-flap departures board listing products */
export function departuresBoard(products, s) {
  const cols = [
    { key: 'code', label: 'MODEL', w: 5 },
    { key: 'brand', label: 'OPERATOR', w: 9, cls: 'col-hide-sm' },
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
    const vals = { code: p.short_code || p.name, brand: p.brand, price: Number(p.price).toLocaleString('en-US'), status: st.board };
    const label = `${p.name}, ${money(p.price)}, ${st.label}`;
    return h`<li><a class="board-row status-${st.key}" href="${productUrl(p)}" aria-label="${label}">
      ${cols.map((c) => h`<span class="board-col ${c.cls || ''} col-${c.key}" style="--w:${c.w}" aria-hidden="true">${flaps(vals[c.key], c.w)}</span>`)}
    </a></li>`;
  })}
  </ul>
</div>`;
}
