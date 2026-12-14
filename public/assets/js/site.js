/* Ceyvola storefront script: cart, product gallery, departures board. */
(() => {
  'use strict';
  const base = document.body.dataset.base || '';
  const KEY = 'ceyvola_cart_v1';
  const MAX_QTY = 20;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (n) => 'Rs ' + Math.round(n).toLocaleString('en-US');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---------- Cart storage ---------- */
  let memoryCart = [];
  const cart = {
    read() {
      try {
        const v = JSON.parse(localStorage.getItem(KEY) || '[]');
        return Array.isArray(v) ? v.filter((i) => i && Number(i.id) > 0 && Number(i.qty) > 0).map((i) => ({ id: Number(i.id), qty: Math.min(MAX_QTY, Number(i.qty)) })) : [];
      } catch (e) { return memoryCart; }
    },
    write(items, bump = false) {
      try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { memoryCart = items; }
      updateCount(bump);
    },
    add(id, qty) {
      const items = cart.read();
      const found = items.find((i) => i.id === id);
      if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
      else items.push({ id, qty: Math.min(MAX_QTY, qty) });
      cart.write(items, true);
    },
    set(id, qty) {
      cart.write(cart.read().map((i) => (i.id === id ? { id, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : i)));
    },
    remove(id) { cart.write(cart.read().filter((i) => i.id !== id)); },
    count() { return cart.read().reduce((n, i) => n + i.qty, 0); },
  };

  function updateCount(bump) {
    const n = cart.count();
    $$('[data-cart-count]').forEach((el) => {
      el.textContent = n;
      if (bump && !reduceMotion) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    });
  }

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(message, link) {
    const el = $('#toast');
    if (!el) return;
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = message;
    el.appendChild(span);
    if (link) {
      const a = document.createElement('a');
      a.href = link.href; a.textContent = link.label;
      el.appendChild(a);
    }
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
  }

  /* ---------- Add to cart ---------- */
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-add-to-cart]');
    if (!btn) return;
    const id = Number(btn.dataset.addToCart);
    let qty = 1;
    if (btn.dataset.qtyInput) {
      const input = $(btn.dataset.qtyInput);
      qty = Math.max(1, Math.min(Number(input?.max) || MAX_QTY, Number(input?.value) || 1));
    }
    cart.add(id, qty);
    toast(`${btn.dataset.name || 'Item'} added to your cart.`, { href: '/cart', label: 'View cart' });
  });

  /* ---------- Quantity steppers on product page ---------- */
  $$('[data-qty]').forEach((wrap) => {
    const input = $('input', wrap);
    const clamp = () => {
      const max = Number(input.max) || MAX_QTY;
      input.value = Math.max(1, Math.min(max, Math.round(Number(input.value) || 1)));
    };
    $$('[data-qty-step]', wrap).forEach((b) => b.addEventListener('click', () => {
      input.value = Number(input.value || 1) + Number(b.dataset.qtyStep);
      clamp();
    }));
    input.addEventListener('change', clamp);
  });

  /* ---------- Gallery ---------- */
  $$('[data-gallery]').forEach((g) => {
    const main = $('[data-gallery-main]', g);
    $$('.thumb', g).forEach((t) => t.addEventListener('click', () => {
      main.src = t.dataset.src;
      $$('.thumb', g).forEach((x) => x.setAttribute('aria-pressed', x === t ? 'true' : 'false'));
    }));
  });

  /* ---------- Navigation ---------- */
  const toggle = $('.nav-toggle');
  const nav = $('#main-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Close' : 'Menu';
    });
  }
  $$('[data-autosubmit]').forEach((s) => s.addEventListener('change', () => s.form.submit()));

  /* ---------- Departures board ---------- */
  const board = $('[data-board]');
  if (board) {
    const clock = $('[data-clock]', board);
    if (clock) {
      const tf = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', hour12: false });
      const tick = () => { clock.textContent = tf.format(new Date()); };
      tick();
      setInterval(tick, 20000);
    }
    if (!reduceMotion) {
      const CHARS = 'ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789';
      const flaps = [];
      $$('.board-row', board).forEach((row, r) => {
        $$('.flap', row).forEach((f, c) => {
          const start = r * 3 + Math.floor(c / 3);
          flaps.push({ el: f, final: f.dataset.ch, start, end: start + 5 + Math.floor(Math.random() * 6) });
          f.textContent = ' ';
        });
      });
      let t = 0;
      const timer = setInterval(() => {
        let active = 0;
        for (const f of flaps) {
          if (f.done) continue;
          active++;
          if (t < f.start) continue;
          if (t >= f.end) {
            f.el.textContent = f.final === ' ' ? ' ' : f.final;
            f.done = true;
          } else {
            f.el.textContent = CHARS[Math.floor(Math.random() * CHARS.length)];
          }
          f.el.classList.remove('spin'); void f.el.offsetWidth; f.el.classList.add('spin');
        }
        t++;
        if (!active) clearInterval(timer);
      }, 60);
    }
  }

  /* ---------- Cart data from server ---------- */
  async function loadCart() {
    const items = cart.read();
    if (!items.length) return { lines: [], data: { delivery_fee: 0, free_delivery_over: 0 }, notes: [] };
    const res = await fetch(`/api/cart?ids=${items.map((i) => i.id).join(',')}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Could not load cart');
    const data = await res.json();
    const byId = new Map(data.items.map((p) => [p.id, p]));
    const lines = [];
    const notes = [];
    let changed = false;
    for (const i of items) {
      const p = byId.get(i.id);
      if (!p) { changed = true; notes.push('An item that is no longer available was removed from your cart.'); continue; }
      if (p.stock <= 0) { changed = true; notes.push(`${p.name} is sold out and was removed from your cart.`); continue; }
      let qty = i.qty;
      let warning = '';
      if (qty > p.stock) { qty = p.stock; changed = true; warning = `Only ${p.stock} left, so we lowered the quantity.`; }
      lines.push({ ...p, qty, warning });
    }
    if (changed) cart.write(lines.map((l) => ({ id: l.id, qty: l.qty })));
    return { lines, data, notes };
  }

  function totals(lines, data) {
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const free = data.free_delivery_over > 0 && subtotal >= data.free_delivery_over;
    const delivery = lines.length && !free ? data.delivery_fee : 0;
    return { subtotal, delivery, total: subtotal + delivery };
  }

  function fillTotals(root, t, lines, data) {
    $('[data-subtotal]', root).textContent = fmt(t.subtotal);
    $('[data-delivery]', root).textContent = t.delivery > 0 ? fmt(t.delivery) : 'Free';
    $('[data-total]', root).textContent = fmt(t.total);
    const note = $('[data-free-note]', root);
    if (note) {
      const gap = data.free_delivery_over - t.subtotal;
      note.hidden = !(data.free_delivery_over > 0 && gap > 0 && lines.length);
      if (!note.hidden) note.textContent = `Add ${fmt(gap)} more for free delivery.`;
    }
  }

  /* ---------- Cart page ---------- */
  const cartPage = $('[data-cart-page]');
  async function renderCart() {
    const list = $('[data-cart-items]', cartPage);
    const summary = $('[data-cart-summary]', cartPage);
    let result;
    try { result = await loadCart(); } catch (e) {
      list.innerHTML = '<div class="empty"><h2>We couldn’t load your cart</h2><p>Check your connection and refresh the page.</p></div>';
      return;
    }
    const { lines, data, notes } = result;
    if (!lines.length) {
      list.innerHTML = '';
      list.appendChild($('#cart-empty').content.cloneNode(true));
      if (notes.length) list.insertAdjacentHTML('afterbegin', `<p class="cart-warning">${esc(notes[0])}</p>`);
      summary.hidden = true;
      return;
    }
    list.innerHTML = (notes.length ? `<p class="cart-warning">${esc(notes.join(' '))}</p>` : '') + lines.map((l) => `
      <div class="cart-row" data-id="${l.id}">
        <a href="${esc(l.url)}" tabindex="-1" aria-hidden="true"><img src="${esc(l.image)}" alt="" width="104" height="104"></a>
        <div>
          <h2><a href="${esc(l.url)}">${esc(l.name)}</a></h2>
          <p class="muted">${esc(l.spec ? l.spec + ' — ' : '')}${fmt(l.price)} each</p>
          <div class="cart-controls">
            <div class="qty qty-sm">
              <button type="button" data-step="-1" aria-label="Decrease quantity of ${esc(l.name)}">−</button>
              <input type="number" min="1" max="${Math.min(MAX_QTY, l.stock)}" value="${l.qty}" aria-label="Quantity of ${esc(l.name)}">
              <button type="button" data-step="1" aria-label="Increase quantity of ${esc(l.name)}">+</button>
            </div>
            <button type="button" class="link-btn" data-remove>Remove</button>
          </div>
          ${l.warning ? `<p class="cart-warning">${esc(l.warning)}</p>` : ''}
        </div>
        <div class="line-total">${fmt(l.price * l.qty)}</div>
      </div>`).join('');
    summary.hidden = false;
    fillTotals(summary, totals(lines, data), lines, data);
  }
  if (cartPage) {
    renderCart();
    cartPage.addEventListener('click', (ev) => {
      const row = ev.target.closest('.cart-row');
      if (!row) return;
      const id = Number(row.dataset.id);
      const input = $('input', row);
      if (ev.target.closest('[data-remove]')) { cart.remove(id); renderCart(); return; }
      const step = ev.target.closest('[data-step]');
      if (step) {
        const next = Number(input.value) + Number(step.dataset.step);
        if (next < 1) return;
        cart.set(id, Math.min(Number(input.max) || MAX_QTY, next));
        renderCart();
      }
    });
    cartPage.addEventListener('change', (ev) => {
      const row = ev.target.closest('.cart-row');
      if (!row || ev.target.tagName !== 'INPUT') return;
      cart.set(Number(row.dataset.id), Math.min(Number(ev.target.max) || MAX_QTY, Math.max(1, Math.round(Number(ev.target.value) || 1))));
      renderCart();
    });
  }

  /* ---------- Checkout ---------- */
  const checkout = $('[data-checkout]');
  if (checkout) {
    const submit = $('[data-submit-label]', checkout);
    const email = $('#email', checkout);
    const optional = $('[data-email-optional]', checkout);
    const syncMethod = () => {
      const m = $('[data-pay-method]:checked', checkout)?.value;
      submit.textContent = m === 'card' ? 'Continue to card payment' : 'Place order';
      if (email) email.required = m === 'card';
      if (optional) optional.textContent = m === 'card' ? '(for your card receipt)' : '(optional)';
    };
    $$('[data-pay-method]', checkout).forEach((r) => r.addEventListener('change', syncMethod));
    syncMethod();

    const summary = $('[data-checkout-summary]', checkout);
    loadCart().then(({ lines, data }) => {
      const list = $('[data-summary-items]', summary);
      if (!lines.length) {
        list.innerHTML = `<li>Your cart is empty. <a class="text-link" href="/shop">Browse models</a></li>`;
        submit.disabled = true;
      } else {
        list.innerHTML = lines.map((l) => `<li><span>${esc(l.name)} <span class="muted">× ${l.qty}</span></span><span>${fmt(l.price * l.qty)}</span></li>`).join('');
      }
      fillTotals(summary, totals(lines, data), lines, data);
    }).catch(() => {
      $('[data-summary-items]', summary).innerHTML = '<li>We couldn’t load your cart. Refresh the page to try again.</li>';
    });

    checkout.addEventListener('submit', (ev) => {
      const items = cart.read();
      if (!items.length) { ev.preventDefault(); return; }
      $('[data-cart-field]', checkout).value = JSON.stringify(items);
      submit.disabled = true;
      submit.textContent = 'Placing your order…';
    });
    // If the browser restores this page from history, re-enable the button.
    window.addEventListener('pageshow', () => { submit.disabled = !cart.read().length; syncMethod(); });
  }
  // Clear a field's error once the customer edits it
  document.addEventListener('input', (ev) => {
    const f = ev.target;
    if (f.getAttribute && f.getAttribute('aria-invalid') === 'true') {
      f.removeAttribute('aria-invalid');
      const err = document.getElementById(f.getAttribute('aria-describedby') || '');
      if (err) err.hidden = true;
    }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.tagName === 'SELECT' && ev.target.getAttribute('aria-invalid') === 'true') {
      ev.target.removeAttribute('aria-invalid');
      const err = document.getElementById(ev.target.getAttribute('aria-describedby') || '');
      if (err) err.hidden = true;
    }
  });
  const focusAlert = $('[data-focus]');
  if (focusAlert) focusAlert.focus();

  /* ---------- Order placed: empty the cart ---------- */
  if ($('[data-clear-cart]')) cart.write([]);

  updateCount(false);
})();
