// PayHere Checkout API (https://support.payhere.lk/api-&-mobile-sdk/checkout-api).
// The merchant secret stays on the server: the hash is built here.
import { createHash } from 'node:crypto';
import { safeEqual } from './util.js';

const md5 = (s) => createHash('md5').update(s).digest('hex').toUpperCase();

export const payhereCheckoutUrl = (s) =>
  s.payhere_sandbox === '1' ? 'https://sandbox.payhere.lk/pay/checkout' : 'https://www.payhere.lk/pay/checkout';

export const payhereAmount = (n) => (Math.round(Number(n) * 100) / 100).toFixed(2);

export function payhereHash(s, orderId, amount, currency = 'LKR') {
  return md5(s.payhere_merchant_id.trim() + orderId + payhereAmount(amount) + currency + md5(s.payhere_merchant_secret.trim()));
}

export function payhereVerify(s, p) {
  const secret = s.payhere_merchant_secret.trim();
  if (!secret) return false;
  const local = md5((p.merchant_id || '') + (p.order_id || '') + (p.payhere_amount || '') + (p.payhere_currency || '') + (p.status_code || '') + md5(secret));
  return safeEqual(local, String(p.md5sig || '').toUpperCase());
}

export function payhereFields(ctx, order) {
  const s = ctx.settings;
  const [first, ...rest] = order.customer_name.trim().split(/\s+/);
  const back = `/order/${encodeURIComponent(order.ref)}?key=${encodeURIComponent(order.access_key)}`;
  return {
    merchant_id: s.payhere_merchant_id.trim(),
    return_url: ctx.abs(back + '&paid=1'),
    cancel_url: ctx.abs(back + '&cancelled=1'),
    notify_url: ctx.abs('/payhere/notify'),
    order_id: order.ref,
    items: `${s.store_name} order ${order.ref}`,
    currency: 'LKR',
    amount: payhereAmount(order.total),
    first_name: first || order.customer_name,
    last_name: rest.join(' ') || '-',
    email: order.email,
    phone: order.phone,
    address: order.address,
    city: order.city,
    country: 'Sri Lanka',
    hash: payhereHash(s, order.ref, order.total, 'LKR'),
  };
}
