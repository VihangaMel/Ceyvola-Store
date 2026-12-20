// Numbers behind the dashboard: date ranges, sales, best sellers, and the daily visitor counts.
import { colomboNow } from './util.js';

/** Orders that count as sales: not cancelled, not refunded, and card orders only once they're paid. */
export const SALE = `o.status != 'cancelled' AND o.payment_status NOT IN ('failed', 'refunded') AND (o.payment_method != 'card' OR o.payment_status = 'paid')`;

export const RANGES = {
  '7d': { tab: '7 days', name: 'last 7 days', before: 'the 7 days before', none: 'None in the 7 days before', days: 7, bucket: 'day' },
  '30d': { tab: '30 days', name: 'last 30 days', before: 'the 30 days before', none: 'None in the 30 days before', days: 30, bucket: 'day' },
  '12w': { tab: '12 weeks', name: 'last 12 weeks', before: 'the 12 weeks before', none: 'None in the 12 weeks before', days: 84, bucket: 'week' },
  '12m': { tab: '12 months', name: 'last 12 months', before: 'a year earlier', none: 'None a year earlier', bucket: 'month' },
};
export const rangeKey = (v) => (RANGES[v] ? v : '30d');

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const ms = (day) => Date.parse(day + 'T00:00:00Z');
const addDays = (day, n) => iso(ms(day) + n * DAY);
const addMonths = (day, n) => { const d = new Date(ms(day)); return iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)); };
const fmt = (day, opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(new Date(ms(day)));

/** Start and end of a range (end is exclusive), the period before it, and the bars to draw. */
export function buildRange(key, today = colomboNow().toISOString().slice(0, 10)) {
  const r = RANGES[key];
  const end = addDays(today, 1);
  const buckets = [];
  if (r.bucket === 'month') {
    const start = addMonths(today, -11);
    for (let i = 0; i < 12; i++) {
      const from = addMonths(start, i);
      buckets.push({ from, to: addMonths(from, 1), label: fmt(from, { month: 'short' }), title: fmt(from, { month: 'long', year: 'numeric' }), show: true });
    }
    const prevStart = addMonths(start, -12);
    // Same day last year, so an unfinished month is compared with the same part of that month
    const d = new Date(ms(today));
    const prevEnd = iso(Math.min(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate() + 1), ms(start)));
    return { key, ...r, start, end, prevStart, prevEnd, buckets };
  }
  const start = addDays(today, 1 - r.days);
  const step = r.bucket === 'week' ? 7 : 1;
  const n = r.days / step;
  const every = n <= 7 ? 1 : n <= 12 ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const from = addDays(start, i * step);
    const last = addDays(from, step - 1);
    buckets.push({
      from, to: addDays(from, step), show: (n - 1 - i) % every === 0,
      label: n <= 7 ? fmt(from, { weekday: 'short' }) : fmt(from, { day: 'numeric', month: 'short' }),
      title: step === 1 ? fmt(from, { weekday: 'short', day: 'numeric', month: 'short' })
        : `${fmt(from, { day: 'numeric', month: 'short' })} to ${fmt(last, { day: 'numeric', month: 'short' })}`,
    });
  }
  return { key, ...r, start, end, prevStart: addDays(start, -r.days), prevEnd: start, buckets };
}

const sum = (rows, k) => rows.reduce((t, r) => t + Number(r[k] || 0), 0);
const within = (rows, from, to) => rows.filter((r) => r.day >= from && r.day < to);

export async function loadStats(db, range) {
  const [daily, items, best, districts, payments] = (await db.batch([
    db.prepare(`SELECT substr(o.created_at, 1, 10) AS day, COUNT(*) AS orders, SUM(o.total) AS sales FROM orders o
      WHERE ${SALE} AND o.created_at >= ? AND o.created_at < ? GROUP BY day`).bind(range.prevStart, range.end),
    db.prepare(`SELECT substr(o.created_at, 1, 10) AS day, SUM(i.qty) AS qty FROM order_items i JOIN orders o ON o.id = i.order_id
      WHERE ${SALE} AND o.created_at >= ? AND o.created_at < ? GROUP BY day`).bind(range.prevStart, range.end),
    db.prepare(`SELECT COALESCE(p.name, MAX(i.name)) AS name, i.product_id AS id, SUM(i.qty) AS n, SUM(i.qty * i.price) AS sales
      FROM order_items i JOIN orders o ON o.id = i.order_id LEFT JOIN products p ON p.id = i.product_id
      WHERE ${SALE} AND o.created_at >= ? AND o.created_at < ? GROUP BY COALESCE(i.product_id, i.name) ORDER BY n DESC, sales DESC LIMIT 6`).bind(range.start, range.end),
    db.prepare(`SELECT o.district AS name, COUNT(*) AS n FROM orders o WHERE ${SALE} AND o.created_at >= ? AND o.created_at < ?
      GROUP BY o.district ORDER BY n DESC, name`).bind(range.start, range.end),
    db.prepare(`SELECT o.payment_method AS name, COUNT(*) AS n FROM orders o WHERE ${SALE} AND o.created_at >= ? AND o.created_at < ?
      GROUP BY o.payment_method ORDER BY n DESC`).bind(range.start, range.end),
  ])).map((r) => r.results);

  // Visitor counts live in their own table. Until `npm run db:migrate` has added it, the rest still works.
  let visits = [];
  let visitsReady = true;
  let countingSince = '';
  try {
    const [rows, first] = await db.batch([
      db.prepare('SELECT * FROM daily_stats WHERE day >= ? AND day < ?').bind(range.prevStart, range.end),
      db.prepare('SELECT MIN(day) AS day FROM daily_stats'),
    ]);
    visits = rows.results;
    countingSince = first.results[0]?.day || '';
  } catch { visitsReady = false; }

  const period = (from, to) => {
    const d = within(daily, from, to);
    const v = within(visits, from, to);
    const sales = sum(d, 'sales');
    const orders = sum(d, 'orders');
    return {
      sales, orders, average: orders ? sales / orders : 0, products: sum(within(items, from, to), 'qty'),
      visitors: sum(v, 'visitors'), carts: sum(v, 'carts'), checkouts: sum(v, 'checkouts'), placed: sum(v, 'orders'), whatsapp: sum(v, 'whatsapp'),
    };
  };

  const top = districts.slice(0, 5);
  const rest = districts.slice(5);
  if (rest.length === 1) top.push(rest[0]);
  else if (rest.length) top.push({ name: `${rest.length} other districts`, n: sum(rest, 'n') });

  return {
    now: period(range.start, range.end),
    before: period(range.prevStart, range.prevEnd),
    bars: range.buckets.map((b) => ({ ...b, ...period(b.from, b.to) })),
    best, districts: top, payments, visitsReady,
    // Set when counting began partway through the comparison, which would make any change look bigger than it is
    countingSince: countingSince && countingSince > range.prevStart ? fmt(countingSince, { day: 'numeric', month: 'short', year: 'numeric' }) : '',
  };
}

/* ---------- Counting visits ---------- */
const STEPS = { visit: 'visitors', cart: 'carts', checkout: 'checkouts', order: 'orders', whatsapp: 'whatsapp' };
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit/i;

/** Adds one to today's totals for each step the browser reports. The browser sends a step once per day. */
export async function countVisit(ctx) {
  const done = new Response(null, { status: 204 });
  const origin = ctx.req.headers.get('Origin');
  if (origin !== ctx.url.origin || ctx.cookies.cv_admin || BOT.test(ctx.req.headers.get('User-Agent') || '')) return done;
  const cols = [...new Set((await ctx.req.text()).slice(0, 80).split(','))].map((s) => (Object.hasOwn(STEPS, s) ? STEPS[s] : '')).filter(Boolean);
  if (!cols.length) return done;
  const sql = `INSERT INTO daily_stats (day, ${cols.join(', ')}) VALUES (date('now', '+330 minutes'), ${cols.map(() => 1).join(', ')})
    ON CONFLICT(day) DO UPDATE SET ${cols.map((c) => `${c} = ${c} + 1`).join(', ')}`;
  ctx.exec.waitUntil(ctx.db.prepare(sql).run().catch((e) => console.error('Visit not counted', String(e?.message || e))));
  return done;
}
