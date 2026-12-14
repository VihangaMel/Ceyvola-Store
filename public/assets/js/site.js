/* Ceyvola storefront: header, model showcase, cart, gallery, departures board. */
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
    if (!btn || btn.disabled) return;
    const id = Number(btn.dataset.addToCart);
    let qty = 1;
    if (btn.dataset.qtyInput) {
      const input = $(btn.dataset.qtyInput);
      qty = Math.max(1, Math.min(Number(input?.max) || MAX_QTY, Number(input?.value) || 1));
    }
    cart.add(id, qty);
    toast(`${btn.dataset.name || 'Item'} added to your cart`, { href: '/cart', label: 'View cart' });
    // Brief "Added" confirmation on the button itself
    const label = btn.querySelector('span') || btn;
    if (!btn.dataset.label) btn.dataset.label = label.textContent;
    btn.classList.add('added');
    label.textContent = 'Added';
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.classList.remove('added'); label.textContent = btn.dataset.label; }, 1600);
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

  /* ---------- Product gallery ---------- */
  $$('[data-gallery]').forEach((g) => {
    const main = $('[data-gallery-main]', g);
    const frame = $('[data-gallery-frame]', g);
    $$('.thumb', g).forEach((t) => t.addEventListener('click', () => {
      main.src = t.dataset.src;
      if (frame) {
        frame.classList.toggle('is-cutout', t.dataset.cut === '1');
        frame.classList.toggle('is-photo', t.dataset.cut !== '1');
      }
      $$('.thumb', g).forEach((x) => x.setAttribute('aria-pressed', x === t ? 'true' : 'false'));
    }));
  });

  /* ---------- Header: glass on scroll, mobile menu ---------- */
  const header = $('[data-header]');
  if (header) {
    const onScroll = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 12);
      document.body.classList.toggle('wa-show', window.scrollY > window.innerHeight * 0.9);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  const toggle = $('.nav-toggle');
  const nav = $('#main-nav');
  const setNav = (open) => {
    if (open && header && nav) nav.style.height = `${Math.max(240, window.innerHeight - header.getBoundingClientRect().bottom)}px`;
    document.body.classList.toggle('nav-open', open);
    toggle?.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  if (toggle && nav) {
    toggle.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) setNav(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setNav(false); toggle.focus(); } });
    window.matchMedia('(min-width: 901px)').addEventListener('change', (m) => { if (m.matches) setNav(false); });
  }
  $$('[data-autosubmit]').forEach((s) => s.addEventListener('change', () => s.form.submit()));

  /* ---------- Hero model showcase ---------- */
  const showcase = $('[data-showcase]');
  const dataEl = $('#showcase-data');
  if (showcase && dataEl) {
    let slides = [];
    try { slides = JSON.parse(dataEl.textContent); } catch (e) { slides = []; }
    const tabsWrap = $('.sc-tabs');
    const tabs = $$('.sc-tab');
    const plane = $('[data-sc-link]', showcase);
    const img = $('[data-sc-img]', showcase);
    const code = $('[data-sc-code]', showcase);
    const add = $('[data-sc-add]', showcase);
    const DUR = 6000;
    let index = 0;
    let timer = null;
    let busy = false;

    // Warm the cache so switching is instant
    slides.slice(1).forEach((s) => { const i = new Image(); i.src = s.img; });

    const fill = (s) => {
      img.src = s.img;
      img.alt = s.name;
      plane.href = s.url;
      plane.setAttribute('aria-label', s.name);
      plane.classList.toggle('is-cutout', s.cut);
      plane.classList.toggle('is-photo', !s.cut);
      code.textContent = s.code;
      $('[data-sc-brand]', showcase).textContent = s.brand;
      const name = $('[data-sc-name]', showcase);
      name.textContent = s.name;
      name.href = s.url;
      $('[data-sc-spec]', showcase).textContent = s.spec;
      $('[data-sc-price]', showcase).textContent = s.price;
      add.dataset.addToCart = s.id;
      add.dataset.name = s.name;
      clearTimeout(add._t);
      delete add.dataset.label;
      add.classList.remove('added');
      add.disabled = !!s.out;
      add.textContent = s.out ? 'Sold out' : 'Add to cart';
    };

    const go = async (next, user = false) => {
      if (busy || next === index) return;
      busy = true;
      tabs.forEach((t, i) => t.setAttribute('aria-pressed', i === next ? 'true' : 'false'));
      restartProgress();
      if (!reduceMotion && plane.animate) {
        // The current model climbs away; the next one flies in from the right
        const out = plane.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-14%, -12%) rotate(-6deg) scale(.92)', opacity: 0 }],
          { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
        await out.finished.catch(() => {});
        code.style.opacity = '0';
        fill(slides[next]);
        await (img.decode ? img.decode().catch(() => {}) : Promise.resolve());
        code.style.opacity = '';
        const inn = plane.animate([{ transform: 'translate(18%, 10%) rotate(3deg) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' });
        out.cancel();
        await inn.finished.catch(() => {});
      } else {
        fill(slides[next]);
      }
      index = next;
      busy = false;
      if (user) stop();
    };

    const restartProgress = () => {
      if (!tabsWrap) return;
      tabsWrap.classList.remove('is-playing');
      void tabsWrap.offsetWidth;
      if (timer) tabsWrap.classList.add('is-playing');
    };
    const start = () => {
      if (reduceMotion || slides.length < 2 || timer) return;
      tabsWrap?.style.setProperty('--sc-dur', DUR + 'ms');
      timer = setInterval(() => go((index + 1) % slides.length), DUR);
      restartProgress();
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
      tabsWrap?.classList.remove('is-playing');
    };

    tabs.forEach((t) => t.addEventListener('click', () => go(Number(t.dataset.scIndex), true)));
    showcase.addEventListener('mouseenter', stop);
    showcase.addEventListener('focusin', stop);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    start();

    // Subtle tilt that follows the pointer on desktop
    if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
      const hero = $('[data-hero]');
      hero.addEventListener('pointermove', (e) => {
        const r = hero.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        showcase.style.transform = `translate3d(${x * -14}px, ${y * -10}px, 0)`;
      });
      hero.addEventListener('pointerleave', () => { showcase.style.transform = ''; });
      showcase.style.transition = 'transform .6s cubic-bezier(.2,.8,.2,1)';
    }
  }

  /* ---------- Reveal on scroll ---------- */
  const reveal = $$('[data-reveal]');
  if (reveal.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      reveal.forEach((el) => el.classList.add('is-visible'));
    } else {
      // Stagger items that share a grid
      $$('.product-grid, .bento').forEach((grid) => {
        $$(':scope > [data-reveal]', grid).forEach((el, i) => el.style.setProperty('--d', `${Math.min(i, 6) * 70}ms`));
      });
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      reveal.forEach((el) => io.observe(el));
    }
  }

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
    const runFlaps = () => {
      const CHARS = 'ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789';
      const flaps = [];
      $$('.board-row', board).forEach((row, r) => {
        $$('.flap', row).forEach((f, c) => {
          const startT = r * 3 + Math.floor(c / 3);
          flaps.push({ el: f, final: f.dataset.ch, start: startT, end: startT + 5 + Math.floor(Math.random() * 6) });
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
    };
    if (!reduceMotion && 'IntersectionObserver' in window) {
      const bio = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { bio.disconnect(); runFlaps(); }
      }, { threshold: 0.35 });
      bio.observe(board);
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
        <a class="cart-thumb ${isCutoutUrl(l.image) ? 'is-cutout' : ''}" href="${esc(l.url)}" tabindex="-1" aria-hidden="true"><img src="${esc(l.image)}" alt="" width="112" height="88"></a>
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
        list.innerHTML = '<li>Your cart is empty. <a class="text-link" href="/shop">Browse models</a></li>';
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
})();
