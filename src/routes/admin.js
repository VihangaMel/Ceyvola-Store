import { h, raw, nl2br } from '../lib/html.js';
import {
  money, int, slugify, waLink, waDigits, imageUrl, productUrl, paymentLabel, paymentMethods, payhereReady, orderPath,
  fmtDate, colomboNow, randomHex, sha256Hex, deliveryFeeFor, deliveryText, ORDER_STATUSES, PAYMENT_STATUSES,
} from '../lib/util.js';
import { attachImages, saveSettings } from '../lib/queries.js';
import { hashPassword, verifyPassword } from '../lib/ctx.js';
import { adminRecipients, isEmail, mailReady, sendMail, sendOrderEmails, testEmail } from '../lib/email.js';
import { brandSign, asset } from '../views/layout.js';
import { RANGES, rangeKey, buildRange, loadStats } from '../lib/stats.js';
import { trendChart, rankedBars, funnel, kpi, count, plural } from '../views/charts.js';

const NOW = "datetime('now','+330 minutes')";
const MAX_MEDIA_BYTES = 1_900_000; // D1 rows are limited to 2 MB

/* ---------- Layout ---------- */
async function adminPage(ctx, title, active, body) {
  const admin = ctx.admin;
  const s = ctx.settings;
  let newOrders = 0;
  if (admin) newOrders = (await ctx.db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'new'").first()).n;
  const nav = [['dashboard', 'Dashboard', '/admin'], ['orders', 'Orders', '/admin/orders'], ['products', 'Products', '/admin/products'],
    ['categories', 'Categories', '/admin/categories'], ['settings', 'Settings', '/admin/settings'], ['account', 'Account', '/admin/account']];
  return ctx.html(h`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | ${s.store_name} admin</title>
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600&display=swap">
<link rel="stylesheet" href="${asset('/assets/css/admin.css')}">
<script src="${asset('/assets/js/admin.js')}" defer></script>
</head>
<body class="admin">
${admin ? h`<aside class="side">
  <div class="side-top">
    <a class="side-brand" href="/admin">${brandSign(s)}<span>Admin</span></a>
    <button class="side-toggle" type="button" aria-expanded="false" aria-controls="side-nav">Menu</button>
  </div>
  <nav class="side-nav" id="side-nav" aria-label="Admin">
    ${nav.map(([k, l, href]) => h`<a href="${href}"${active === k ? raw(' aria-current="page"') : ''}>${l}${k === 'orders' && newOrders > 0 ? h` <span class="pill">${newOrders} new</span>` : ''}</a>`)}
    <div class="side-foot">
      <a href="/" target="_blank" rel="noopener">View store</a>
      <form method="post" action="/admin/logout">${csrf(ctx)}<button type="submit" class="link">Log out ${admin.username}</button></form>
    </div>
  </nav>
</aside>` : ''}
<main class="main${admin ? '' : ' main-solo'}" id="main">
${[...ctx.flashes, ...ctx.newFlashes].map((f) => h`<div class="flash flash-${f.type}" role="${f.type === 'error' ? 'alert' : 'status'}">${f.msg}</div>`)}
${body}
</main>
</body>
</html>`, 200, { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
}

/** What customers pay for delivery on 1, 2, 3 and 5 products. The settings page updates it as you type. */
const feeTable = (s) => h`<dl class="fee-table" data-fee-table>${[1, 2, 3, 5].map((n) => h`<div><dt>${n} ${n === 1 ? 'product' : 'products'}</dt><dd data-fee-for="${n}">${money(deliveryFeeFor(0, n, s))}</dd></div>`)}</dl>`;

const csrf = (ctx) => h`<input type="hidden" name="csrf" value="${ctx.csrfToken()}">`;
const checked = (on) => (on ? raw(' checked') : '');
const selected = (on) => (on ? raw(' selected') : '');

async function adminCount(ctx) {
  return (await ctx.db.prepare('SELECT COUNT(*) AS n FROM admins').first()).n;
}

/** Returns a redirect Response if the visitor isn't signed in, otherwise null. */
export async function guard(ctx) {
  if ((await adminCount(ctx)) === 0) return ctx.redirect('/admin/setup');
  if (!(await ctx.loadAdmin())) return ctx.redirect('/admin/login?next=' + encodeURIComponent(ctx.url.pathname + ctx.url.search));
  return null;
}

/** For POSTs: parse the form and reject requests without a valid CSRF token. */
async function postGuard(ctx, back) {
  await ctx.parseForm();
  if (!ctx.verifyCsrf()) {
    ctx.flash('error', 'Your session expired, so nothing was saved. Please try again.');
    return ctx.redirect(back);
  }
  return null;
}

async function tooManyAttempts(ctx) {
  const row = await ctx.db.prepare('SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND attempted_at > ?')
    .bind(ctx.ip, Math.floor(Date.now() / 1000) - 900).first();
  return row.n >= 5;
}
const recordAttempt = (ctx) => ctx.db.prepare('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)').bind(ctx.ip, Math.floor(Date.now() / 1000)).run();

/* ---------- Setup (first admin) ---------- */
export async function setup(ctx) {
  if ((await adminCount(ctx)) > 0) return ctx.redirect('/admin/login');
  const errors = [];
  let username = '';
  if (ctx.req.method === 'POST') {
    await ctx.parseForm();
    username = ctx.f('username');
    const password = ctx.fRaw('password');
    const key = ctx.f('setup_key').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const expected = String(ctx.env.SETUP_KEY_HASH || '');
    if (await tooManyAttempts(ctx)) errors.push('Too many wrong setup keys. Wait 15 minutes, then try again.');
    else if (!ctx.verifyCsrf()) errors.push('Your session expired. Please try again.');
    else if (!/^[a-f0-9]{64}$/.test(expected) || (await sha256Hex(key)) !== expected) {
      await recordAttempt(ctx);
      errors.push('That setup key isn’t right. Check it and try again.');
    }
    if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) errors.push('Username must be 3–40 letters, numbers, dots, dashes or underscores.');
    if (password.length < 10) errors.push('Password must be at least 10 characters.');
    else if (password !== ctx.fRaw('confirm')) errors.push('The two passwords don’t match.');
    if (!errors.length && (await adminCount(ctx)) === 0) {
      const r = await ctx.db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').bind(username, await hashPassword(password)).run();
      await ctx.startSession(r.meta.last_row_id);
      ctx.flash('success', 'Your admin account is ready. Start by checking your prices and settings.');
      return ctx.redirect('/admin');
    }
  }
  return adminPage(ctx, 'Set up admin', '', h`<div class="auth">
  <p>${brandSign(ctx.settings)}</p>
  <h1>Create your admin account</h1>
  <p class="muted">Enter the setup key from your README, then choose the username and password you’ll use to manage the store.</p>
  ${errors.length ? h`<div class="flash flash-error" role="alert">${errors.map((e, i) => h`${i ? raw('<br>') : ''}${e}`)}</div>` : ''}
  <form method="post" class="stack">
    ${csrf(ctx)}
    <label>Setup key <input name="setup_key" required autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <label>Username <input name="username" required autocomplete="username" value="${username}"></label>
    <label>Password <input type="password" name="password" required minlength="10" autocomplete="new-password"><span class="hint">At least 10 characters.</span></label>
    <label>Confirm password <input type="password" name="confirm" required minlength="10" autocomplete="new-password"></label>
    <button class="btn btn-primary" type="submit">Create account</button>
  </form>
</div>`);
}

/* ---------- Sign in / out ---------- */
export async function login(ctx) {
  if ((await adminCount(ctx)) === 0) return ctx.redirect('/admin/setup');
  if (await ctx.loadAdmin()) return ctx.redirect('/admin');
  let next = ctx.q('next');
  if (!next.startsWith('/admin') || next.includes('//') || next.includes('\\')) next = '/admin';
  let error = '';
  let username = '';
  if (ctx.req.method === 'POST') {
    await ctx.parseForm();
    username = ctx.f('username');
    await ctx.db.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(Math.floor(Date.now() / 1000) - 86400).run();
    if (!ctx.verifyCsrf()) error = 'Your session expired. Please sign in again.';
    else if (await tooManyAttempts(ctx)) error = 'Too many failed sign-ins. Wait 15 minutes, then try again.';
    else {
      const a = await ctx.db.prepare('SELECT * FROM admins WHERE username = ?').bind(username).first();
      if (a && (await verifyPassword(ctx.fRaw('password'), a.password_hash))) {
        await ctx.db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ctx.ip).run();
        await ctx.startSession(a.id);
        return ctx.redirect(next);
      }
      await recordAttempt(ctx);
      error = 'Username or password is incorrect.';
    }
  }
  return adminPage(ctx, 'Sign in', '', h`<div class="auth">
  <p>${brandSign(ctx.settings)}</p>
  <h1>Sign in to manage your store</h1>
  ${error ? h`<div class="flash flash-error" role="alert">${error}</div>` : ''}
  <form method="post" class="stack">
    ${csrf(ctx)}
    <label>Username <input name="username" required autocomplete="username" value="${username}" autofocus></label>
    <label>Password <input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn btn-primary" type="submit">Sign in</button>
  </form>
  <p class="muted small"><a href="/">Back to the store</a></p>
</div>`);
}

export async function logout(ctx) {
  await ctx.parseForm();
  if (ctx.verifyCsrf()) {
    await ctx.loadAdmin();
    await ctx.endSession();
  }
  return ctx.redirect('/admin/login');
}

/* ---------- Dashboard ---------- */
export async function dashboard(ctx) {
  const s = ctx.settings;
  const db = ctx.db;
  const range = buildRange(rangeKey(ctx.q('range')));
  const low = Math.max(1, int(s.low_stock_threshold));
  const [[newOrders, toShip, lowRes, recentRes], stats] = await Promise.all([
    db.batch([
      db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'new'"),
      db.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'confirmed'"),
      db.prepare('SELECT * FROM products WHERE is_active = 1 AND stock <= ? ORDER BY stock, name').bind(low),
      db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 8'),
    ]),
    loadStats(db, range),
  ]);
  const lowStock = await attachImages(db, lowRes.results);
  const { now, before } = stats;
  const nNew = newOrders.results[0].n;
  const nShip = toShip.results[0].n;
  const todo = [];
  if (!stats.visitsReady) todo.push(['Run “npm run db:migrate” once on your Mac, so visitors can be counted.', '']);
  if (!Object.keys(paymentMethods(s)).length) todo.push(['Turn on a payment method so customers can check out.', '/admin/settings#payments']);
  if (!mailReady(s)) todo.push(['Set up order emails, so you and your customers get an email for every order.', '/admin/settings#email']);
  if (!s.ga_id) todo.push(['Connect Google Analytics to see where your visitors come from.', '/admin/settings#analytics']);
  if (!s.google_verify) todo.push(['Add your store to Google Search Console, so it can be found on Google.', '/admin/settings#analytics']);
  if (!s.bank_details) todo.push(['Add your bank details to offer bank transfer.', '/admin/settings#payments']);
  if (!payhereReady(s)) todo.push(['Connect PayHere to accept card payments.', '/admin/settings#payments']);
  if (!s.site_url) todo.push(['Set your website address (https://ceyvola.com) so PayHere links are right.', '/admin/settings#store']);

  return adminPage(ctx, 'Dashboard', 'dashboard', h`
<div class="page-head"><h1>Dashboard</h1><a class="btn btn-primary" href="/admin/products/new">Add a product</a></div>
<div class="jobs">
  <a class="job${nNew ? ' is-due' : ''}" href="/admin/orders?status=new"><strong>${nNew}</strong> new ${nNew === 1 ? 'order' : 'orders'} to confirm</a>
  <a class="job${nShip ? ' is-due' : ''}" href="/admin/orders?status=confirmed"><strong>${nShip}</strong> confirmed, waiting to ship</a>
  <a class="job${lowStock.length ? ' is-due' : ''}" href="/admin/products"><strong>${lowStock.length}</strong> ${lowStock.length === 1 ? 'product' : 'products'} low or sold out</a>
</div>

<div class="range-row">
  <nav class="tabs" aria-label="Period">${Object.entries(RANGES).map(([k, r]) => h`<a href="/admin?range=${k}"${k === range.key ? raw(' aria-current="page"') : ''}>${r.tab}</a>`)}</nav>
  <div class="range-links">
    <a href="/admin/orders/export?from=${range.start}">Download orders for Excel</a>
    ${s.ga_id ? h`<a href="https://analytics.google.com/" target="_blank" rel="noopener">Open Google Analytics</a>` : ''}
  </div>
</div>
<section class="kpis" aria-label="Key numbers, ${range.name}">
  ${kpi('Sales', money(now.sales), now.sales, before.sales, range)}
  ${kpi('Orders', count(now.orders), now.orders, before.orders, range)}
  ${kpi('Average order', now.orders ? money(now.average) : '–', now.average, before.average, range)}
  ${kpi('Products sold', count(now.products), now.products, before.products, range)}
  ${kpi('Visitors', count(now.visitors), now.visitors, before.visitors, range, stats.countingSince ? `Counting since ${stats.countingSince}` : '')}
</section>
<div class="grid-2">
  <section class="card">${trendChart(stats.bars, range)}</section>
  <section class="card">
    <h2>From visit to order</h2>
    ${now.visitors ? h`${funnel(now)}
      <p class="chart-note">${plural(now.whatsapp, 'visitor')} also opened WhatsApp. Orders you take there aren’t counted here.</p>`
      : h`<p class="muted">${stats.visitsReady ? 'Counting starts with your next visitor. Your own visits are left out while you’re signed in here.' : 'Visitors aren’t being counted yet. Run “npm run db:migrate” once on your Mac to start.'}</p>`}
  </section>
</div>
<div class="grid-3">
  <section class="card"><h2>Best sellers</h2>${rankedBars(stats.best, { label: (r) => (r.id ? h`<a href="/admin/products/${r.id}">${r.name}</a>` : r.name), note: (r) => money(r.sales), unit: ' sold', empty: `No products sold in the ${range.name}.` })}</section>
  <section class="card"><h2>Orders by district</h2>${rankedBars(stats.districts, { empty: `No orders in the ${range.name}.` })}</section>
  <section class="card"><h2>Orders by payment method</h2>${rankedBars(stats.payments, { label: (r) => paymentLabel(r.name), empty: `No orders in the ${range.name}.` })}</section>
</div>
<p class="chart-note">Sales include delivery. Cancelled and refunded orders, and card orders that weren’t paid, are left out.</p>

<div class="grid-2 after-charts">
  <section class="card">
    <div class="card-head"><h2>Latest orders</h2><a href="/admin/orders">All orders</a></div>
    ${recentRes.results.length ? h`<table class="table">
      <thead><tr><th>Order</th><th>Customer</th><th class="num">Total</th><th>Status</th></tr></thead>
      <tbody>${recentRes.results.map((o) => h`<tr>
        <td><a href="/admin/orders/${o.id}"><strong>${o.ref}</strong></a><br><span class="muted small">${fmtDate(o.created_at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></td>
        <td>${o.customer_name}<br><span class="muted small">${o.district}</span></td>
        <td class="num">${money(o.total)}</td>
        <td><span class="badge badge-${o.status}">${ORDER_STATUSES[o.status] || o.status}</span></td>
      </tr>`)}</tbody>
    </table>` : h`<p class="muted">No orders yet. When a customer checks out, the order shows up here.</p>`}
  </section>
  <div class="col">
    <section class="card">
      <div class="card-head"><h2>Low stock</h2><a href="/admin/products">Update stock</a></div>
      ${lowStock.length ? h`<ul class="mini-list">${lowStock.map((p) => h`<li><img src="${imageUrl(p.image)}" alt="" width="40" height="40"><a href="/admin/products/${p.id}">${p.name}</a><span class="${p.stock <= 0 ? 'text-stop' : 'text-warn'}">${p.stock <= 0 ? 'Sold out' : `${p.stock} left`}</span></li>`)}</ul>`
        : h`<p class="muted">Every product has more than ${low} in stock.</p>`}
    </section>
    <section class="card">
      <div class="card-head"><h2>Delivery charge</h2><a href="/admin/settings#delivery">Change</a></div>
      <p>${deliveryText(s)}</p>
      ${feeTable(s)}
    </section>
    ${todo.length ? h`<section class="card">
      <h2>Finish setting up</h2>
      <ul class="todo">${todo.map(([t, href]) => h`<li>${href ? h`<a href="${href}">${t}</a>` : t}</li>`)}</ul>
    </section>` : ''}
  </div>
</div>`);
}

/* ---------- Orders download (opens in Excel and Google Sheets) ---------- */
export async function ordersExport(ctx) {
  const where = [];
  const args = [];
  const status = ctx.q('status');
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (ORDER_STATUSES[status]) { where.push('o.status = ?'); args.push(status); }
  if (isDay(ctx.q('from'))) { where.push('o.created_at >= ?'); args.push(ctx.q('from')); }
  const { results } = await ctx.db.prepare(`SELECT o.*,
      (SELECT group_concat(name || ' x ' || qty, '; ') FROM order_items WHERE order_id = o.id) AS products,
      (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS pieces
    FROM orders o ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC`).bind(...args).all();
  // Text a customer typed can't run as a spreadsheet formula: a leading = + - or @ gets a ' in front.
  const cell = (v) => {
    let t = String(v ?? '');
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const phone = (p) => String(p).replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3'); // spaces keep the first 0 in Excel
  const head = ['Order', 'Date', 'Status', 'Payment method', 'Payment status', 'Customer', 'Mobile', 'Email', 'Address', 'City', 'District', 'Products', 'Quantity', 'Subtotal', 'Delivery', 'Total', 'Customer note'];
  const rows = results.map((o) => [o.ref, o.created_at.slice(0, 16), ORDER_STATUSES[o.status] || o.status, paymentLabel(o.payment_method), PAYMENT_STATUSES[o.payment_status] || o.payment_status,
    o.customer_name, phone(o.phone), o.email, o.address, o.city, o.district, o.products, o.pieces || 0, o.subtotal, o.delivery_fee, o.total, o.notes]);
  const csv = '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const day = colomboNow().toISOString().slice(0, 10);
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="ceyvola-orders-${day}.csv"`, 'Cache-Control': 'no-store' } });
}

/* ---------- Orders ---------- */
export async function orders(ctx) {
  const db = ctx.db;
  const filter = ctx.q('status');
  const q = ctx.q('q').slice(0, 60);
  const where = [];
  const args = [];
  if (ORDER_STATUSES[filter]) { where.push('o.status = ?'); args.push(filter); }
  if (q) {
    const like = `%${q}%`;
    const digits = q.replace(/\D+/g, '');
    where.push('(o.ref LIKE ? OR o.customer_name LIKE ? OR o.phone LIKE ?)');
    args.push(like, like, digits ? `%${digits}%` : like);
  }
  const { results: list } = await db.prepare(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS items FROM orders o
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC LIMIT 300`).bind(...args).all();
  const counts = {};
  for (const r of (await db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all()).results) counts[r.status] = r.n;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return adminPage(ctx, 'Orders', 'orders', h`
<div class="page-head"><h1>Orders</h1>${list.length ? h`<a class="btn" href="/admin/orders/export${ORDER_STATUSES[filter] ? `?status=${filter}` : ''}">Download for Excel</a>` : ''}</div>
<div class="toolbar">
  <nav class="tabs" aria-label="Filter by status">
    <a href="/admin/orders"${!filter ? raw(' aria-current="page"') : ''}>All <span>${total}</span></a>
    ${Object.entries(ORDER_STATUSES).map(([k, l]) => h`<a href="/admin/orders?status=${k}"${filter === k ? raw(' aria-current="page"') : ''}>${l} <span>${counts[k] || 0}</span></a>`)}
  </nav>
  <form method="get" class="search" role="search">
    ${filter ? h`<input type="hidden" name="status" value="${filter}">` : ''}
    <label class="visually-hidden" for="oq">Search orders</label>
    <input id="oq" type="search" name="q" value="${q}" placeholder="Order number, name or phone">
    <button class="btn" type="submit">Search</button>
  </form>
</div>
${list.length ? h`<div class="card card-flush"><table class="table">
  <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th class="num">Items</th><th class="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
  <tbody>${list.map((o) => h`<tr>
    <td><a href="/admin/orders/${o.id}"><strong>${o.ref}</strong></a></td>
    <td>${fmtDate(o.created_at, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
    <td>${o.customer_name}<br><span class="muted small">${o.phone}, ${o.district}</span></td>
    <td class="num">${o.items || 0}</td>
    <td class="num">${money(o.total)}</td>
    <td>${paymentLabel(o.payment_method)}<br><span class="small ${o.payment_status === 'paid' ? 'text-go' : 'muted'}">${PAYMENT_STATUSES[o.payment_status] || o.payment_status}</span></td>
    <td><span class="badge badge-${o.status}">${ORDER_STATUSES[o.status] || o.status}</span></td>
  </tr>`)}</tbody>
</table></div>` : h`<div class="card"><p class="muted">${q || filter ? 'No orders match this filter.' : 'No orders yet. They’ll appear here as soon as a customer checks out.'}</p></div>`}`);
}

export async function orderDetail(ctx) {
  const db = ctx.db;
  const id = int(ctx.params.id);
  const order = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
  if (!order) { ctx.flash('error', 'That order doesn’t exist.'); return ctx.redirect('/admin/orders'); }
  const { results: items } = await db.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(id).all();
  const back = `/admin/orders/${id}`;

  if (ctx.req.method === 'POST') {
    const bad = await postGuard(ctx, back);
    if (bad) return bad;
    if (ctx.f('action') === 'send_emails') {
      const { sent, failed } = await sendOrderEmails(ctx, id, { again: true });
      if (sent.length) ctx.flash('success', `Order email sent to ${sent.join(' and ')}.`);
      for (const f of failed) ctx.flash('error', `Order email not sent to ${f}`);
      if (!sent.length && !failed.length) ctx.flash('error', 'No email was sent. Set up order emails in Settings first.');
      return ctx.redirect(back);
    }
    const status = ctx.f('status');
    const pay = ctx.f('payment_status');
    if (!ORDER_STATUSES[status] || !PAYMENT_STATUSES[pay]) { ctx.flash('error', 'Choose a valid status.'); return ctx.redirect(back); }
    const stmts = [];
    // Put stock back when an order is cancelled, and take it again if it’s reinstated.
    if (status === 'cancelled' && order.status !== 'cancelled') {
      for (const it of items) if (it.product_id) stmts.push(db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').bind(it.qty, it.product_id));
    } else if (order.status === 'cancelled' && status !== 'cancelled') {
      for (const it of items) if (it.product_id) stmts.push(db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?').bind(it.qty, it.product_id));
    }
    stmts.push(db.prepare(`UPDATE orders SET status = ?, payment_status = ?, admin_note = ?, updated_at = ${NOW} WHERE id = ?`)
      .bind(status, pay, ctx.fRaw('admin_note').slice(0, 4000), id));
    await db.batch(stmts);
    ctx.flash('success', `Order ${order.ref} updated.${status === 'cancelled' && order.status !== 'cancelled' ? ' Stock was added back.' : ''}`);
    return ctx.redirect(back);
  }

  const s = ctx.settings;
  const msg = `Hi ${order.customer_name.split(' ')[0]}, this is ${s.store_name} about your order ${order.ref}.`;
  return adminPage(ctx, `Order ${order.ref}`, 'orders', h`
<p class="back"><a href="/admin/orders">All orders</a></p>
<div class="page-head">
  <h1>Order ${order.ref} <span class="badge badge-${order.status}">${ORDER_STATUSES[order.status] || order.status}</span></h1>
  <a class="btn btn-wa" href="${waLink(s, msg, waDigits(order.phone))}" target="_blank" rel="noopener">WhatsApp the customer</a>
</div>
<p class="muted">Placed ${fmtDate(order.created_at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
<div class="grid-2">
  <div class="col">
    <section class="card">
      <h2>Items</h2>
      <table class="table">
        <thead><tr><th>Product</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Total</th></tr></thead>
        <tbody>${items.map((it) => h`<tr><td>${it.name}</td><td class="num">${money(it.price)}</td><td class="num">${it.qty}</td><td class="num">${money(it.price * it.qty)}</td></tr>`)}</tbody>
        <tfoot>
          <tr><td colspan="3">Subtotal</td><td class="num">${money(order.subtotal)}</td></tr>
          <tr><td colspan="3">Delivery</td><td class="num">${order.delivery_fee > 0 ? money(order.delivery_fee) : 'Free'}</td></tr>
          <tr class="grand"><td colspan="3">Total</td><td class="num">${money(order.total)}</td></tr>
        </tfoot>
      </table>
    </section>
    <section class="card">
      <h2>Customer and delivery</h2>
      <dl class="kv">
        <div><dt>Name</dt><dd>${order.customer_name}</dd></div>
        <div><dt>Mobile</dt><dd><a href="tel:${order.phone}">${order.phone}</a></dd></div>
        ${order.email ? h`<div><dt>Email</dt><dd><a href="mailto:${order.email}">${order.email}</a></dd></div>` : ''}
        <div><dt>Address</dt><dd>${nl2br(order.address)}<br>${order.city}, ${order.district}</dd></div>
        ${order.notes ? h`<div><dt>Customer note</dt><dd>${nl2br(order.notes)}</dd></div>` : ''}
      </dl>
    </section>
  </div>
  <section class="card">
    <h2>Status and payment</h2>
    <dl class="kv">
      <div><dt>Payment method</dt><dd>${paymentLabel(order.payment_method)}</dd></div>
      ${order.payment_ref ? h`<div><dt>PayHere payment ID</dt><dd>${order.payment_ref}</dd></div>` : ''}
    </dl>
    <form method="post" class="stack">
      ${csrf(ctx)}
      <label>Order status
        <select name="status">${Object.entries(ORDER_STATUSES).map(([k, l]) => h`<option value="${k}"${selected(order.status === k)}>${l}</option>`)}</select>
        <span class="hint">Cancelling an order adds its items back to stock.</span>
      </label>
      <label>Payment status
        <select name="payment_status">${Object.entries(PAYMENT_STATUSES).map(([k, l]) => h`<option value="${k}"${selected(order.payment_status === k)}>${l}</option>`)}</select>
      </label>
      <label>Private notes
        <textarea name="admin_note" rows="6" placeholder="Courier tracking number, payment slip received, etc.">${order.admin_note}</textarea>
        <span class="hint">Only you can see these.</span>
      </label>
      <button class="btn btn-primary" type="submit">Save order</button>
    </form>
    <p class="small muted">Customer’s order page: <a href="${orderPath(order)}" target="_blank" rel="noopener">open</a></p>
    ${mailReady(s)
      ? h`<form method="post" class="resend">${csrf(ctx)}<input type="hidden" name="action" value="send_emails">
        <button class="btn" type="submit">Send the order email again</button>
        <p class="hint">Goes to you${order.email && s.email_customer === '1' ? ` and ${order.email}` : ''}. The result is added to the private notes.</p></form>`
      : h`<p class="small muted">Order emails are off. <a href="/admin/settings#email">Set them up</a></p>`}
  </section>
</div>`);
}

/* ---------- Products ---------- */
export async function products(ctx) {
  const db = ctx.db;
  const catFilter = int(ctx.q('c'));
  if (ctx.req.method === 'POST') {
    const back = '/admin/products' + (catFilter ? `?c=${catFilter}` : '');
    const bad = await postGuard(ctx, back);
    if (bad) return bad;
    const stmts = [];
    let skipped = 0;
    for (const [k, v] of ctx.form.entries()) {
      const m = /^price\[(\d+)\]$/.exec(k);
      if (!m) continue;
      const pid = int(m[1]);
      const price = String(v).replace(/\D+/g, '');
      const stock = String(ctx.form.get(`stock[${pid}]`) ?? '').replace(/\D+/g, '');
      if (!price || !stock) { skipped++; continue; }
      stmts.push(db.prepare(`UPDATE products SET price = ?, stock = ?, is_active = ?, updated_at = ${NOW} WHERE id = ?`)
        .bind(int(price), int(stock), ctx.form.has(`active[${pid}]`) ? 1 : 0, pid));
    }
    if (stmts.length) await db.batch(stmts);
    ctx.flash(skipped ? 'error' : 'success', skipped ? `Saved, but ${skipped} row(s) had an empty price or stock and were skipped.` : 'Prices, stock and visibility saved.');
    return ctx.redirect(back);
  }
  const { results: cats } = await db.prepare('SELECT * FROM categories ORDER BY sort_order, name').all();
  const { results } = await db.prepare(`SELECT p.*, c.name AS category_name FROM products p LEFT JOIN categories c ON c.id = p.category_id
    ${catFilter ? 'WHERE p.category_id = ?' : ''} ORDER BY c.sort_order, p.sort_order, p.name`).bind(...(catFilter ? [catFilter] : [])).all();
  const list = await attachImages(db, results);

  return adminPage(ctx, 'Products', 'products', h`
<div class="page-head"><h1>Products</h1><a class="btn btn-primary" href="/admin/products/new">Add a product</a></div>
<div class="toolbar"><nav class="tabs" aria-label="Filter by category">
  <a href="/admin/products"${!catFilter ? raw(' aria-current="page"') : ''}>All</a>
  ${cats.map((c) => h`<a href="/admin/products?c=${c.id}"${catFilter === c.id ? raw(' aria-current="page"') : ''}>${c.name}</a>`)}
</nav></div>
${list.length ? h`<form method="post" class="card card-flush">
  ${csrf(ctx)}
  <p class="card-note">Change prices and stock right here, then save. Open a product to edit its photos, description and details.</p>
  <table class="table">
    <thead><tr><th>Product</th><th>Category</th><th class="num">Price (Rs)</th><th class="num">In stock</th><th>Visible</th><th><span class="visually-hidden">Edit</span></th></tr></thead>
    <tbody>${list.map((p) => h`<tr${p.is_active ? '' : raw(' class="row-off"')}>
      <td><div class="prod-cell"><img src="${imageUrl(p.image)}" alt="" width="48" height="48">
        <span><a href="/admin/products/${p.id}"><strong>${p.name}</strong></a>${p.is_featured ? h`<br><span class="small muted">On the home page banner</span>` : ''}</span></div></td>
      <td>${p.category_name || 'None'}</td>
      <td class="num"><input class="input-num" type="text" inputmode="numeric" name="price[${p.id}]" value="${p.price}" aria-label="Price of ${p.name}"></td>
      <td class="num"><input class="input-num input-sm" type="text" inputmode="numeric" name="stock[${p.id}]" value="${p.stock}" aria-label="Stock of ${p.name}"></td>
      <td><label class="switch"><input type="checkbox" name="active[${p.id}]" value="1"${checked(p.is_active)}><span class="visually-hidden">Show ${p.name} in the store</span></label></td>
      <td class="row-links"><a href="/admin/products/${p.id}">Edit</a><a href="${productUrl(p)}" target="_blank" rel="noopener">View</a></td>
    </tr>`)}</tbody>
  </table>
  <div class="card-foot"><button class="btn btn-primary" type="submit">Save changes</button></div>
</form>` : h`<div class="card"><p>No products here yet.</p><p><a class="btn btn-primary" href="/admin/products/new">Add your first product</a></p></div>`}`);
}

function sniffImage(bytes) {
  const b = bytes;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg'];
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ['image/png', 'png'];
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return ['image/webp', 'webp'];
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return ['image/gif', 'gif'];
  return null;
}

export async function productEdit(ctx) {
  const db = ctx.db;
  let id = ctx.params.id === 'new' ? 0 : int(ctx.params.id);
  const { results: cats } = await db.prepare('SELECT * FROM categories ORDER BY sort_order, name').all();
  let product = {
    id: 0, category_id: cats[0]?.id ?? null, name: '', slug: '', brand: '', short_code: '', scale: '', size: '', price: '', compare_price: 0,
    stock: 0, specs: '', description: '', is_featured: 0, is_active: 1, sort_order: 0,
  };
  if (id) {
    const row = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first();
    if (!row) { ctx.flash('error', 'That product doesn’t exist.'); return ctx.redirect('/admin/products'); }
    product = row;
  }
  const errors = {};

  if (ctx.req.method === 'POST') {
    const bad = await postGuard(ctx, id ? `/admin/products/${id}` : '/admin/products/new');
    if (bad) return bad;

    if (ctx.f('action') === 'delete' && id) {
      const { results: imgs } = await db.prepare('SELECT path FROM product_images WHERE product_id = ?').bind(id).all();
      const stmts = [db.prepare('DELETE FROM product_images WHERE product_id = ?').bind(id), db.prepare('DELETE FROM products WHERE id = ?').bind(id)];
      for (const im of imgs) if (!im.path.startsWith('seed-')) stmts.push(db.prepare('DELETE FROM media WHERE key = ?').bind(im.path));
      await db.batch(stmts);
      ctx.flash('success', `“${product.name}” was deleted. Past orders still show its name and price.`);
      return ctx.redirect('/admin/products');
    }

    const input = {
      name: ctx.f('name').slice(0, 120),
      slug: slugify(ctx.f('slug') || ctx.f('name')),
      category_id: int(ctx.f('category_id')) || null,
      brand: ctx.f('brand').slice(0, 60),
      short_code: ctx.f('short_code').slice(0, 12),
      scale: ctx.f('scale').slice(0, 20),
      size: ctx.f('size').slice(0, 30),
      price: ctx.f('price').replace(/\D+/g, ''),
      compare_price: int(ctx.f('compare_price').replace(/\D+/g, '')),
      stock: ctx.f('stock').replace(/\D+/g, '') || '0',
      specs: ctx.fRaw('specs').trim().slice(0, 3000),
      description: ctx.fRaw('description').trim().slice(0, 8000),
      is_featured: ctx.has('is_featured') ? 1 : 0,
      is_active: ctx.has('is_active') ? 1 : 0,
      sort_order: int(ctx.f('sort_order')),
    };
    if (!input.name) errors.name = 'Enter a product name.';
    if (!input.price) errors.price = 'Enter a price in rupees.';
    if (await db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').bind(input.slug, id).first()) {
      errors.slug = 'Another product already uses this web address. Change it slightly.';
    }

    if (!Object.keys(errors).length) {
      const vals = [input.category_id, input.name, input.slug, input.brand, input.short_code, input.scale, input.size, int(input.price),
        input.compare_price, int(input.stock), input.specs, input.description, input.is_featured, input.is_active, input.sort_order];
      if (id) {
        await db.prepare(`UPDATE products SET category_id=?, name=?, slug=?, brand=?, short_code=?, scale=?, size=?, price=?, compare_price=?, stock=?,
          specs=?, description=?, is_featured=?, is_active=?, sort_order=?, updated_at=${NOW} WHERE id=?`).bind(...vals, id).run();
      } else {
        const r = await db.prepare(`INSERT INTO products (category_id, name, slug, brand, short_code, scale, size, price, compare_price, stock, specs,
          description, is_featured, is_active, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(...vals).run();
        id = r.meta.last_row_id;
      }

      // Photo actions: make main / remove
      const op = ctx.f('img_op');
      const m = /^(main|del):(\d+)$/.exec(op);
      if (m) {
        const img = await db.prepare('SELECT * FROM product_images WHERE id = ? AND product_id = ?').bind(int(m[2]), id).first();
        if (img && m[1] === 'del') {
          const stmts = [db.prepare('DELETE FROM product_images WHERE id = ?').bind(img.id)];
          if (!img.path.startsWith('seed-')) stmts.push(db.prepare('DELETE FROM media WHERE key = ?').bind(img.path));
          await db.batch(stmts);
        } else if (img) {
          await db.batch([
            db.prepare('UPDATE product_images SET sort_order = sort_order + 1 WHERE product_id = ?').bind(id),
            db.prepare('UPDATE product_images SET sort_order = 0 WHERE id = ?').bind(img.id),
          ]);
        }
      }

      // New photos (the admin page shrinks them in the browser before upload)
      let next = (await db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM product_images WHERE product_id = ?').bind(id).first()).n;
      for (const file of ctx.form.getAll('images')) {
        if (typeof file === 'string' || !file || file.size === 0) continue;
        const name = file.name || 'photo';
        if (file.size > MAX_MEDIA_BYTES) { ctx.flash('error', `“${name}” is too large (over 1.9 MB). Try a smaller photo.`); continue; }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const kind = sniffImage(bytes);
        if (!kind) { ctx.flash('error', `“${name}” isn’t a JPG, PNG or WebP image.`); continue; }
        const key = `p${id}-${randomHex(6)}.${kind[1]}`;
        await db.batch([
          db.prepare('INSERT INTO media (key, content_type, data) VALUES (?, ?, ?)').bind(key, kind[0], bytes.buffer),
          db.prepare('INSERT INTO product_images (product_id, path, sort_order) VALUES (?, ?, ?)').bind(id, key, next++),
        ]);
      }
      ctx.flash('success', !op ? 'Product saved.' : op.startsWith('del') ? 'Photo removed.' : 'Main photo updated.');
      return ctx.redirect(`/admin/products/${id}`);
    }
    product = { ...product, ...input };
  }

  const { results: images } = id ? await db.prepare('SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order, id').bind(id).all() : { results: [] };
  const fe = (k) => (errors[k] ? h`<span class="field-error">${errors[k]}</span>` : '');

  return adminPage(ctx, id ? `Edit ${product.name}` : 'Add a product', 'products', h`
<p class="back"><a href="/admin/products">All products</a></p>
<div class="page-head">
  <h1>${id ? product.name : 'Add a product'}</h1>
  ${id && product.is_active ? h`<a class="btn" href="${productUrl(product)}" target="_blank" rel="noopener">View in store</a>` : ''}
</div>
${Object.keys(errors).length ? h`<div class="flash flash-error" role="alert">Check the highlighted fields and save again.</div>` : ''}
<form method="post" enctype="multipart/form-data" class="edit-grid" data-product-form>
  ${csrf(ctx)}
  <div class="col">
    <section class="card stack">
      <h2>Details</h2>
      <label>Product name <input name="name" required value="${product.name}" data-slug-source placeholder="Emirates Airbus A380">${fe('name')}</label>
      <div class="row-2">
        <label>Category
          <select name="category_id"><option value="">No category</option>
            ${cats.map((c) => h`<option value="${c.id}"${selected(Number(product.category_id) === c.id)}>${c.name}</option>`)}
          </select>
        </label>
        <label>Brand or airline <input name="brand" value="${product.brand}" placeholder="Emirates, SriLankan, Porsche…"></label>
      </div>
      <div class="row-3">
        <label>Short code <input name="short_code" maxlength="12" value="${product.short_code}" placeholder="A380"><span class="hint">Shown in large letters behind the product on the home page.</span></label>
        <label>Scale <input name="scale" value="${product.scale}" placeholder="1:64, 1:200…"><span class="hint">Shown only on this product’s page.</span></label>
        <label>Size <input name="size" value="${product.size}" placeholder="7 cm, 30 cm…"><span class="hint">Shown only on this product’s page.</span></label>
      </div>
      <label>Specifications
        <textarea name="specs" rows="5" placeholder="${'Material: Die-cast metal\nStand: Included\nBox: Original packaging'}">${product.specs}</textarea>
        <span class="hint">One per line, as “Label: value”. Shown as a table on the product page.</span>
      </label>
      <label>Description
        <textarea name="description" rows="7">${product.description}</textarea>
        <span class="hint">Leave a blank line between paragraphs. Start lines with “- ” for a bullet list.</span>
      </label>
    </section>
    <section class="card">
      <h2>Photos</h2>
      ${images.length ? h`<ul class="photo-grid">${images.map((img, i) => h`<li>
        <img src="${imageUrl(img.path)}" alt="Photo ${i + 1}" width="160" height="160">
        ${i === 0 ? h`<span class="photo-main">Main photo</span>` : h`<button type="submit" name="img_op" value="main:${img.id}" class="link">Make main</button>`}
        <button type="submit" name="img_op" value="del:${img.id}" class="link link-danger" data-confirm="Remove this photo?">Remove</button>
      </li>`)}</ul>` : h`<p class="muted">No photos yet. The main photo is the one shown in the shop.</p>`}
      <label class="upload">
        <span>Add photos</span>
        <input type="file" name="images" accept="image/jpeg,image/png,image/webp" multiple data-upload-preview>
        <span class="hint">JPG, PNG or WebP. For the floating look on product cards, use a PNG with a transparent background (remove.bg can make one). Large photos are shrunk automatically. Photos upload when you save.</span>
      </label>
      <div class="upload-preview" data-preview></div>
    </section>
  </div>
  <div class="col">
    <section class="card stack">
      <h2>Price and stock</h2>
      <label>Price (Rs) <input name="price" inputmode="numeric" required value="${product.price}" placeholder="3000">${fe('price')}</label>
      <label><span class="label-text">Was price (Rs) <span class="optional">optional</span></span><input name="compare_price" inputmode="numeric" value="${Number(product.compare_price) || ''}"><span class="hint">Shows the old price crossed out, for sales.</span></label>
      <label>In stock <input name="stock" inputmode="numeric" value="${product.stock}"><span class="hint">Set to 0 to show “Sold out”. Stock goes down automatically when orders are placed.</span></label>
    </section>
    <section class="card stack">
      <h2>Visibility</h2>
      <label class="check"><input type="checkbox" name="is_active" value="1"${checked(Number(product.is_active))}> Show in the store</label>
      <label class="check"><input type="checkbox" name="is_featured" value="1"${checked(Number(product.is_featured))}> Show in the home page banner</label>
      <label>Sort order <input name="sort_order" inputmode="numeric" value="${product.sort_order}"><span class="hint">Lower numbers show first.</span></label>
      <label>Web address <input name="slug" value="${product.slug}" data-slug-target placeholder="made from the name">${fe('slug')}<span class="hint">/product/<strong data-slug-preview>${product.slug || 'your-product'}</strong></span></label>
    </section>
    <div class="sticky-save"><button class="btn btn-primary btn-block" type="submit">${id ? 'Save product' : 'Create product'}</button></div>
  </div>
</form>
${id ? h`<form method="post" class="danger-zone">
  ${csrf(ctx)}<input type="hidden" name="action" value="delete">
  <p><strong>Delete this product</strong><br><span class="muted">To take it off the store for now, untick “Show in the store” instead.</span></p>
  <button class="btn btn-danger" type="submit" data-confirm="Delete “${product.name}” permanently? This can’t be undone.">Delete product</button>
</form>` : ''}`);
}

/* ---------- Categories ---------- */
export async function categories(ctx) {
  const db = ctx.db;
  if (ctx.req.method === 'POST') {
    const bad = await postGuard(ctx, '/admin/categories');
    if (bad) return bad;
    const action = ctx.f('action');
    const cid = int(ctx.f('id'));
    const name = ctx.f('name').slice(0, 60);
    const slug = slugify(ctx.f('slug') || name);
    if (action === 'delete' && cid) {
      const n = (await db.prepare('SELECT COUNT(*) AS n FROM products WHERE category_id = ?').bind(cid).first()).n;
      if (n > 0) ctx.flash('error', `This category still has ${n} product(s). Move them to another category first, or hide the category instead.`);
      else { await db.prepare('DELETE FROM categories WHERE id = ?').bind(cid).run(); ctx.flash('success', 'Category deleted.'); }
      return ctx.redirect('/admin/categories');
    }
    const back = '/admin/categories' + (cid ? `?edit=${cid}` : '');
    if (!name) { ctx.flash('error', 'Enter a category name.'); return ctx.redirect(back); }
    if (await db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').bind(slug, cid).first()) {
      ctx.flash('error', `Another category already uses the web address “${slug}”.`);
      return ctx.redirect(back);
    }
    const vals = [name, slug, ctx.f('description').slice(0, 400), int(ctx.f('sort_order')), ctx.has('is_active') ? 1 : 0];
    if (action === 'update' && cid) {
      await db.prepare('UPDATE categories SET name = ?, slug = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?').bind(...vals, cid).run();
      ctx.flash('success', `“${name}” saved.`);
    } else {
      await db.prepare('INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)').bind(...vals).run();
      ctx.flash('success', `“${name}” added. It shows in the store menu now.`);
    }
    return ctx.redirect('/admin/categories');
  }
  const { results: cats } = await db.prepare('SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS n FROM categories c ORDER BY sort_order, name').all();
  const editing = cats.find((c) => c.id === int(ctx.q('edit'))) || null;

  return adminPage(ctx, 'Categories', 'categories', h`
<div class="page-head"><h1>Categories</h1></div>
<p class="muted lede-sm">Categories appear in the store menu. A category with no products shows a “coming soon” page that invites customers to request a model on WhatsApp.</p>
<div class="grid-2">
  <div class="card card-flush"><table class="table">
    <thead><tr><th>Category</th><th class="num">Products</th><th>Visible</th><th><span class="visually-hidden">Actions</span></th></tr></thead>
    <tbody>${cats.map((c) => h`<tr${c.is_active ? '' : raw(' class="row-off"')}>
      <td><strong>${c.name}</strong><br><span class="small muted">${c.description}</span></td>
      <td class="num">${c.n}</td><td>${c.is_active ? 'Yes' : 'Hidden'}</td>
      <td class="row-links"><a href="/admin/categories?edit=${c.id}">Edit</a><a href="/admin/products?c=${c.id}">Products</a></td>
    </tr>`)}</tbody>
  </table></div>
  <section class="card">
    <h2>${editing ? `Edit “${editing.name}”` : 'Add a category'}</h2>
    <form method="post" class="stack">
      ${csrf(ctx)}
      <input type="hidden" name="action" value="${editing ? 'update' : 'create'}">
      <input type="hidden" name="id" value="${editing?.id || 0}">
      <label>Name <input name="name" required value="${editing?.name || ''}" placeholder="Diecast cars"></label>
      <label>Description <textarea name="description" rows="3" placeholder="Die-cast cars from…">${editing?.description || ''}</textarea></label>
      <div class="row-2">
        <label>Sort order <input name="sort_order" inputmode="numeric" value="${editing ? editing.sort_order : cats.length + 1}"></label>
        <label>Web address <input name="slug" value="${editing?.slug || ''}" placeholder="made from the name"></label>
      </div>
      <label class="check"><input type="checkbox" name="is_active" value="1"${checked(editing ? editing.is_active : 1)}> Show in the store menu</label>
      <div class="actions">
        <button class="btn btn-primary" type="submit">${editing ? 'Save category' : 'Add category'}</button>
        ${editing ? h`<a class="btn" href="/admin/categories">Cancel</a>` : ''}
      </div>
    </form>
    ${editing ? h`<form method="post" class="inline-danger">${csrf(ctx)}
      <input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="${editing.id}">
      <button class="link link-danger" type="submit" data-confirm="Delete the “${editing.name}” category?">Delete this category</button>
    </form>` : ''}
  </section>
</div>`);
}

/* ---------- Settings ---------- */
export async function settings(ctx) {
  const errors = [];
  let form = { ...ctx.settings };
  if (ctx.req.method === 'POST') {
    const bad = await postGuard(ctx, '/admin/settings');
    if (bad) return bad;
    if (ctx.f('action') === 'test_email') {
      const to = adminRecipients(ctx.settings);
      const problem = to.length ? await sendMail(ctx.settings, { to, ...testEmail(ctx) }) : 'there’s no address to send to. Fill in “Send new orders to” and save.';
      if (problem) ctx.flash('error', `The test email wasn’t sent: ${problem}`);
      else ctx.flash('success', `Test email sent to ${to.join(', ')}. If it isn’t there in a minute, check the spam folder.`);
      return ctx.redirect('/admin/settings#email');
    }
    const text = (k, max = 300) => ctx.f(k).slice(0, max);
    const long = (k, max = 5000) => ctx.fRaw(k).trim().slice(0, max);
    const num = (k) => String(Math.max(0, int(ctx.f(k).replace(/\D+/g, ''))));
    const flag = (k) => (ctx.has(k) ? '1' : '0');
    const v = {
      store_name: text('store_name', 40), tagline: text('tagline', 120), whatsapp: text('whatsapp', 20), phone_display: text('phone_display', 30),
      email: text('email', 120), site_url: text('site_url', 120).replace(/\/+$/, ''), announcement: text('announcement', 160),
      low_stock_threshold: num('low_stock_threshold'), hero_title: text('hero_title', 120), hero_text: long('hero_text', 300),
      order_email: text('order_email', 300), email_from: text('email_from', 120), email_customer: flag('email_customer'),
      delivery_fee: num('delivery_fee'), delivery_fee_extra: num('delivery_fee_extra'), free_delivery_over: num('free_delivery_over'), delivery_time: text('delivery_time', 60),
      cod_enabled: flag('cod_enabled'), bank_enabled: flag('bank_enabled'), bank_details: long('bank_details', 600),
      payhere_enabled: flag('payhere_enabled'), payhere_sandbox: flag('payhere_sandbox'), payhere_merchant_id: ctx.f('payhere_merchant_id').replace(/\D+/g, ''),
      about_text: long('about_text'), shipping_text: long('shipping_text'), returns_text: long('returns_text'), privacy_text: long('privacy_text', 8000),
      facebook: text('facebook', 200), instagram: text('instagram', 200), tiktok: text('tiktok', 200),
    };
    const secret = ctx.f('payhere_merchant_secret');
    if (secret) v.payhere_merchant_secret = secret.slice(0, 200);
    if (ctx.has('payhere_clear_secret')) v.payhere_merchant_secret = '';

    // Both boxes accept the plain code or the whole snippet Google shows
    const gaIn = ctx.f('ga_id');
    const verifyIn = ctx.f('google_verify');
    v.ga_id = (gaIn.match(/\bG-[A-Z0-9]{4,20}\b/i) || [''])[0].toUpperCase();
    v.google_verify = (verifyIn.match(/content\s*=\s*["']([\w-]{20,100})["']/) || verifyIn.match(/^(?:google-site-verification=)?([\w-]{20,100})$/) || ['', ''])[1];
    if (gaIn && !v.ga_id) { errors.push('The Google Analytics Measurement ID should look like G-ABC1234567.'); v.ga_id = gaIn.slice(0, 60); }
    if (verifyIn && !v.google_verify) { errors.push('The Search Console code isn’t right. Copy the whole HTML tag that Google shows you.'); v.google_verify = verifyIn.slice(0, 200); }

    const mailKey = ctx.f('resend_api_key');
    if (mailKey) v.resend_api_key = mailKey.slice(0, 200);
    if (ctx.has('resend_clear_key')) v.resend_api_key = '';

    if (!v.store_name) errors.push('Enter a store name.');
    if (v.order_email && !v.order_email.split(/[,;\s]+/).filter(Boolean).every(isEmail)) errors.push('“Send new orders to” needs a valid email address. Separate more than one with commas.');
    if (v.email_from && !isEmail(v.email_from)) errors.push('The “Send from” address isn’t valid.');
    if (mailKey && !/^re_[\w-]+$/.test(mailKey)) errors.push('That doesn’t look like a Resend API key. It starts with re_');
    if (waDigits(v.whatsapp).length < 11) errors.push('Enter the WhatsApp number with country code, like +94 76 161 3423.');
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) errors.push('The email address isn’t valid.');
    if (v.site_url && !/^https?:\/\/[^\s/]+(\/\S*)?$/.test(v.site_url)) errors.push('Website address should look like https://ceyvola.com');
    for (const k of ['facebook', 'instagram', 'tiktok']) if (v[k] && !v[k].startsWith('https://')) errors.push(`${k[0].toUpperCase() + k.slice(1)} link should start with https://`);
    if (v.bank_enabled === '1' && !v.bank_details) errors.push('Add your bank details, or untick bank transfer.');
    const secretAfter = v.payhere_merchant_secret ?? ctx.settings.payhere_merchant_secret;
    if (v.payhere_enabled === '1' && (!v.payhere_merchant_id || !secretAfter)) errors.push('Card payments need both your PayHere Merchant ID and Merchant Secret.');
    if (v.cod_enabled !== '1' && v.bank_enabled !== '1' && v.payhere_enabled !== '1') errors.push('Turn on at least one payment method so customers can check out.');

    if (!errors.length) {
      await saveSettings(ctx.db, v);
      ctx.flash('success', 'Settings saved.');
      return ctx.redirect('/admin/settings');
    }
    form = { ...form, ...v };
  }
  const hasSecret = !!ctx.settings.payhere_merchant_secret;
  const hasMailKey = !!ctx.settings.resend_api_key;
  const on = (k) => checked(form[k] === '1');

  return adminPage(ctx, 'Settings', 'settings', h`
<div class="page-head"><h1>Settings</h1></div>
${errors.length ? h`<div class="flash flash-error" role="alert"><strong>Nothing was saved yet.</strong>${errors.map((e) => h`<br>${e}`)}</div>` : ''}
<nav class="tabs jump" aria-label="Settings sections">
  <a href="#store">Store</a><a href="#home">Home page</a><a href="#delivery">Delivery</a><a href="#email">Order emails</a><a href="#payments">Payments</a><a href="#analytics">Analytics</a><a href="#pages">Pages</a><a href="#social">Social</a>
</nav>
<form method="post" class="settings stack-lg">
  ${csrf(ctx)}
  <section class="card stack" id="store">
    <h2>Store details</h2>
    <div class="row-2">
      <label>Store name <input name="store_name" required value="${form.store_name}"></label>
      <label>Tagline <input name="tagline" value="${form.tagline}"><span class="hint">Used in the footer and search results.</span></label>
    </div>
    <div class="row-2">
      <label>WhatsApp number <input name="whatsapp" required value="${form.whatsapp}" placeholder="+94761613423"><span class="hint">Orders and enquiries open a chat with this number.</span></label>
      <label>Number as shown on the site <input name="phone_display" value="${form.phone_display}" placeholder="076 161 3423"></label>
    </div>
    <div class="row-2">
      <label>Email <input name="email" type="email" value="${form.email}"></label>
      <label>Website address <input name="site_url" value="${form.site_url}" placeholder="https://ceyvola.com"><span class="hint">Leave blank to detect it automatically.</span></label>
    </div>
    <label>Announcement bar <input name="announcement" value="${form.announcement}"><span class="hint">The dark strip at the very top of every page. Leave blank to hide it.</span></label>
    <label>“Only a few left” below <input name="low_stock_threshold" inputmode="numeric" value="${form.low_stock_threshold}"><span class="hint">When stock is at or below this, the product shows “Only X left”.</span></label>
  </section>
  <section class="card stack" id="home">
    <h2>Home page</h2>
    <label>Headline <input name="hero_title" value="${form.hero_title}"></label>
    <label>Intro text <textarea name="hero_text" rows="3">${form.hero_text}</textarea></label>
    <p class="hint">The banner shows up to 4 products ticked “Show in the home page banner”.</p>
  </section>
  <section class="card stack" id="delivery">
    <h2>Delivery</h2>
    <div class="row-2">
      <label>Delivery charge for 1 product (Rs) <input name="delivery_fee" inputmode="numeric" value="${form.delivery_fee}" data-fee-first></label>
      <label>Add for each extra product (Rs) <input name="delivery_fee_extra" inputmode="numeric" value="${form.delivery_fee_extra}" data-fee-extra></label>
    </div>
    <div>
      <p class="hint">Customers will pay this for delivery. Two of the same product count as 2 products.</p>
      ${feeTable(form)}
    </div>
    <div class="row-2">
      <label>Free delivery over (Rs) <input name="free_delivery_over" inputmode="numeric" value="${form.free_delivery_over}"><span class="hint">0 turns this off.</span></label>
      <label>Delivery time <input name="delivery_time" value="${form.delivery_time}" placeholder="2–4 working days"></label>
    </div>
  </section>
  <section class="card stack" id="email">
    <h2>Order emails <span class="badge ${mailReady(ctx.settings) ? 'badge-delivered' : ''}">${mailReady(ctx.settings) ? 'On' : 'Not set up'}</span></h2>
    <p class="hint">When an order is placed, you get an email with the details. The customer gets a confirmation too, if they gave an email address. Card orders are emailed once the payment goes through.</p>
    <div class="row-2">
      <label>Send new orders to <input name="order_email" value="${form.order_email}" placeholder="${form.email}" autocomplete="off"><span class="hint">Your own inbox. Blank uses the store email. Separate more than one with commas.</span></label>
      <label>Send from <input name="email_from" value="${form.email_from}" placeholder="orders@ceyvola.com" autocomplete="off"><span class="hint">Must use the domain you verified in Resend.</span></label>
    </div>
    <label class="check"><input type="checkbox" name="email_customer" value="1"${on('email_customer')}> Send customers an order confirmation</label>
    <fieldset class="sub">
      <legend>Connect Resend</legend>
      <p class="hint">Resend is the service that delivers the emails. Its free plan covers 100 emails a day. Create an account at resend.com, open Domains, add ceyvola.com and copy the records it shows into your domain’s DNS. Once the domain says Verified, open API Keys, create a key with sending access and paste it here.</p>
      <label>Resend API key <input type="password" name="resend_api_key" value="" autocomplete="new-password" placeholder="${hasMailKey ? 'Saved. Leave blank to keep it' : 're_…'}">
        ${hasMailKey ? h`<span class="check small"><input type="checkbox" name="resend_clear_key" value="1"> Remove saved key</span>` : ''}
      </label>
      ${mailReady(ctx.settings) ? h`<div class="actions"><button class="btn" type="submit" form="test-email">Send a test email</button><span class="hint">Uses your saved settings, so save any changes first.</span></div>` : ''}
    </fieldset>
  </section>
  <section class="card stack" id="payments">
    <h2>Payments</h2>
    <label class="check"><input type="checkbox" name="cod_enabled" value="1"${on('cod_enabled')}> Cash on delivery</label>
    <label class="check"><input type="checkbox" name="bank_enabled" value="1"${on('bank_enabled')}> Bank transfer</label>
    <label>Bank details <textarea name="bank_details" rows="4" placeholder="${'Bank: …\nAccount name: …\nAccount number: …\nBranch: …'}">${form.bank_details}</textarea><span class="hint">Shown to customers after they place a bank transfer order.</span></label>
    <fieldset class="sub">
      <legend>Card payments with PayHere</legend>
      <p class="hint">In your PayHere account, open Integrations from the side menu. Copy your Merchant ID, then click “Add Domain/App”, enter ceyvola.com and request approval (up to 24 hours). Once approved, copy the Merchant Secret shown next to the domain. Test with a sandbox.payhere.lk account and sandbox mode first.</p>
      <label class="check"><input type="checkbox" name="payhere_enabled" value="1"${on('payhere_enabled')}> Accept card payments</label>
      <label class="check"><input type="checkbox" name="payhere_sandbox" value="1"${on('payhere_sandbox')}> Sandbox (test) mode, no real money is charged</label>
      <div class="row-2">
        <label>Merchant ID <input name="payhere_merchant_id" inputmode="numeric" value="${form.payhere_merchant_id}" autocomplete="off"></label>
        <label>Merchant Secret <input type="password" name="payhere_merchant_secret" value="" autocomplete="new-password" placeholder="${hasSecret ? 'Saved. Leave blank to keep it' : 'Paste from PayHere'}">
          ${hasSecret ? h`<span class="check small"><input type="checkbox" name="payhere_clear_secret" value="1"> Remove saved secret</span>` : ''}
        </label>
      </div>
      <p class="hint">PayHere sends payment results to <code>${ctx.abs('/payhere/notify')}</code>. Orders are marked paid automatically.</p>
    </fieldset>
  </section>
  <section class="card stack" id="analytics">
    <h2>Analytics</h2>
    <p class="hint">The dashboard already counts your visitors and orders. Google adds where people come from, what they search for and which pages they read.</p>
    <label>Google Analytics Measurement ID <input name="ga_id" value="${form.ga_id}" placeholder="G-ABC1234567" autocomplete="off" spellcheck="false">
      <span class="hint">At analytics.google.com, create an account and a property for your store, then add a “Web” data stream for your website address. The ID is shown on the stream’s page. Product views, carts, checkouts and orders are sent automatically. Customer names, numbers and addresses are not.</span></label>
    <label>Google Search Console code <input name="google_verify" value="${form.google_verify}" placeholder='&lt;meta name="google-site-verification" content="…" /&gt;' autocomplete="off" spellcheck="false">
      <span class="hint">At search.google.com/search-console, add your website as a “URL prefix”, choose “HTML tag” and paste the tag here. Save, then click Verify there and submit <code>${ctx.abs('/sitemap.xml')}</code> under Sitemaps.</span></label>
  </section>
  <section class="card stack" id="pages">
    <h2>Pages</h2>
    <p class="hint">Leave a blank line between paragraphs. Start lines with “- ” for a bullet list, or a line with “## ” for a heading.</p>
    <label>About us <textarea name="about_text" rows="5">${form.about_text}</textarea></label>
    <label>Delivery <textarea name="shipping_text" rows="5">${form.shipping_text}</textarea></label>
    <label>Returns <textarea name="returns_text" rows="5">${form.returns_text}</textarea></label>
    <label>Privacy <textarea name="privacy_text" rows="9">${form.privacy_text}</textarea><span class="hint">Google Analytics requires a privacy page. A section about visitor counts is added below this text automatically.</span></label>
  </section>
  <section class="card stack" id="social">
    <h2>Social links</h2>
    <div class="row-3">
      <label>Facebook <input name="facebook" value="${form.facebook}" placeholder="https://facebook.com/…"></label>
      <label>Instagram <input name="instagram" value="${form.instagram}" placeholder="https://instagram.com/…"></label>
      <label>TikTok <input name="tiktok" value="${form.tiktok}" placeholder="https://tiktok.com/@…"></label>
    </div>
  </section>
  <div class="sticky-save sticky-bar"><button class="btn btn-primary" type="submit">Save settings</button></div>
</form>
<form method="post" id="test-email">${csrf(ctx)}<input type="hidden" name="action" value="test_email"></form>`);
}

/* ---------- Account ---------- */
export async function account(ctx) {
  const errors = [];
  if (ctx.req.method === 'POST') {
    const bad = await postGuard(ctx, '/admin/account');
    if (bad) return bad;
    const row = await ctx.db.prepare('SELECT * FROM admins WHERE id = ?').bind(ctx.admin.id).first();
    const username = ctx.f('username');
    const pw = ctx.fRaw('password');
    if (!(await verifyPassword(ctx.fRaw('current'), row.password_hash))) errors.push('Your current password is incorrect.');
    if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) errors.push('Username must be 3–40 letters, numbers, dots, dashes or underscores.');
    if (pw && pw.length < 10) errors.push('New password must be at least 10 characters.');
    if (pw && pw !== ctx.fRaw('confirm')) errors.push('The new passwords don’t match.');
    if (!errors.length) {
      const stmts = [ctx.db.prepare('UPDATE admins SET username = ? WHERE id = ?').bind(username, ctx.admin.id)];
      if (pw) {
        stmts.push(ctx.db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), ctx.admin.id));
        // Sign out other devices
        stmts.push(ctx.db.prepare('DELETE FROM sessions WHERE admin_id = ? AND token_hash != ?').bind(ctx.admin.id, ctx.admin.tokenHash));
      }
      await ctx.db.batch(stmts);
      ctx.flash('success', pw ? 'Account updated. Use your new password next time you sign in.' : 'Account updated.');
      return ctx.redirect('/admin/account');
    }
  }
  return adminPage(ctx, 'Account', 'account', h`
<div class="page-head"><h1>Your account</h1></div>
${errors.length ? h`<div class="flash flash-error" role="alert">${errors.map((e, i) => h`${i ? raw('<br>') : ''}${e}`)}</div>` : ''}
<section class="card narrow">
  <form method="post" class="stack">
    ${csrf(ctx)}
    <label>Username <input name="username" required autocomplete="username" value="${ctx.admin.username}"></label>
    <label><span class="label-text">New password <span class="optional">leave blank to keep your current one</span></span><input type="password" name="password" minlength="10" autocomplete="new-password"></label>
    <label>Confirm new password <input type="password" name="confirm" minlength="10" autocomplete="new-password"></label>
    <label>Current password <input type="password" name="current" required autocomplete="current-password"><span class="hint">Needed to save any change.</span></label>
    <button class="btn btn-primary" type="submit">Save account</button>
  </form>
</section>`);
}
