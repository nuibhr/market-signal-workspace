export function isLineBrowser(userAgent = '', search = '') {
  const ua = String(userAgent || '');
  const qs = String(search || '');
  if (/\bLine\//i.test(ua)) return true;
  if (/[?&](?:liff\.state|liffClientId|liffRedirectUri)=/i.test(qs)) return true;
  return false;
}

export function getActiveLiff() {
  if (typeof window === 'undefined') return null;
  return window.__NUGAOM_LIFF__ || window.liff || null;
}

export function isInLiffClient() {
  try {
    const liff = getActiveLiff();
    return Boolean(liff && typeof liff.isInClient === 'function' && liff.isInClient());
  } catch {
    return false;
  }
}

/**
 * Opens an HTTPS external URL (e.g., Stripe Checkout, Stripe Portal, Telegram VIP invite).
 * Inside LINE LIFF WebView, uses liff.openWindow({ external: true }) so PromptPay, banking apps,
 * and Telegram deep links open natively without getting trapped in LINE's in-app browser.
 */
export function openExternalUrl(rawUrl, { mode = 'navigate' } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;

  const liff = getActiveLiff();
  if (liff && typeof liff.isInClient === 'function' && liff.isInClient() && typeof liff.openWindow === 'function') {
    liff.openWindow({ url: parsed.href, external: true });
    return true;
  }

  if (typeof window === 'undefined') return false;
  if (mode === 'popup') {
    return Boolean(window.open(parsed.href, '_blank', 'noopener,noreferrer'));
  }
  window.location.assign(parsed.href);
  return true;
}
