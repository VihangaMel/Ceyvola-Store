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
