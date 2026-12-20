/* Ceyvola storefront: menu, home banner, gallery, cart drawer, cart page, checkout. */
(() => {
  'use strict';
  const KEY = 'ceyvola_cart_v1';
  const MAX_QTY = 20;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (n) => 'Rs ' + Math.round(n).toLocaleString('en-US');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const isCutoutUrl = (u) => /\.(png|webp)(\?|$)/i.test(String(u));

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
    set(id, qty) { cart.write(cart.read().map((i) => (i.id === id ? { id, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : i))); },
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

  /* ---------- Cart data from the server (prices and stock are never trusted from the browser) ---------- */
  async function loadCart() {
    const items = cart.read();
    if (!items.length) return { lines: [], data: {}, notes: [] };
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

  /** One charge for the first product, plus a smaller one for each product after it. Same rule as the server. */
  function totals(lines, data) {
    const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const qty = lines.reduce((n, l) => n + l.qty, 0);
    const first = data.delivery_fee || 0;
    const extra = data.delivery_fee_extra || 0;
    const free = data.free_delivery_over > 0 && subtotal >= data.free_delivery_over;
    const delivery = qty > 0 && !free ? first + extra * (qty - 1) : 0;
    let note = '';
    if (delivery > 0 && extra > 0 && qty > 1) note = `${fmt(first)} + ${qty - 1} extra × ${fmt(extra)}`;
    return { subtotal, delivery, note, total: subtotal + delivery };
  }

  function fillTotals(root, lines, data) {
    const t = totals(lines, data);
    $('[data-subtotal]', root).textContent = fmt(t.subtotal);
    $('[data-delivery]', root).textContent = t.delivery > 0 ? fmt(t.delivery) : 'Free';
    $('[data-delivery-note]', root).textContent = t.note;
    $('[data-total]', root).textContent = fmt(t.total);
    const note = $('[data-free-note]', root);
    if (note) {
      const gap = (data.free_delivery_over || 0) - t.subtotal;
      note.hidden = !(data.free_delivery_over > 0 && gap > 0 && lines.length);
      if (!note.hidden) note.textContent = `Add ${fmt(gap)} more for free delivery.`;
    }
  }

  const rowHtml = (l) => {
    const max = Math.min(MAX_QTY, l.stock);
    return `
      <div class="cart-row" data-id="${l.id}">
        <a class="cart-thumb ${isCutoutUrl(l.image) ? 'is-cutout' : ''}" href="${esc(l.url)}" tabindex="-1" aria-hidden="true"><img src="${esc(l.image)}" alt="" width="112" height="86"></a>
        <div>
          <h3 class="cart-name"><a href="${esc(l.url)}">${esc(l.name)}</a></h3>
          <p class="cart-each">${fmt(l.price)} each</p>
        </div>
        <div class="line-total">${fmt(l.price * l.qty)}</div>
        <div class="cart-controls">
          <div class="qty qty-sm">
            <button type="button" data-step="-1" aria-label="Decrease quantity of ${esc(l.name)}"${l.qty <= 1 ? ' disabled' : ''}>−</button>
            <input type="number" inputmode="numeric" min="1" max="${max}" value="${l.qty}" aria-label="Quantity of ${esc(l.name)}">
            <button type="button" data-step="1" aria-label="Increase quantity of ${esc(l.name)}"${l.qty >= max ? ' disabled' : ''}>+</button>
          </div>
          <button type="button" class="link-btn" data-remove aria-label="Remove ${esc(l.name)}">Remove</button>
        </div>
        ${l.warning ? `<p class="cart-warning">${esc(l.warning)}</p>` : ''}
      </div>`;
  };

  /** Draws the cart into the drawer or the cart page, and keeps keyboard focus on the same control. */
  async function renderCart(root) {
    const list = $('[data-cart-items]', root);
    const summary = $('[data-cart-summary]', root);
    const active = root.contains(document.activeElement) ? document.activeElement : null;
    const activeRow = active?.closest('.cart-row');
    const focusKey = activeRow && { id: activeRow.dataset.id, step: active.dataset.step };
    let result;
    try { result = await loadCart(); } catch (e) {
      list.innerHTML = '<div class="empty"><h2>We couldn’t load your cart</h2><p>Check your connection, then refresh the page.</p></div>';
      summary.hidden = true;
      return;
    }
    const { lines, data, notes } = result;
    const noteHtml = notes.length ? `<p class="cart-warning">${esc(notes.join(' '))}</p>` : '';
    if (!lines.length) {
      list.innerHTML = `${noteHtml}<div class="empty"><h2>Your cart is empty</h2><p>Add a product and it’ll show up here with the delivery charge.</p><p><a class="btn btn-primary" href="/shop">See all products</a></p></div>`;
      summary.hidden = true;
      return;
    }
    list.innerHTML = noteHtml + lines.map(rowHtml).join('');
    summary.hidden = false;
    fillTotals(summary, lines, data);
    if (focusKey) {
      const row = $(`.cart-row[data-id="${focusKey.id}"]`, list);
      const same = row && focusKey.step && $(`[data-step="${focusKey.step}"]`, row);
      (same && !same.disabled ? same : row ? $('input', row) : $('a, button', root))?.focus();
    }
  }

  function bindCart(root) {
    const list = $('[data-cart-items]', root);
    list.addEventListener('click', (ev) => {
      const row = ev.target.closest('.cart-row');
      if (!row) return;
      const id = Number(row.dataset.id);
      if (ev.target.closest('[data-remove]')) { cart.remove(id); renderCart(root); return; }
      const step = ev.target.closest('[data-step]');
      if (!step) return;
      const input = $('input', row);
      const next = Number(input.value) + Number(step.dataset.step);
      if (next < 1) return;
      cart.set(id, Math.min(Number(input.max) || MAX_QTY, next));
      renderCart(root);
    });
    list.addEventListener('change', (ev) => {
      const row = ev.target.closest('.cart-row');
      if (!row || ev.target.tagName !== 'INPUT') return;
      cart.set(Number(row.dataset.id), Math.min(Number(ev.target.max) || MAX_QTY, Math.max(1, Math.round(Number(ev.target.value) || 1))));
      renderCart(root);
    });
  }

  /* ---------- Cart page ---------- */
  const cartPage = $('[data-cart-page]');
  if (cartPage) { bindCart(cartPage); renderCart(cartPage); }

  /* ---------- Cart drawer ---------- */
  const drawer = $('#cart-drawer');
  const canDrawer = !!drawer && typeof drawer.showModal === 'function' && !cartPage && !$('[data-checkout]');
  async function openDrawer(message = '') {
    $('[data-drawer-status]', drawer).textContent = message;
    await renderCart(drawer);
    if (!drawer.open) drawer.showModal();
  }
  if (canDrawer) {
    bindCart(drawer);
    $$('[data-open-cart]').forEach((a) => a.addEventListener('click', (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      ev.preventDefault();
      setNav(false);
      openDrawer();
    }));
    $$('[data-close-cart]', drawer).forEach((b) => b.addEventListener('click', () => drawer.close()));
    drawer.addEventListener('click', (ev) => { if (ev.target === drawer) drawer.close(); });
  }

  /* ---------- Add to cart ---------- */
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-add-to-cart]');
    if (!btn || btn.disabled) return;
    let qty = 1;
    if (btn.dataset.qtyInput) {
      const input = $(btn.dataset.qtyInput);
      qty = Math.max(1, Math.min(Number(input?.max) || MAX_QTY, Number(input?.value) || 1));
    }
    cart.add(Number(btn.dataset.addToCart), qty);
    if (canDrawer) openDrawer(`${btn.dataset.name || 'Item'} added`);
    else if (cartPage) renderCart(cartPage);
    const label = btn.querySelector('span') || btn;
    if (!btn.dataset.label) btn.dataset.label = label.textContent;
    btn.classList.add('added');
    label.textContent = 'Added';
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.classList.remove('added'); label.textContent = btn.dataset.label; }, 1600);
  });

  /* ---------- Quantity stepper on the product page ---------- */
  $$('[data-qty]').forEach((wrap) => {
    const input = $('input', wrap);
    const steps = $$('[data-qty-step]', wrap);
    const sync = () => {
      const max = Number(input.max) || MAX_QTY;
      const v = Math.max(1, Math.min(max, Math.round(Number(input.value) || 1)));
      input.value = v;
      steps.forEach((b) => { b.disabled = Number(b.dataset.qtyStep) < 0 ? v <= 1 : v >= max; });
    };
    steps.forEach((b) => b.addEventListener('click', () => { input.value = Number(input.value || 1) + Number(b.dataset.qtyStep); sync(); }));
    input.addEventListener('change', sync);
    sync();
  });

  /* ---------- Product gallery ---------- */
  $$('[data-gallery]').forEach((g) => {
    const main = $('[data-gallery-main]', g);
    const frame = $('[data-gallery-frame]', g);
    $$('.thumb', g).forEach((t) => t.addEventListener('click', () => {
      main.src = t.dataset.src;
      frame.classList.toggle('is-cutout', t.dataset.cut === '1');
      frame.classList.toggle('is-photo', t.dataset.cut !== '1');
      $$('.thumb', g).forEach((x) => x.setAttribute('aria-pressed', x === t ? 'true' : 'false'));
    }));
  });

  /* ---------- Mobile menu ---------- */
  const header = $('[data-header]');
  const toggle = $('.nav-toggle');
  const nav = $('#main-nav');
  function setNav(open) {
    if (!toggle || !nav) return;
    nav.style.height = open ? `${Math.max(240, window.innerHeight - header.getBoundingClientRect().bottom)}px` : '';
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (toggle && nav) {
    toggle.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) setNav(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setNav(false); toggle.focus(); } });
    window.matchMedia('(min-width: 901px)').addEventListener('change', (m) => { if (m.matches) setNav(false); });
  }

  /* ---------- Shop tools ---------- */
  $$('[data-autosubmit]').forEach((s) => s.addEventListener('change', () => s.form.submit()));
  if (location.hash === '#q') $('#q')?.focus();
  const tab = $('.cat-tabs [aria-current]');
  if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - 18;

  /* ---------- Home banner: pick a product, and the backdrop changes with it ---------- */
  const hero = $('[data-hero]');
  const dataEl = $('#showcase-data');
  if (hero && dataEl) {
    let slides = [];
    try { slides = JSON.parse(dataEl.textContent); } catch (e) { slides = []; }
    const picks = $$('.hero-pick', hero);
    const model = $('[data-sc-link]', hero);
    const img = $('[data-sc-img]', hero);
    const code = $('[data-sc-code]', hero);
    const name = $('[data-sc-name]', hero);
    const add = $('[data-sc-add]', hero);

    const show = (s) => {
      hero.className = hero.className.replace(/paper-\w+/, `paper-${s.paper}`);
      img.style.animation = 'none';
      img.src = s.img;
      model.href = s.url;
      model.setAttribute('aria-label', s.name);
      model.classList.toggle('is-cutout', s.cut);
      model.classList.toggle('is-photo', !s.cut);
      void img.offsetWidth;
      img.style.animation = '';
      code.textContent = s.code;
      code.style.setProperty('--len', Math.max(3, s.code.length));
      name.textContent = s.name;
      name.href = s.url;
      $('[data-sc-price]', hero).textContent = s.price;
      clearTimeout(add._t);
      delete add.dataset.label;
      add.classList.remove('added');
      add.dataset.addToCart = s.id;
      add.dataset.name = s.name;
      add.disabled = !!s.out;
      add.textContent = s.out ? 'Sold out' : 'Add to cart';
    };
    picks.forEach((b) => b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') === 'true') return;
      picks.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      show(slides[Number(b.dataset.scIndex)]);
    }));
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
        list.innerHTML = '<li>Your cart is empty. <a class="text-link" href="/shop">See all products</a></li>';
        submit.disabled = true;
      } else {
        list.innerHTML = lines.map((l) => `<li><img src="${esc(l.image)}" alt="" width="60" height="46"><span>${esc(l.name)} <span class="muted">× ${l.qty}</span></span><span>${fmt(l.price * l.qty)}</span></li>`).join('');
      }
      fillTotals(summary, lines, data);
      if (!lines.length) $('[data-delivery]', summary).textContent = '—';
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
    window.addEventListener('pageshow', () => { submit.disabled = !cart.read().length; syncMethod(); });
  }

  // Clear a field's error once the customer edits it
  const clearError = (f) => {
    if (f.getAttribute && f.getAttribute('aria-invalid') === 'true') {
      f.removeAttribute('aria-invalid');
      const err = document.getElementById(f.getAttribute('aria-describedby') || '');
      if (err) err.hidden = true;
    }
  };
  document.addEventListener('input', (ev) => clearError(ev.target));
  document.addEventListener('change', (ev) => { if (ev.target.tagName === 'SELECT') clearError(ev.target); });
  const focusAlert = $('[data-focus]');
  if (focusAlert) focusAlert.focus();

  /* ---------- Order placed: empty the cart ---------- */
  if ($('[data-clear-cart]')) cart.write([]);

  updateCount(false);
  window.addEventListener('pageshow', (e) => { if (e.persisted) updateCount(false); });
})();
