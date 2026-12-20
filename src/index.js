// Ceyvola store — Cloudflare Worker entry point
import { Ctx } from './lib/ctx.js';
import * as store from './routes/store.js';
import * as admin from './routes/admin.js';
import { countVisit } from './lib/stats.js';

// [method, pattern, handler, options]
const ROUTES = [
  ['GET', '/', store.home],
  ['GET', '/shop', store.shop],
  ['GET', '/shop/:cat', store.shop],
  ['GET', '/product/:slug', store.product],
  ['GET', '/cart', store.cart],
  ['GET', '/api/cart', store.apiCart],
  ['POST', '/api/hit', countVisit, { noSettings: true }],
  ['GET', '/checkout', store.checkout],
  ['POST', '/checkout', store.checkout],
  ['GET', '/order/:ref', store.orderPage],
  ['GET', '/pay/:ref', store.pay],
  ['POST', '/payhere/notify', store.payhereNotify],
  ['GET', '/page/:page', store.infoPage],
  ['GET', '/sitemap.xml', store.sitemap],
  ['GET', '/media/:key', store.media, { noSettings: true }],

  ['GET', '/admin/setup', admin.setup],
  ['POST', '/admin/setup', admin.setup],
  ['GET', '/admin/login', admin.login],
  ['POST', '/admin/login', admin.login],
  ['POST', '/admin/logout', admin.logout],
  ['GET', '/admin', admin.dashboard, { auth: true }],
  ['GET', '/admin/orders', admin.orders, { auth: true }],
  ['GET', '/admin/orders/export', admin.ordersExport, { auth: true }],
  ['GET', '/admin/orders/:id', admin.orderDetail, { auth: true }],
  ['POST', '/admin/orders/:id', admin.orderDetail, { auth: true }],
  ['GET', '/admin/products', admin.products, { auth: true }],
  ['POST', '/admin/products', admin.products, { auth: true }],
  ['GET', '/admin/products/:id', admin.productEdit, { auth: true }],
  ['POST', '/admin/products/:id', admin.productEdit, { auth: true }],
  ['GET', '/admin/categories', admin.categories, { auth: true }],
  ['POST', '/admin/categories', admin.categories, { auth: true }],
  ['GET', '/admin/settings', admin.settings, { auth: true }],
  ['POST', '/admin/settings', admin.settings, { auth: true }],
  ['GET', '/admin/account', admin.account, { auth: true }],
  ['POST', '/admin/account', admin.account, { auth: true }],
];

// Old PHP-style links keep working
const LEGACY = { '/index.php': '/', '/shop.php': '/shop', '/cart.php': '/cart', '/checkout.php': '/checkout' };

function match(pattern, path) {
  const a = pattern.split('/');
  const b = path.split('/');
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) {
      if (!b[i]) return null;
      try { params[a[i].slice(1)] = decodeURIComponent(b[i]); } catch { return null; }
    } else if (a[i] !== b[i]) return null;
  }
  return params;
}

async function handle(request, env, exec) {
  const ctx = new Ctx(request, env, exec);
  let path = ctx.url.pathname;
  if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '');
  if (LEGACY[path]) return Response.redirect(ctx.url.origin + LEGACY[path] + ctx.url.search, 301);
  if (path === '/product.php' && ctx.q('slug')) return Response.redirect(`${ctx.url.origin}/product/${encodeURIComponent(ctx.q('slug'))}`, 301);
  const method = request.method === 'HEAD' ? 'GET' : request.method;

  let found = null;
  let allowed = false;
  for (const [m, pattern, handler, opts = {}] of ROUTES) {
    const params = match(pattern, path);
    if (!params) continue;
    allowed = true;
    if (m === method) { found = { handler, params, opts }; break; }
  }
  if (!found) {
    if (allowed) return new Response('Method not allowed', { status: 405 });
    await ctx.loadSettings();
    return ctx.finalize(await store.notFound(ctx));
  }

  ctx.params = found.params;
  if (!found.opts.noSettings) await ctx.loadSettings();
  if (found.opts.auth) {
    const redirect = await admin.guard(ctx);
    if (redirect) return ctx.finalize(redirect);
  }
  return ctx.finalize(await found.handler(ctx));
}

export default {
  async fetch(request, env, exec) {
    try {
      return await handle(request, env, exec);
    } catch (err) {
      console.error(err && err.stack ? err.stack : err);
      return new Response(
        '<!doctype html><meta charset="utf-8"><title>Something went wrong</title><body style="font-family:system-ui;padding:3rem;max-width:40rem">'
        + '<h1>Something went wrong</h1><p>Please refresh the page. If it keeps happening, message us on WhatsApp.</p></body>',
        { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      );
    }
  },
};
