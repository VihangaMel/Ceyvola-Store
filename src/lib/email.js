// Order emails, sent through Resend (https://resend.com/docs/api-reference/emails/send-email).
// The API key is stored with the other settings in the database and is only ever read on the server.
import { h, raw, nl2br } from './html.js';
import { money, fmtDate, orderPath, orderWhatsappText, paymentLabel, waLink, waDigits } from './util.js';

const API = 'https://api.resend.com/emails';
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;
const NOW = "datetime('now','+330 minutes')";

export const isEmail = (v) => EMAIL.test(String(v || '').trim());

/** Where new-order emails go: the "Send new orders to" setting, or the store email if that's blank. */
export const adminRecipients = (s) =>
  String(s.order_email || s.email || '').split(/[,;\s]+/).map((x) => x.trim()).filter(isEmail).slice(0, 5);

export const mailReady = (s) => String(s.resend_api_key || '').trim() !== '' && isEmail(s.email_from);
export const customerMailReady = (s) => mailReady(s) && s.email_customer === '1';

/** Sends one email. Returns '' when it was accepted, or a short reason when it wasn't. */
export async function sendMail(s, { to, subject, html, text, replyTo, idempotencyKey }) {
  if (!mailReady(s)) return 'email isn’t set up yet';
  const name = String(s.store_name).replace(/["<>\r\n]/g, '').trim();
  const payload = JSON.stringify({
    from: `${name} <${s.email_from.trim()}>`, to: [].concat(to), subject, html: String(html), text,
    ...(replyTo ? { reply_to: replyTo } : {}),
  });
  let reason = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1200));
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${s.resend_api_key.trim()}`,
          'Content-Type': 'application/json',
          'User-Agent': 'ceyvola-store/1.0',
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
        body: payload,
      });
      if (res.ok) return '';
      const body = await res.json().catch(() => ({}));
      reason = String(body.message || `Resend answered with error ${res.status}`).slice(0, 200);
      if (res.status !== 429 && res.status < 500) return reason; // trying again wouldn't help
    } catch (e) {
      reason = `couldn’t reach Resend (${String(e?.message || e).slice(0, 120)})`;
    }
  }
  return reason;
}

/**
 * Emails a placed order to the store and, if they gave an address, to the customer.
 * Never throws, so it's safe in waitUntil(). The outcome is added to the order's private notes.
 */
export async function sendOrderEmails(ctx, orderId, { again = false } = {}) {
  const s = ctx.settings;
  const result = { sent: [], failed: [] };
  if (!mailReady(s)) return result;
  try {
    const order = await ctx.db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    if (!order) return result;
    const { results: items } = await ctx.db.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(orderId).all();
    const suffix = again ? `-${Date.now()}` : '';
    const jobs = [];
    const admins = adminRecipients(s);
    if (admins.length) {
      jobs.push(['you', { to: admins, replyTo: isEmail(order.email) ? order.email : undefined, idempotencyKey: `order-${order.access_key}-admin${suffix}`, ...adminEmail(ctx, order, items) }]);
    }
    if (customerMailReady(s) && isEmail(order.email)) {
      jobs.push(['the customer', { to: order.email, replyTo: isEmail(s.email) ? s.email : admins[0], idempotencyKey: `order-${order.access_key}-customer${suffix}`, ...customerEmail(ctx, order, items) }]);
    }
    for (const [who, mail] of jobs) {
      const problem = await sendMail(s, mail);
      if (problem) result.failed.push(`${who}: ${problem}`);
      else result.sent.push(who);
    }
    const lines = [];
    if (result.sent.length) lines.push(`Order email sent to ${result.sent.join(' and ')}`);
    for (const f of result.failed) lines.push(`Order email NOT sent to ${f}`);
    if (lines.length) {
      const stamp = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16).replace('T', ' ');
      await ctx.db.prepare(`UPDATE orders SET admin_note = TRIM(admin_note || char(10) || ?, char(10)), updated_at = ${NOW} WHERE id = ?`)
        .bind(lines.map((l) => `${stamp} ${l}`).join('\n'), orderId).run();
    }
    if (result.failed.length) console.error('Order email problem', order.ref, result.failed.join(' | '));
  } catch (e) {
    console.error('Order emails failed', e);
    result.failed.push(String(e?.message || e));
  }
  return result;
}

export function testEmail(ctx) {
  const s = ctx.settings;
  return {
    subject: `Test email from your ${s.store_name} store`,
    html: shell(s, {
      preheader: 'Order emails are working.',
      body: h`${title('Order emails are working')}${para('New orders will arrive at this address. Customers who give an email at checkout get their own confirmation.')}`,
    }),
    text: 'Order emails are working.\n\nNew orders will arrive at this address. Customers who give an email at checkout get their own confirmation.',
  };
}

/* ---------- The two order emails ---------- */
function customerEmail(ctx, order, items) {
  const s = ctx.settings;
  const first = order.customer_name.trim().split(/\s+/)[0];
  const link = ctx.abs(orderPath(order));
  const wa = waLink(s, orderWhatsappText(order, items, s));
  const paid = order.payment_status === 'paid';
  const total = money(order.total);
  let pay;
  if (paid) pay = `We’ve received your payment of ${total}.`;
  else if (order.payment_method === 'cod') pay = `Pay ${total} in cash to the courier when your order arrives.`;
  else if (order.payment_method === 'bank') pay = `Transfer ${total} to the account below and use ${order.ref} as the reference. Then send us the payment slip on WhatsApp.`;
  else pay = 'We’ll confirm how to pay when you message us your order.';
  const bank = order.payment_method === 'bank' && !paid ? String(s.bank_details || '').trim() : '';
  const next = paid
    ? 'We’re getting it ready now and will message you on WhatsApp when it ships.'
    : 'Please confirm it on WhatsApp so we can pack and send it.';

  return {
    subject: `We’ve got your order ${order.ref}`,
    html: shell(s, {
      preheader: `${total}, ${paymentLabel(order.payment_method).toLowerCase()}. ${next}`,
      body: h`
        ${title(`Thanks, ${first}. We’ve got your order.`)}
        ${para(h`Your order number is <strong>${order.ref}</strong>. ${next}`)}
        <p style="margin:0 0 28px">${paid ? button(link, 'View your order') : h`${button(wa, 'Confirm on WhatsApp', '#117A45')} &nbsp; ${textLink(link, 'View your order')}`}</p>
        ${itemsTable(order, items)}
        ${sub('Payment')}${para(pay)}${bank ? h`<p style="margin:0 0 20px;padding:14px 16px;background:#EAF0F6;border-radius:6px;font-weight:600">${nl2br(bank)}</p>` : ''}
        ${sub('Delivery to')}${para(address(order))}
        ${para(`Delivery usually takes ${s.delivery_time} after we confirm your order.`)}
        ${para(h`Something not right? Reply to this email or message us on WhatsApp at <a href="${waLink(s)}" style="color:#0A64A8">${s.phone_display}</a>.`)}`,
    }),
    text: [
      `Thanks, ${first}. We’ve got your order.`, '', `Order number: ${order.ref}`, next, '',
      ...itemLines(order, items), '', `Payment: ${paymentLabel(order.payment_method)}`, pay, ...(bank ? ['', bank] : []), '',
      'Delivery to:', ...addressLines(order), '',
      ...(paid ? [] : [`Confirm on WhatsApp: ${wa}`]), `View your order: ${link}`,
    ].join('\n'),
  };
}

function adminEmail(ctx, order, items) {
  const s = ctx.settings;
  const qty = items.reduce((n, i) => n + i.qty, 0);
  const link = ctx.abs(`/admin/orders/${order.id}`);
  const wa = waLink(s, `Hi ${order.customer_name.split(' ')[0]}, this is ${s.store_name} about your order ${order.ref}.`, waDigits(order.phone));
  const pay = `${paymentLabel(order.payment_method)}${order.payment_status === 'paid' ? ', paid' : ', not paid yet'}`;
  const when = fmtDate(order.created_at, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return {
    subject: `New order ${order.ref}: ${money(order.total)}, ${order.district}`,
    html: shell(s, {
      preheader: `${order.customer_name}, ${qty} ${qty === 1 ? 'product' : 'products'}, ${pay}`,
      body: h`
        ${title(`New order ${order.ref}`)}
        ${para(`Placed ${when} by ${order.customer_name}.`)}
        <p style="margin:0 0 28px">${button(link, 'Open the order')} &nbsp; ${textLink(wa, 'WhatsApp the customer')}</p>
        ${itemsTable(order, items)}
        ${sub('Payment')}${para(pay)}
        ${sub('Deliver to')}${para(address(order))}
        ${order.email ? para(h`Email: <a href="mailto:${order.email}" style="color:#0A64A8">${order.email}</a>`) : para('This customer didn’t give an email address.')}
        ${order.notes ? h`${sub('Customer’s note')}${para(nl2br(order.notes))}` : ''}`,
    }),
    text: [
      `New order ${order.ref}`, `Placed ${when} by ${order.customer_name}`, '', ...itemLines(order, items), '',
      `Payment: ${pay}`, '', 'Deliver to:', ...addressLines(order), order.email ? `Email: ${order.email}` : 'No email given',
      ...(order.notes ? ['', `Customer’s note: ${order.notes}`] : []), '', `Open the order: ${link}`,
    ].join('\n'),
  };
}

/* ---------- Building blocks (inline styles: email apps ignore stylesheets) ---------- */
const FONT = "'Hanken Grotesk',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
const title = (t) => h`<h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;font-weight:700;color:#10264A">${t}</h1>`;
const sub = (t) => h`<h2 style="margin:28px 0 6px;font-size:17px;line-height:1.3;font-weight:700;color:#10264A">${t}</h2>`;
const para = (t) => h`<p style="margin:0 0 14px">${t}</p>`;
const button = (href, label, bg = '#10264A') => h`<a href="${href}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:${bg};color:#ffffff;font-weight:600;text-decoration:none">${label}</a>`;
const textLink = (href, label) => h`<a href="${href}" style="display:inline-block;padding:13px 0;color:#0A64A8;font-weight:600">${label}</a>`;
const address = (o) => h`${o.customer_name}<br>${nl2br(o.address)}<br>${o.city}, ${o.district}<br>${o.phone}`;
const addressLines = (o) => [o.customer_name, o.address, `${o.city}, ${o.district}`, o.phone];
const itemLines = (o, items) => [
  ...items.map((i) => `${i.name} x ${i.qty}: ${money(i.price * i.qty)}`),
  `Subtotal: ${money(o.subtotal)}`, `Delivery: ${Number(o.delivery_fee) > 0 ? money(o.delivery_fee) : 'Free'}`, `Total: ${money(o.total)}`,
];

function itemsTable(order, items) {
  const row = (a, b, strong = false) => h`<tr>
    <td style="padding:${strong ? '12px' : '6px'} 12px ${strong ? '0' : '6px'} 0;${raw(strong ? 'font-size:19px;font-weight:700;' : 'color:#4B5D7A;')}">${a}</td>
    <td align="right" style="padding:${strong ? '12px' : '6px'} 0 ${strong ? '0' : '6px'};white-space:nowrap;${raw(strong ? 'font-size:19px;font-weight:700;' : '')}">${b}</td></tr>`;
  return h`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:16px;line-height:1.45;color:#10264A">
    ${items.map((i) => h`<tr>
      <td style="padding:12px 12px 12px 0;border-bottom:1px solid #D9E1EA"><strong>${i.name}</strong><br><span style="color:#4B5D7A">${i.qty} × ${money(i.price)}</span></td>
      <td align="right" valign="top" style="padding:12px 0;border-bottom:1px solid #D9E1EA;white-space:nowrap">${money(i.price * i.qty)}</td></tr>`)}
    <tr><td colspan="2" style="height:8px;line-height:8px;font-size:0">&nbsp;</td></tr>
    ${row('Subtotal', money(order.subtotal))}
    ${row('Delivery', Number(order.delivery_fee) > 0 ? money(order.delivery_fee) : 'Free')}
    ${row('Total', money(order.total), true)}
  </table>`;
}

function shell(s, { preheader, body }) {
  return h`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#EAF0F6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF0F6"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border-radius:10px;overflow:hidden">
    <tr><td style="padding:20px 28px;background:#2AA3EE;color:#10264A;font-family:${raw(FONT)};font-size:20px;font-weight:700">${s.store_name}</td></tr>
    <tr><td style="padding:30px 28px 24px;font-family:${raw(FONT)};font-size:16px;line-height:1.55;color:#10264A">${body}</td></tr>
  </table>
  <p style="margin:18px 0 0;font-family:${raw(FONT)};font-size:13px;line-height:1.5;color:#4B5D7A">${s.store_name}, Sri Lanka</p>
</td></tr></table>
</body></html>`;
}
