import { NextResponse } from 'next/server.js';
import { storage } from '../../../../storage/database.mjs';
import {
  SESSION_COOKIE,
  currentMember,
  privateHeaders,
  sameOrigin,
  secureCookie,
} from '../../../../membership/server.mjs';
import { DEMO_COOKIE } from '../../../../membership/demo-policy.mjs';
import { DEV_PROFILES, isLocalDevRequest } from '../../../../membership/dev-mode-policy.mjs';
import { createSession, deleteSession, upsertLineMember } from '../../../../membership/store.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DAY_MS = 86_400_000;
const disabled = () => Response.json({ error: 'DEV_MODE_DISABLED' }, { status: 404, headers: privateHeaders });

function firstEnvId(varName) {
  return process.env[varName]?.split(',').map((s) => s.trim()).find(Boolean) || '';
}

function resolveDevIdentity(profileId) {
  switch (profileId) {
    case 'super_admin':
      return { lineId: firstEnvId('ADMIN_LINE_IDS'), displayName: 'Super Admin (Owner)', mode: 'staff' };
    case 'asl_kaija':
      return {
        lineId: firstEnvId('BROKER_050_KAIJA_ADMIN_LINE_IDS') || firstEnvId('BROKER_ASL_KAIJA_LINE_IDS'),
        displayName: 'ทีม ASL ไก่จ๋า (050)',
        mode: 'staff',
      };
    case 'asl_mira':
      return {
        lineId: firstEnvId('BROKER_050_MIRA_ADMIN_LINE_IDS') || firstEnvId('BROKER_ASL_MIRA_LINE_IDS') || 'U050MIRA0500500500500500500500500',
        displayName: 'ทีม ASL Mira (050)',
        mode: 'staff',
      };
    case 'asl_toke':
      return {
        lineId: firstEnvId('BROKER_050_TOKE_ADMIN_LINE_IDS') || firstEnvId('BROKER_ASL_TOKE_LINE_IDS') || 'U050TOKE0500500500500500500500500',
        displayName: 'ทีม ASL Toke (050)',
        mode: 'staff',
      };
    case 'asl_all':
      return {
        lineId: firstEnvId('BROKER_050_ADMIN_LINE_IDS') || firstEnvId('BROKER_ASL_LINE_IDS'),
        displayName: 'เจ้าหน้าที่ บล.เอเอสแอล (050)',
        mode: 'staff',
      };
    case 'trinity':
      return {
        lineId: firstEnvId('BROKER_022_ADMIN_LINE_IDS') || firstEnvId('BROKER_TRINITY_LINE_IDS'),
        displayName: 'เจ้าหน้าที่ บล.ทรีนีตี้ (022)',
        mode: 'staff',
      };
    case 'pi':
      return {
        lineId: firstEnvId('BROKER_003_ADMIN_LINE_IDS') || firstEnvId('BROKER_PI_LINE_IDS'),
        displayName: 'เจ้าหน้าที่ บล.พาย (003)',
        mode: 'staff',
      };
    case 'affiliate':
      return { lineId: 'Udevlocalpartner00000000000000001', displayName: 'Dev Affiliate (30%)', mode: 'affiliate' };
    case 'customer_vip':
      return { lineId: 'Udevlocalcustvip00000000000000002', displayName: 'Dev ลูกค้า PRO VIP', mode: 'customer_vip' };
    case 'customer_trial':
      return { lineId: 'Udevlocalcusttrial000000000000003', displayName: 'Dev ลูกค้า Trial 14 วัน', mode: 'customer_trial' };
    case 'customer_new':
      return { lineId: 'Udevlocalcustnew00000000000000004', displayName: 'Dev สมาชิกใหม่', mode: 'customer_new' };
    case 'customer_expired':
      return { lineId: 'Udevlocalcustexp00000000000000005', displayName: 'Dev ลูกค้าหมดอายุ', mode: 'customer_expired' };
    default:
      return null;
  }
}

async function applyDevProfileState(memberId, mode) {
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  if (mode === 'staff' || mode === 'affiliate') {
    const future = new Date(nowMs + 365 * 10 * DAY_MS).toISOString();
    await storage.run(
      "UPDATE members SET subscription_ends_at = ?, portfolio_status = 'verified', updated_at = ? WHERE id = ?",
      future,
      now,
      memberId
    );
    if (mode === 'affiliate') {
      await storage.run(
        `INSERT INTO affiliate_partners (member_id, code, commission_rate_pct, status, payout_note, created_by, created_at, updated_at)
         VALUES (?, 'DEV_PARTNER', 30, 'active', 'Local dev test partner', ?, ?, ?)
         ON CONFLICT(member_id) DO UPDATE SET status = 'active', commission_rate_pct = 30, updated_at = excluded.updated_at`,
        memberId,
        memberId,
        now,
        now
      );
    }
    return;
  }

  if (mode === 'customer_vip') {
    const vipEnd = new Date(nowMs + 30 * DAY_MS).toISOString();
    await storage.run(
      `UPDATE members
       SET subscription_ends_at = ?, trial_ends_at = NULL, portfolio_status = 'verified',
           broker = '050', broker_team = 'kaija', vip_revoked_reason = NULL, vip_revoked_at = NULL, updated_at = ?
       WHERE id = ?`,
      vipEnd,
      now,
      memberId
    );
    return;
  }

  // Ensure synthetic billing rows don't override customer_trial / customer_new / customer_expired state
  await storage.run('DELETE FROM billing_subscriptions WHERE member_id = ?', memberId);
  await storage.run('DELETE FROM billing_checkouts WHERE member_id = ?', memberId);

  if (mode === 'customer_trial') {
    const trialEnd = new Date(nowMs + 14 * DAY_MS).toISOString();
    await storage.run(
      `UPDATE members
       SET subscription_ends_at = NULL, trial_started_at = ?, trial_ends_at = ?,
           portfolio_status = 'none', broker = NULL, broker_team = NULL, updated_at = ?
       WHERE id = ?`,
      now,
      trialEnd,
      now,
      memberId
    );
    return;
  }

  if (mode === 'customer_expired') {
    const startedAt = new Date(nowMs - 15 * DAY_MS).toISOString();
    const endedAt = new Date(nowMs - DAY_MS).toISOString();
    await storage.run(
      `UPDATE members
       SET subscription_ends_at = NULL, trial_started_at = ?, trial_ends_at = ?,
           portfolio_status = 'none', broker = NULL, broker_team = NULL, updated_at = ?
       WHERE id = ?`,
      startedAt,
      endedAt,
      now,
      memberId
    );
    return;
  }

  if (mode === 'customer_new') {
    await storage.run(
      `UPDATE members
       SET subscription_ends_at = NULL, trial_started_at = NULL, trial_ends_at = NULL,
           portfolio_status = 'none', broker = NULL, broker_team = NULL, updated_at = ?
       WHERE id = ?`,
      now,
      memberId
    );
  }
}

export async function GET(request) {
  if (!isLocalDevRequest(request)) return disabled();
  const member = await currentMember(request);
  return Response.json(
    {
      enabled: true,
      profiles: DEV_PROFILES,
      activeMember: member ? { id: member.id, displayName: member.display_name, lineId: member.line_id } : null,
    },
    { headers: privateHeaders }
  );
}

export async function POST(request) {
  if (!isLocalDevRequest(request)) return disabled();
  if (!sameOrigin(request)) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });

  const limited = await rateLimit('dev-login', 'global', 120);
  if (limited) return limited;

  try {
    const { profile = '' } = await readJsonBody(request, 2048);
    const meta = DEV_PROFILES.find((p) => p.id === profile);
    const spec = resolveDevIdentity(profile);
    if (!meta || !spec) {
      return Response.json({ error: 'INVALID_DEV_PROFILE' }, { status: 400, headers: privateHeaders });
    }
    if (!spec.lineId) {
      return Response.json({ error: 'DEV_IDENTITY_NOT_CONFIGURED' }, { status: 400, headers: privateHeaders });
    }

    let member = await storage.first('SELECT * FROM members WHERE line_id = ?', spec.lineId);
    if (!member) {
      member = await upsertLineMember({
        lineId: spec.lineId,
        displayName: spec.displayName,
        pictureUrl: null,
      });
    }

    await applyDevProfileState(member.id, spec.mode);
    const session = await createSession(member.id);

    const response = NextResponse.json(
      {
        ok: true,
        profile: meta.id,
        displayName: member.display_name,
        redirect: meta.redirect,
      },
      { headers: privateHeaders }
    );
    response.cookies.set(SESSION_COOKIE, session.value, {
      httpOnly: true,
      secure: secureCookie(request),
      sameSite: 'lax',
      path: '/',
      expires: new Date(session.expiresAt),
    });
    response.cookies.delete(DEMO_COOKIE);
    return response;
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function DELETE(request) {
  if (!isLocalDevRequest(request)) return disabled();
  if (!sameOrigin(request)) return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });

  const sessionVal = request.cookies?.get?.(SESSION_COOKIE)?.value;
  if (sessionVal) await deleteSession(sessionVal);
  const demoVal = request.cookies?.get?.(DEMO_COOKIE)?.value;
  if (demoVal) await deleteSession(demoVal);

  const response = NextResponse.json({ ok: true }, { headers: privateHeaders });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(DEMO_COOKIE);
  return response;
}
