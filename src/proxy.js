import { NextResponse } from 'next/server.js';

export const REFERRAL_COOKIE = 'nugaom_ref';
const REF_PATTERN = /^[A-Za-z0-9_-]{3,24}$/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function shouldUseSecureCookie(request) {
  try {
    const url = new URL(request.url);
    const proto = request.headers.get('x-forwarded-proto') || url.protocol.replace(/:$/, '');
    if (proto === 'https') return true;
    if (LOOPBACK_HOSTS.has(url.hostname)) return false;
    return process.env.NODE_ENV === 'production';
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

export function proxy(request) {
  const response = NextResponse.next();
  if (request.method !== 'GET' && request.method !== 'HEAD') return response;

  try {
    const url = new URL(request.url);
    const rawRef = url.searchParams.get('ref')?.trim() || '';
    if (!rawRef || !REF_PATTERN.test(rawRef)) return response;

    const normalized = rawRef.toUpperCase();
    // Preserve first-touch cookie if one is already set; otherwise lock immediately on first HTTP response
    // before any client-side hydration, LIFF auto-login, or quick navigation can race against it.
    const existing = request.cookies.get(REFERRAL_COOKIE)?.value?.trim();
    if (!existing || !REF_PATTERN.test(existing)) {
      response.cookies.set(REFERRAL_COOKIE, normalized, {
        httpOnly: true,
        secure: shouldUseSecureCookie(request),
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 86400,
      });
    }
  } catch {}

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|instrument-logos/|image-stock/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|woff2?)$).*)',
  ],
};
