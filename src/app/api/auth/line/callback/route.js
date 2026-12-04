import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server.js';
import { lineReturnPath } from '../../../../../membership/return-path.mjs';
import { createSession, isConfigured, upsertLineMember, consumeLineFlow } from '../../../../../membership/store.mjs';
import { attributeReferralToMember, REFERRAL_COOKIE } from '../../../../../membership/affiliates.mjs';
import { OAUTH_COOKIE, SESSION_COOKIE, authBase, secureCookie } from '../../../../../membership/server.mjs';
import {DEMO_COOKIE} from '../../../../../membership/demo-policy.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function equal(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length === right.length && timingSafeEqual(left, right);
}
const RETURN_COOKIE = 'nugaom_auth_return';

function accountRedirect(request, status) {
  const requestedReturn = lineReturnPath(request.cookies.get(RETURN_COOKIE)?.value);
  const target = new URL(status === 'ok' && requestedReturn ? requestedReturn : '/account', authBase(request));
  if (status !== 'ok' && requestedReturn) target.searchParams.set('from', requestedReturn);
  if (target.pathname === '/account') target.searchParams.set('auth', status);
  const response = NextResponse.redirect(target);
  response.cookies.set(OAUTH_COOKIE, '', { path: '/api/auth/line', maxAge: 0 });
  response.cookies.set(RETURN_COOKIE, '', { path: '/api/auth/line', maxAge: 0 });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export async function GET(request) {
  if (!isConfigured()) return accountRedirect(request, 'unavailable');
  const params = new URL(request.url).searchParams;
  if (params.get('error')) return accountRedirect(request, 'cancelled');
  const raw = request.cookies.get(OAUTH_COOKIE)?.value;
  let flow;
  try { flow = (await consumeLineFlow(raw)); } catch { return accountRedirect(request, 'failed'); }
  if (!flow || !equal(params.get('state'), flow.state) || !flow.verifier || !flow.nonce || !Number.isFinite(flow.expires_at) || flow.expires_at <= Date.now() || !params.get('code')) {
    return accountRedirect(request, 'failed');
  }
  try {
    const exchange = await fetch('https://api.line.me/oauth2/v2.1/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, cache: 'no-store', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ grant_type: 'authorization_code', code: params.get('code'), redirect_uri: process.env.LINE_REDIRECT_URI,
        client_id: process.env.LINE_CHANNEL_ID, client_secret: process.env.LINE_CHANNEL_SECRET, code_verifier: flow.verifier }),
    });
    if (!exchange.ok) return accountRedirect(request, 'failed');
    const tokens = await exchange.json();
    if (!tokens.id_token) return accountRedirect(request, 'failed');
    const verified = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, cache: 'no-store', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ id_token: tokens.id_token, client_id: process.env.LINE_CHANNEL_ID, nonce: flow.nonce }),
    });
    if (!verified.ok) return accountRedirect(request, 'failed');
    const identity = await verified.json();
    if (typeof identity.sub !== 'string' || !/^U[a-f0-9]{32}$/i.test(identity.sub) || identity.nonce !== flow.nonce || !Number.isFinite(identity.exp) || identity.exp * 1000 <= Date.now() || identity.iss !== 'https://access.line.me' || identity.aud !== process.env.LINE_CHANNEL_ID) return accountRedirect(request, 'failed');
    const member = (await upsertLineMember({ lineId: identity.sub, displayName: typeof identity.name === 'string' ? identity.name : 'สมาชิก LINE', pictureUrl: typeof identity.picture === 'string' && identity.picture.startsWith('https://') ? identity.picture : null }));
    const refCode = request.cookies.get(REFERRAL_COOKIE)?.value;
    if (refCode) {
      try { await attributeReferralToMember(member.id, refCode); } catch {}
    }
    const session = (await createSession(member.id));
    const response = accountRedirect(request, 'ok');
    response.cookies.delete(DEMO_COOKIE);
    response.cookies.set(SESSION_COOKIE, session.value, { httpOnly: true, secure: secureCookie(request),
      sameSite: 'lax', path: '/', expires: new Date(session.expiresAt) });
    return response;
  } catch { return accountRedirect(request, 'failed'); }
}
