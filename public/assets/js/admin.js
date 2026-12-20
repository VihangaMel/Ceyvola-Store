/* Ceyvola admin helpers */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // Confirm destructive buttons
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-confirm]');
    if (b && !window.confirm(b.dataset.confirm)) ev.preventDefault();
  });

  // Mobile menu
  const t = $('.side-toggle');
  const nav = $('#side-nav');
  if (t && nav) t.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // Web address preview from the product name
  const src = $('[data-slug-source]');
  const target = $('[data-slug-target]');
  const preview = $('[data-slug-preview]');
  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  if (src && target && preview) {
    const sync = () => { preview.textContent = slugify(target.value || src.value) || 'your-product'; };
    src.addEventListener('input', sync);
    target.addEventListener('input', sync);
  }

  // Shrink chosen photos in the browser (max 1600 px, JPEG) so they upload fast
  // and fit the database's 2 MB limit, then preview them.
  const MAX_SIDE = 1600;
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 900 * 1024) { bmp.close(); return file; }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      const g = canvas.getContext('2d');
      g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      // Photos with a transparent background stay transparent (they float on the product card).
      let transparent = false;
      if (file.type !== 'image/jpeg') {
        const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < px.length; i += 16) { if (px[i] < 250) { transparent = true; break; } }
      }
      let blob;
      if (transparent) {
        blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.9));
        if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        if (!blob) return file;
        const ext = blob.type === 'image/webp' ? '.webp' : '.png';
        return new File([blob], file.name.replace(/\.\w+$/, '') + ext, { type: blob.type });
      }
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      let q = 0.86;
      blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
      while (blob && blob.size > 1_500_000 && q > 0.5) {
        q -= 0.1;
        blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
      }
      if (!blob) return file;
      return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch (e) {
      return file;
    }
  }
  $$('[data-upload-preview]').forEach((input) => {
    const box = $('[data-preview]');
    const form = input.form;
    const submits = form ? $$('button[type="submit"]', form) : [];
    input.addEventListener('change', async () => {
      if (input.dataset.busy) return;
      input.dataset.busy = '1';
      submits.forEach((b) => { b.disabled = true; });
      box.textContent = 'Preparing photos…';
      const files = Array.from(input.files).slice(0, 12);
      const out = await Promise.all(files.map(shrink));
      if (typeof DataTransfer !== 'undefined') {
        const dt = new DataTransfer();
        out.forEach((f) => dt.items.add(f));
        input.files = dt.files;
      }
      box.innerHTML = '';
      out.forEach((f) => {
        const img = document.createElement('img');
        img.alt = f.name;
        img.src = URL.createObjectURL(f);
        box.appendChild(img);
      });
      submits.forEach((b) => { b.disabled = false; });
      delete input.dataset.busy;
    });
  });

  // Dashboard chart: switch between sales, orders and visitors; read a bar by pointing, tapping or with the arrow keys
  $$('[data-trend]').forEach((fig) => {
    const tips = JSON.parse($('[data-tips]', fig).textContent);
    const tip = $('[data-tip]', fig);
    const live = $('[data-tip-live]', fig);
    const buttons = $$('[data-metric]', fig);
    let at = -1;
    const hide = () => {
      at = -1;
      tip.hidden = true;
      $$('.plot-area', fig).forEach((p) => p.classList.remove('has-active'));
      $$('.band.is-active', fig).forEach((b) => b.classList.remove('is-active'));
    };
    const showBar = (area, i, speak) => {
      if (i === at) return;
      hide();
      at = i;
      const band = $$('.band', area)[i];
      band.classList.add('is-active');
      area.classList.add('has-active');
      tip.textContent = '';
      const title = document.createElement('p');
      title.textContent = tips[i].t;
      tip.append(title);
      tips[i].r.forEach(([value, name]) => {
        const row = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = value;
        row.append(strong, ` ${name}`);
        tip.append(row);
      });
      tip.hidden = false;
      const f = fig.getBoundingClientRect();
      const b = band.getBoundingClientRect();
      const a = area.getBoundingClientRect();
      const right = b.right - f.left + 8;
      const x = right + tip.offsetWidth <= f.width ? right : Math.max(0, b.left - f.left - tip.offsetWidth - 8);
      tip.style.left = `${x}px`;
      tip.style.top = `${a.top - f.top}px`;
      if (speak) live.textContent = `${tips[i].t}: ${tips[i].r.map((r) => r.join(' ')).join(', ')}`;
    };
    $$('.plot-area', fig).forEach((area) => {
      const find = (ev) => {
        const r = area.getBoundingClientRect();
        return Math.max(0, Math.min(tips.length - 1, Math.floor(((ev.clientX - r.left) / r.width) * tips.length)));
      };
      area.addEventListener('pointermove', (ev) => showBar(area, find(ev)));
      area.addEventListener('pointerdown', (ev) => showBar(area, find(ev)));
      area.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') hide(); });
      area.addEventListener('blur', hide);
      area.addEventListener('keydown', (ev) => {
        const to = { ArrowLeft: Math.max(0, (at < 0 ? tips.length : at) - 1), ArrowRight: Math.min(tips.length - 1, at + 1), Home: 0, End: tips.length - 1 }[ev.key];
        if (to !== undefined) { ev.preventDefault(); showBar(area, to, true); }
        else if (ev.key === 'Escape') hide();
      });
    });
    document.addEventListener('pointerdown', (ev) => { if (!fig.contains(ev.target)) hide(); });
    buttons.forEach((b) => b.addEventListener('click', () => {
      hide();
      buttons.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      $$('[data-plot]', fig).forEach((p) => { p.hidden = p.dataset.plot !== b.dataset.metric; });
      $('[data-trend-title]', fig).textContent = b.textContent;
    }));
  });

  // Delivery charge preview: updates while the two amounts are typed
  const feeFirst = $('[data-fee-first]');
  const feeExtra = $('[data-fee-extra]');
  if (feeFirst && feeExtra) {
    const num = (el) => parseInt(el.value.replace(/\D+/g, ''), 10) || 0;
    const syncFees = () => $$('[data-fee-for]').forEach((dd) => {
      dd.textContent = 'Rs ' + (num(feeFirst) + num(feeExtra) * (Number(dd.dataset.feeFor) - 1)).toLocaleString('en-US');
    });
    feeFirst.addEventListener('input', syncFees);
    feeExtra.addEventListener('input', syncFees);
  }

  // Warn before leaving a form with unsaved edits
  let dirty = false;
  $$('form[data-product-form], form.settings').forEach((f) => {
    f.addEventListener('input', () => { dirty = true; });
    f.addEventListener('submit', () => { dirty = false; });
  });
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
