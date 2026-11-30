import { NextResponse } from 'next/server.js';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../../security/request-guard.mjs';
import { createSession, isConfigured, upsertLineMember } from '../../../../../membership/store.mjs';
import { attributeReferralToMember, REFERRAL_COOKIE } from '../../../../../membership/affiliates.mjs';
import { currentMember, privateHeaders, sameOrigin, secureCookie, SESSION_COOKIE } from '../../../../../membership/server.mjs';
import { DEMO_COOKIE } from '../../../../../membership/demo-policy.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function configuredLiffId(env = process.env) {
  const raw = String(env.LINE_LIFF_ID || env.NEXT_PUBLIC_LINE_LIFF_ID || '').trim();
  return /^[0-9]+-[A-Za-z0-9]+$/.test(raw) ? raw : null;
}

export async function GET(request) {
  const liffId = configuredLiffId();
  let member = null;
  try {
    member = await currentMember(request);
  } catch {
    member = null;
  }
  const configured = isConfigured();
  return Response.json(
    {
      configured,
      enabled: Boolean(liffId && configured),
      liffId: configured ? liffId : null,
      authenticated: Boolean(member && !member.demo),
    },
    { headers: privateHeaders }
  );
}

export async function handleLiffPost(request, { fetcher = fetch, env = process.env } = {}) {
  if (!sameOrigin(request)) {
    return Response.json({ ok: false, error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  if (!isConfigured()) {
    return Response.json({ ok: false, error: 'LINE_NOT_CONFIGURED' }, { status: 503, headers: privateHeaders });
  }

  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'liff';
  const limited = await rateLimit('line-liff-login', clientIp, 30);
  if (limited) return limited;

  let body;
  try {
    body = await readJsonBody(request, 8192);
  } catch (err) {
    return requestErrorResponse(err);
  }

  const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
  if (!idToken || idToken.length > 6000 || idToken.split('.').length !== 3) {
    return Response.json({ ok: false, error: 'INVALID_ID_TOKEN' }, { status: 400, headers: privateHeaders });
  }

  try {
    const verified = await fetcher('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        id_token: idToken,
        client_id: env.LINE_CHANNEL_ID,
      }),
    });
    if (!verified.ok) {
      return Response.json({ ok: false, error: 'INVALID_ID_TOKEN' }, { status: 401, headers: privateHeaders });
    }
    const identity = await verified.json();
    if (
      typeof identity?.sub !== 'string' ||
      !/^U[a-f0-9]{32}$/i.test(identity.sub) ||
      !Number.isFinite(identity.exp) ||
      identity.exp * 1000 <= Date.now() ||
      identity.iss !== 'https://access.line.me' ||
      identity.aud !== env.LINE_CHANNEL_ID
    ) {
      return Response.json({ ok: false, error: 'INVALID_ID_TOKEN' }, { status: 401, headers: privateHeaders });
    }

    const member = await upsertLineMember({
      lineId: identity.sub,
      displayName: typeof identity.name === 'string' && identity.name.trim() ? identity.name.trim() : 'สมาชิก LINE',
      pictureUrl: typeof identity.picture === 'string' && identity.picture.startsWith('https://') ? identity.picture : null,
    });

    const refCookie = request.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${REFERRAL_COOKIE}=([^;]+)`))?.[1] || '';
    let decodedCookieRef = '';
    if (refCookie) {
      try { decodedCookieRef = decodeURIComponent(refCookie); } catch { decodedCookieRef = refCookie; }
    }
    const bodyRef = typeof body?.refCode === 'string' ? body.refCode.trim() : '';
    const effectiveRef = decodedCookieRef || bodyRef;
    let refAttribution = null;
    if (effectiveRef) {
      try {
        refAttribution = await attributeReferralToMember(member.id, effectiveRef);
      } catch {}
    }

    const session = await createSession(member.id);
    const response = NextResponse.json(
      {
        ok: true,
        member: {
          id: member.id,
          displayName: member.display_name,
          pictureUrl: member.picture_url,
        },
      },
      { headers: privateHeaders }
    );
    response.cookies.delete(DEMO_COOKIE);
    if (!decodedCookieRef && refAttribution?.code) {
      response.cookies.set(REFERRAL_COOKIE, refAttribution.code, {
        httpOnly: true,
        secure: secureCookie(request),
        sameSite: 'lax',
        path: '/',
        maxAge: 30 * 86400,
      });
    }
    response.cookies.set(SESSION_COOKIE, session.value, {
      httpOnly: true,
      secure: secureCookie(request),
      sameSite: 'lax',
      path: '/',
      expires: new Date(session.expiresAt),
    });
    return response;
  } catch {
    return Response.json({ ok: false, error: 'LINE_VERIFY_FAILED' }, { status: 502, headers: privateHeaders });
  }
}

export async function POST(request) {
  return handleLiffPost(request);
}
