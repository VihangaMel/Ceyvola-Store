import { h, raw, esc } from './html.js';

export const DEFAULT_SETTINGS = {
  store_name: 'Ceyvola',
  tagline: 'Die-cast scale models, delivered across Sri Lanka',
  whatsapp: '+94761613423',
  phone_display: '076 161 3423',
  email: 'info@ceyvola.com',
  site_url: '',
  announcement: 'Islandwide delivery. Cash on delivery available.',
  hero_title: 'Big machines, shelf size.',
  hero_text: 'Scale models for collectors and gift givers, delivered to every district in Sri Lanka.',
  delivery_fee: '400',
  delivery_fee_extra: '100',
  free_delivery_over: '0',
  delivery_time: '2–4 working days',
  cod_enabled: '1',
  bank_enabled: '0',
  bank_details: '',
  payhere_enabled: '0',
  payhere_sandbox: '1',
  payhere_merchant_id: '',
  payhere_merchant_secret: '',
  order_email: '',
  email_from: 'orders@ceyvola.com',
  email_customer: '1',
  resend_api_key: '',
  ga_id: '',
  google_verify: '',
  low_stock_threshold: '3',
  facebook: '',
  instagram: '',
  tiktok: '',
  about_text: 'Ceyvola is a Sri Lankan store for die-cast scale models. We started with airliners from the airlines that fly in and out of Colombo, and we’re adding die-cast cars and more collectibles soon.\n\nEvery model is checked before it’s packed, and we deliver to every district in Sri Lanka.',
  shipping_text: 'We deliver to all 25 districts in Sri Lanka by courier.\n\n- Delivery usually takes 2–4 working days after your order is confirmed.\n- The delivery charge depends on how many products you order. You’ll see it in your cart before you place the order.\n- We’ll message you on WhatsApp when your order is on its way.',
  privacy_text: 'This page explains what we collect when you use our store, and why.\n\n## When you order\n\nWe ask for your name, mobile number, delivery address and, if you choose to give it, your email address. We use them to deliver your order, to contact you about it and to keep a record of the sale. We don’t sell your details or use them for advertising.\n\n## Who else sees them\n\n- The courier gets your name, phone number and address so they can deliver.\n- The companies that run our website, our emails and our card payments handle your details only to provide those services to us. We never see or store your card number.\n- WhatsApp handles the messages you send us there.\n\n## Your choices\n\nYou can ask us to show you, correct or delete the details we hold about you. Message us on WhatsApp or email us, and include your order number if you have one. We may need to keep some order records for our accounts.',
  returns_text: 'If your model arrives damaged or isn’t what you ordered, message us on WhatsApp within 48 hours of delivery with a photo of the item and the box. We’ll arrange a replacement or a refund.\n\nModels must be unused and in their original packaging.',
};

export const DISTRICTS = ['Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha',
  'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale',
  'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya'];

export const ORDER_STATUSES = { new: 'New', confirmed: 'Confirmed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled' };
export const PAYMENT_STATUSES = { unpaid: 'Unpaid', paid: 'Paid', failed: 'Payment failed', refunded: 'Refunded' };

export const money = (n) => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-US');
export const int = (v) => { const n = parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : 0; };
export const digitsOnly = (v) => String(v ?? '').replace(/\D+/g, '');

export function slugify(s) {
  const out = String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return out || 'item';
}

export function listOr(items) {
  if (items.length <= 1) return items[0] || '';
  return items.slice(0, -1).join(', ') + ' or ' + items[items.length - 1];
}

export function parseSpecs(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(':');
    return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ['', l];
  });
}

/** A product's specifications, including its Scale and Size fields if they aren't already in the list. */
export function productSpecs(p) {
  const specs = parseSpecs(p.specs);
  const has = (...names) => specs.some(([k]) => names.includes(k.toLowerCase()));
  const extra = [];
  if (String(p.scale || '').trim() && !has('scale')) extra.push(['Scale', p.scale]);
  if (String(p.size || '').trim() && !has('size', 'length')) extra.push(['Size', p.size]);
  return [...extra, ...specs];
}

/** Paragraphs from text with blank-line breaks; lines starting with "- " become a list, and "## " a heading. */
export function formatText(text) {
  const blocks = String(text || '').replace(/\r/g, '').trim().split(/\n\s*\n/);
  return raw(blocks.map((b) => {
    const lines = b.trim().split('\n');
    if (lines.length === 1 && lines[0].startsWith('## ')) return '<h2>' + esc(lines[0].slice(3).trim()) + '</h2>';
    if (lines.length && lines.every((l) => l.trim().startsWith('- '))) {
      return '<ul>' + lines.map((l) => '<li>' + esc(l.trim().slice(2)) + '</li>').join('') + '</ul>';
    }
    return b.trim() ? '<p>' + esc(b.trim()).replace(/\n/g, '<br>') + '</p>' : '';
  }).join(''));
}

/** Sri Lankan mobile number as 0XXXXXXXXX, or '' if invalid. */
export function normalizePhone(rawPhone) {
  let d = digitsOnly(rawPhone);
  if (d.startsWith('0094')) d = d.slice(4);
  else if (d.startsWith('94') && d.length === 11) d = d.slice(2);
  if (d.length === 9) d = '0' + d;
  return /^0\d{9}$/.test(d) ? d : '';
}

export function waDigits(phone) {
  let d = digitsOnly(phone);
  if (d.startsWith('0') && d.length === 10) d = '94' + d.slice(1);
  return d;
}

export const waLink = (settings, text = '', phone = null) =>
  'https://wa.me/' + waDigits(phone ?? settings.whatsapp) + (text ? '?text=' + encodeURIComponent(text) : '');

export const productUrl = (p) => '/product/' + encodeURIComponent(p.slug);
export const categoryUrl = (c) => '/shop/' + encodeURIComponent(c.slug);

export function imageUrl(path) {
  if (!path) return '/assets/img/placeholder.svg';
  if (path.startsWith('seed-') || path.startsWith('cut-')) return '/uploads/products/' + encodeURIComponent(path);
  return '/media/' + encodeURIComponent(path);
}

/** Transparent-background photos (PNG/WebP) float on a backdrop; ordinary photos fill their frame. */
export const isCutout = (path) => !!path && /\.(png|webp)$/i.test(path);

export function stockState(p, s) {
  const stock = Number(p.stock);
  const low = Math.max(1, int(s.low_stock_threshold));
  if (stock <= 0) return { key: 'out', label: 'Sold out' };
  if (stock <= low) return { key: 'low', label: `Only ${stock} left` };
  return { key: 'in', label: 'In stock' };
}

/** Delivery for an order: one charge for the first product, plus a smaller one for each product after it. */
export function deliveryFeeFor(subtotal, qty, s) {
  if (qty <= 0) return 0;
  const free = Math.max(0, int(s.free_delivery_over));
  if (free > 0 && subtotal >= free) return 0;
  return Math.max(0, int(s.delivery_fee)) + Math.max(0, int(s.delivery_fee_extra)) * (qty - 1);
}

/** The delivery charge in words, e.g. "Rs 400 for one product, plus Rs 100 for each extra product." */
export function deliveryText(s) {
  const first = Math.max(0, int(s.delivery_fee));
  const extra = Math.max(0, int(s.delivery_fee_extra));
  const free = Math.max(0, int(s.free_delivery_over));
  if (!first && !extra) return 'Free delivery on every order.';
  const base = extra > 0
    ? `${first > 0 ? money(first) : 'Free'} for one product, plus ${money(extra)} for each extra product.`
    : `${money(first)} per order, however many products you buy.`;
  return free > 0 ? `${base} Free on orders over ${money(free)}.` : base;
}

/** Backdrop colour a product keeps on the home page and its own page. */
const PAPERS = ['azure', 'sand', 'sea', 'cloud'];
export const paperFor = (p) => PAPERS[(Math.max(1, Number(p.id) || 1) - 1) % PAPERS.length];

export function payhereReady(s) {
  return s.payhere_enabled === '1' && s.payhere_merchant_id.trim() !== '' && s.payhere_merchant_secret.trim() !== '';
}

export function paymentMethods(s) {
  const m = {};
  if (s.cod_enabled === '1') m.cod = ['Cash on delivery', 'Pay the courier in cash when your order arrives.'];
  if (s.bank_enabled === '1' && s.bank_details.trim() !== '') m.bank = ['Bank transfer', 'We’ll show our bank details after you place the order.'];
  if (payhereReady(s)) m.card = ['Card payment', 'Pay securely online with Visa, Mastercard, Amex or eZ Cash through PayHere.'];
  return m;
}

export const paymentLabel = (k) => ({ cod: 'Cash on delivery', bank: 'Bank transfer', card: 'Card (PayHere)', whatsapp: 'Arranged on WhatsApp' })[k] || k;

export function orderWhatsappText(order, items, s) {
  const lines = [`Hi ${s.store_name}, I’d like to confirm my order.`, '', `Order: ${order.ref}`];
  for (const it of items) lines.push(`- ${it.name} x ${it.qty} = ${money(it.price * it.qty)}`);
  lines.push(`Delivery: ${Number(order.delivery_fee) > 0 ? money(order.delivery_fee) : 'Free'}`);
  lines.push(`Total: ${money(order.total)}`);
  lines.push(`Payment: ${paymentLabel(order.payment_method)}`);
  lines.push('');
  lines.push(`Name: ${order.customer_name}`);
  lines.push(`Phone: ${order.phone}`);
  lines.push(`Address: ${order.address}, ${order.city}, ${order.district}`);
  if (String(order.notes || '').trim()) lines.push(`Note: ${order.notes}`);
  return lines.join('\n');
}

export const orderPath = (o) => `/order/${encodeURIComponent(o.ref)}?key=${encodeURIComponent(o.access_key)}`;

/** Format a stored Sri Lanka time ("YYYY-MM-DD HH:MM:SS") */
export function fmtDate(stored, opts) {
  const d = new Date(String(stored).replace(' ', 'T') + 'Z');
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(d);
}

/** Current Sri Lanka time as a Date whose UTC fields hold local values */
export const colomboNow = () => new Date(Date.now() + 330 * 60 * 1000);

export function randomHex(bytes = 16) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string compare */
export function safeEqual(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export { h, raw, esc };
