const authOrigin = 'https://nugaom.invalid';
const returnRoutes = new Set([
  '/', '/account', '/admin', '/admin/webull', '/backtest', '/calendar', '/coach', '/coaches',
  '/community', '/daytrade', '/dr', '/markets', '/open-account', '/playbook', '/research', '/risk',
  '/shared', '/team', '/tfex', '/thai', '/us',
]);

export function lineReturnPath(value) {
  if (typeof value !== 'string' || value.length > 512 || !value.startsWith('/') ||
      value.startsWith('//') || /[\\\s\u0000-\u001f\u007f]/.test(value)) return null;
  const url = new URL(value, authOrigin);
  return url.origin === authOrigin && returnRoutes.has(url.pathname)
    ? url.pathname + url.search + url.hash
    : null;
}

export function lineLoginHref(returnTo) {
  const path = lineReturnPath(returnTo);
  return path ? `/api/auth/line/start?returnTo=${encodeURIComponent(path)}` : '/api/auth/line/start';
}
