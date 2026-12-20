/* Google Analytics for the store. Loaded only when a Measurement ID is saved in the admin settings.
   Customer details never go to Google: order links are shortened before they're sent, and no names,
   phone numbers, emails or addresses are included in any event. */
(() => {
  'use strict';
  const id = document.currentScript?.dataset.ga || '';
  let off = !!navigator.globalPrivacyControl;
  try { off = off || localStorage.getItem('cv_no_stats') === '1'; } catch (e) { /* storage blocked */ }
  if (!/^G-[A-Z0-9]+$/.test(id) || off) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  const gtag = window.gtag;

  // No advertising cookies for anyone. Visitors in Europe, where consent is needed first, get no analytics cookies either.
  const ads = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  gtag('consent', 'default', { ...ads, analytics_storage: 'granted' });
  gtag('consent', 'default', { ...ads, analytics_storage: 'denied', region: ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'CH'] });

  // Order pages carry a private key in their address, so Google only sees "/order".
  const clean = (url) => {
    if (!url) return '';
    try {
      const u = new URL(url);
      if (u.origin !== location.origin) return url;
      if (/^\/(order|pay)\//.test(u.pathname)) return `${u.origin}/order`;
      u.searchParams.delete('key');
      u.hash = '';
      return u.href;
    } catch (e) { return ''; }
  };
  const config = { page_location: clean(location.href), page_referrer: clean(document.referrer), allow_google_signals: false, allow_ad_personalization_signals: false };
  if (/^\/order\//.test(location.pathname)) config.page_title = 'Order placed';
  gtag('js', new Date());
  gtag('config', id, config);

  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(s);
})();
