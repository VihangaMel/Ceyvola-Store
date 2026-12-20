// Dashboard charts, drawn on the server as plain HTML so there's no chart library to load.
import { h, raw } from '../lib/html.js';
import { money } from '../lib/util.js';

const count = (n) => Math.round(n).toLocaleString('en-US');
const plural = (n, one, many = one + 's') => `${count(n)} ${n === 1 ? one : many}`;

/** Round axis steps: 4 or 5 gridlines at 1, 2, 2.5 or 5 times a power of ten */
function axis(max, whole) {
  const m = Math.max(max, whole ? 4 : 0) || 4000;
  const rough = m / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((x) => x >= rough && (!whole || Number.isInteger(x)));
  const top = Math.ceil(m / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return { top, ticks };
}
const tick = (v, top) => (top >= 1e6 ? `${+(v / 1e6).toFixed(2)}M` : top >= 10000 ? `${+(v / 1000).toFixed(1)}K` : count(v)).replace(/^0[KM]$/, '0');

const METRICS = {
  sales: { label: 'Sales', format: money, empty: 'No sales in the ' },
  orders: { label: 'Orders', format: (n) => plural(n, 'order'), empty: 'No orders in the ' },
  visitors: { label: 'Visitors', format: (n) => plural(n, 'visitor'), empty: 'No visitors counted in the ' },
};

function columns(bars, key, range, hidden) {
  const m = METRICS[key];
  const max = Math.max(...bars.map((b) => b[key]));
  const { top, ticks } = axis(max, key !== 'sales');
  const peak = bars.findIndex((b) => b[key] === max);
  const edge = (i) => (i < bars.length * 0.12 ? ' at-start' : i > bars.length * 0.88 ? ' at-end' : '');
  return h`<div class="plot" data-plot="${key}"${hidden ? raw(' hidden') : ''}>
    <div class="plot-area" tabindex="0" role="img" aria-label="${m.label}, ${range.name}. Highest: ${max > 0 ? `${m.format(max)}, ${bars[peak].title}` : 'none yet'}. Use the arrow keys to read each bar, or open the table below.">
      ${ticks.map((t) => h`<span class="grid-line" style="bottom:${raw(((t / top) * 100).toFixed(2))}%"><i>${tick(t, top)}</i></span>`)}
      <div class="bars-row">
        ${bars.map((b, i) => h`<span class="band" data-i="${i}"><b style="height:${raw(((b[key] / top) * 100).toFixed(2))}%">${i === peak && max > 0 ? h`<em class="peak${edge(i)}">${key === 'sales' ? money(b[key]) : count(b[key])}</em>` : ''}</b></span>`)}
      </div>
      ${max > 0 ? '' : h`<p class="plot-empty">${m.empty}${range.name}</p>`}
    </div>
    <div class="x-axis" aria-hidden="true">${bars.map((b) => h`<span>${b.show ? h`<i>${b.label}</i>` : ''}</span>`)}</div>
  </div>`;
}

/** Sales, orders and visitors over time. One chart at a time, because their scales don't compare. */
export function trendChart(bars, range) {
  const keys = Object.keys(METRICS);
  const per = { day: 'per day', week: 'per week', month: 'per month' }[range.bucket];
  const tips = bars.map((b) => ({ t: b.title, r: [[money(b.sales), 'sales'], [count(b.orders), b.orders === 1 ? 'order' : 'orders'], [count(b.visitors), b.visitors === 1 ? 'visitor' : 'visitors']] }));
  return h`<figure class="chart" data-trend>
    <figcaption class="chart-head">
      <h2><span data-trend-title>Sales</span> ${per}</h2>
      <div class="seg" role="group" aria-label="Show">${keys.map((k, i) => h`<button type="button" data-metric="${k}" aria-pressed="${i === 0 ? 'true' : 'false'}">${METRICS[k].label}</button>`)}</div>
    </figcaption>
    ${keys.map((k, i) => columns(bars, k, range, i > 0))}
    <div class="tip" data-tip hidden></div>
    <p class="visually-hidden" aria-live="polite" data-tip-live></p>
    <script type="application/json" data-tips>${raw(JSON.stringify(tips).replace(/</g, '\\u003c'))}</script>
    <details class="as-table"><summary>Show as a table</summary>
      <table class="table"><thead><tr><th>${{ day: 'Day', week: 'Week', month: 'Month' }[range.bucket]}</th><th class="num">Sales</th><th class="num">Orders</th><th class="num">Visitors</th></tr></thead>
      <tbody>${[...bars].reverse().map((b) => h`<tr><td>${b.title}</td><td class="num">${money(b.sales)}</td><td class="num">${count(b.orders)}</td><td class="num">${count(b.visitors)}</td></tr>`)}</tbody></table>
    </details>
  </figure>`;
}

/** Ranked bars: one row per item, largest first. Every value is printed, so no table is needed. */
export function rankedBars(rows, { label = (r) => r.name, note = null, unit = '', empty }) {
  if (!rows.length) return h`<p class="muted">${empty}</p>`;
  const max = Math.max(...rows.map((r) => r.n), 1);
  return h`<ul class="ranked">${rows.map((r) => h`<li>
    <span class="ranked-name">${label(r)}${note ? h` <small>${note(r)}</small>` : ''}</span><span class="ranked-n">${count(r.n)}${unit}</span>
    <span class="ranked-track"><b style="width:${raw(((r.n / max) * 100).toFixed(2))}%"></b></span>
  </li>`)}</ul>`;
}

/** How many visitors reach each step on the way to an order */
export function funnel(now) {
  const pct = (n) => { const p = (n / now.visitors) * 100; return `${p > 0 && p < 10 ? p.toFixed(1) : Math.round(p)}%`; };
  const rows = [['Visited the store', now.visitors], ['Added to cart', now.carts], ['Started checkout', now.checkouts], ['Placed an order', now.placed]];
  return h`<ul class="ranked">${rows.map(([name, n], i) => h`<li>
    <span class="ranked-name">${name}${i ? h` <small>${pct(n)} of visitors</small>` : ''}</span><span class="ranked-n">${count(n)}</span>
    <span class="ranked-track"><b style="width:${raw(Math.min(100, (n / now.visitors) * 100).toFixed(2))}%"></b></span>
  </li>`)}</ul>`;
}

/** A headline number with its change from the period before */
export function kpi(label, value, now, before, range, note = '') {
  let change;
  if (note) change = h`<span class="kpi-d">${note}</span>`;
  else if (!before && !now) change = h`<span class="kpi-d">None yet</span>`;
  else if (!before) change = h`<span class="kpi-d">${range.none}</span>`;
  else {
    const p = Math.round(((now - before) / before) * 100);
    change = p === 0 ? h`<span class="kpi-d">Same as ${range.before}</span>`
      : h`<span class="kpi-d"><strong class="${p > 0 ? 'text-go' : 'text-stop'}">${p > 0 ? 'Up' : 'Down'} ${count(Math.abs(p))}%</strong> on ${range.before}</span>`;
  }
  return h`<div class="kpi"><span class="kpi-l">${label}</span><span class="kpi-n">${value}</span>${change}</div>`;
}
export { count, plural };
