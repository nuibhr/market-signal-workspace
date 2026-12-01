import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { getBrokerStaffRole, isAdmin } from '../../../../membership/store.mjs';
import {
  createOrUpdateAffiliatePartner,
  getAffiliateProfile,
  listAffiliateDashboard,
  markAffiliateCommissionStatus,
  MIN_PAYOUT_THB,
  recordManualAffiliateCommission,
} from '../../../../membership/affiliates.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function csvCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function canAccessAffiliateDashboard(member) {
  if (!member?.id) return false;
  if (isAdmin(member) || getBrokerStaffRole(member)) return true;
  const aff = await getAffiliateProfile(member);
  return aff?.status === 'active';
}

export async function GET(request) {
  let member = null;
  try { member = await currentMember(request); } catch {}
  if (!(await canAccessAffiliateDashboard(member))) {
    return Response.json({ error: 'FORBIDDEN' }, { status: 403, headers: privateHeaders });
  }
  const q = new URL(request.url).searchParams;
  const format = q.get('format') || 'json';
  const dashboard = await listAffiliateDashboard(member, {
    status: q.get('status') || 'all',
    source: q.get('source') || 'all',
    q: q.get('q') || '',
  });

  if (format === 'csv' && isAdmin(member)) {
    const scope = q.get('scope') || 'payout';
    const day = new Date().toISOString().slice(0, 10);
    if (scope === 'payout') {
      const header = ['ชื่อพาร์ทเนอร์', 'รหัสแนะนำ', 'อัตราคอม (%)', 'พร้อมเพย์ / เลขบัญชีรับโอน', 'ลูกค้าจ่ายแล้ว (คน)', 'ยอดรอโอน (บาท)', 'เกณฑ์โอนขั้นต่ำ 500 บ.'];
      const eligible = (dashboard.partners || []).filter((p) => Number(p.pending_commission_thb || 0) >= MIN_PAYOUT_THB);
      const lines = [header.map(csvCell).join(',')];
      for (const p of eligible) {
        lines.push([
          p.partner_name || '',
          p.code || '',
          p.commission_rate_pct ?? 30,
          p.payout_note || '(ยังไม่กรอกพร้อมเพย์)',
          p.active_subscribers ?? 0,
          Number(p.pending_commission_thb || 0).toFixed(2),
          'ถึงเกณฑ์โอน',
        ].map(csvCell).join(','));
      }
      return new Response(`\uFEFF${lines.join('\r\n')}`, {
        status: 200,
        headers: {
          ...privateHeaders,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="nugaom-affiliate-payout-500plus-${day}.csv"`,
        },
      });
    }

    const header = ['วันที่เกิดรายการ', 'พาร์ทเนอร์', 'รหัส', 'ลูกค้าที่แนะนำ', 'แพ็กเกจ', 'ยอดขาย (บาท)', 'ค่าคอม (บาท)', 'สถานะ', 'เลขบิล/อ้างอิง', 'หมายเหตุโอน'];
    const lines = [header.map(csvCell).join(',')];
    for (const c of dashboard.commissions || []) {
      lines.push([
        c.created_at ? new Date(c.created_at).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' }) : '',
        c.partner_name || '',
        c.referral_code || '',
        c.referred_member_name || '',
        c.plan_id || '',
        Number(c.gross_amount_thb || 0).toFixed(2),
        Number(c.commission_thb || 0).toFixed(2),
        c.status || '',
        c.invoice_id || '',
        c.payout_note || '',
      ].map(csvCell).join(','));
    }
    return new Response(`\uFEFF${lines.join('\r\n')}`, {
      status: 200,
      headers: {
        ...privateHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="nugaom-affiliate-commissions-${day}.csv"`,
      },
    });
  }

  return Response.json(dashboard, { headers: privateHeaders });
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  let member = null;
  try { member = await currentMember(request); } catch {}
  if (!isAdmin(member)) {
    return Response.json({ error: 'FORBIDDEN' }, { status: 403, headers: privateHeaders });
  }
  const limited = await rateLimit('admin-affiliates', member.id, 30);
  if (limited) return limited;

  let body;
  try {
    body = await readJsonBody(request, 8192);
  } catch (error) {
    return requestErrorResponse(error);
  }

  try {
    const action = body?.action;
    let outcome = null;
    if (action === 'create-partner') {
      outcome = await createOrUpdateAffiliatePartner(member, {
        memberId: body.memberId,
        code: body.code,
        commissionRatePct: body.commissionRatePct ?? 30,
        status: body.status || 'active',
        payoutNote: body.payoutNote || '',
      });
    } else if (action === 'mark-commission-status') {
      outcome = await markAffiliateCommissionStatus(member, body.commissionId, {
        status: body.status,
        payoutNote: body.payoutNote,
      });
    } else if (action === 'record-manual-commission') {
      outcome = await recordManualAffiliateCommission(member, {
        referredMemberId: body.referredMemberId,
        grossAmountThb: body.grossAmountThb,
        planId: body.planId || 'pro',
        interval: body.interval || 'month',
        note: body.note || '',
      });
    } else {
      return Response.json({ error: 'INVALID_ACTION' }, { status: 400, headers: privateHeaders });
    }

    const dashboard = await listAffiliateDashboard(member);
    return Response.json({ ok: true, outcome, ...dashboard }, { headers: privateHeaders });
  } catch (error) {
    const code = error?.message || 'AFFILIATE_ACTION_FAILED';
    const known400 = new Set([
      'INVALID_MEMBER_ID', 'MEMBER_NOT_FOUND', 'INVALID_REFERRAL_CODE',
      'INVALID_COMMISSION_RATE', 'INVALID_STATUS', 'REFERRAL_CODE_TAKEN',
      'INVALID_AMOUNT', 'NO_REFERRER', 'PARTNER_NOT_FOUND', 'COMMISSION_NOT_FOUND',
    ]);
    return Response.json(
      { error: code },
      { status: code === 'FORBIDDEN' ? 403 : known400.has(code) ? 400 : 500, headers: privateHeaders }
    );
  }
}
