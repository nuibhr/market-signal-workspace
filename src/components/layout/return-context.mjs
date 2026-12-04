const ORIGIN_STORAGE_KEY = 'nugaom:last-market';
const MARKET_ORIGINS = new Set(['thai', 'dr', 'us', 'tfex']);

export function sanitizeInternalPath(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('://')) return null;
  return trimmed;
}

export function rememberMarketOrigin(marketOrPath) {
  if (typeof window === 'undefined') return;
  try {
    const clean = MARKET_ORIGINS.has(marketOrPath)
      ? `/${marketOrPath}`
      : sanitizeInternalPath(marketOrPath);
    if (!clean) return;
    window.sessionStorage.setItem(ORIGIN_STORAGE_KEY, clean);
  } catch {
    // Ignore storage errors in private mode
  }
}

export function buildReturnHref(targetHref, originPath) {
  const safeOrigin = sanitizeInternalPath(originPath);
  if (!safeOrigin || typeof targetHref !== 'string') return targetHref;
  const [basePart, hashPart] = targetHref.split('#');
  const sep = basePart.includes('?') ? '&' : '?';
  if (basePart.includes('from=')) return targetHref;
  const withFrom = `${basePart}${sep}from=${encodeURIComponent(safeOrigin)}`;
  return hashPart ? `${withFrom}#${hashPart}` : withFrom;
}

export function resolveReturnOrigin({ search = '', fallback = '/thai', currentPathname = '' } = {}) {
  try {
    const params = new URLSearchParams(search || (typeof window !== 'undefined' ? window.location.search : ''));
    const fromParam = sanitizeInternalPath(params.get('from'));
    if (fromParam && (!currentPathname || !fromParam.startsWith(currentPathname))) {
      return fromParam;
    }
    const marketParam = String(params.get('market') || '').trim().toLowerCase();
    if (MARKET_ORIGINS.has(marketParam)) {
      return `/${marketParam}`;
    }
  } catch {
    // Fall back safely
  }
  if (typeof window !== 'undefined') {
    try {
      const stored = sanitizeInternalPath(window.sessionStorage.getItem(ORIGIN_STORAGE_KEY));
      if (stored && (!currentPathname || !stored.startsWith(currentPathname))) {
        return stored;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return sanitizeInternalPath(fallback) || '/thai';
}

export function marketLabelForOrigin(href) {
  if (!href) return 'กระดานเทรด';
  if (href.startsWith('/dr')) return 'หน้า DR80';
  if (href.startsWith('/us')) return 'หน้าหุ้นสหรัฐฯ';
  if (href.startsWith('/tfex')) return 'หน้า TFEX';
  if (href.startsWith('/thai')) return 'หน้าหุ้นไทย';
  if (href.startsWith('/backtest')) return 'หน้าผลงาน Backtest';
  return 'กระดานก่อนหน้า';
}
