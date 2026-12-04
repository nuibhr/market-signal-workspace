import { storage } from '../../../../storage/database.mjs';
import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { ASL_TEAMS, DEFAULT_BROKER_MONTHLY_TARGET_THB, digest, getBrokerStaffRole, issueCode, normalizeBrokerTeam, recordBrokerCommissionByStaff, bangkokMonth } from '../../../../membership/store.mjs';
import { readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';
import { resolveTelegramStaffPaymentDestination, sendTelegramMessage } from '../../../../notifications/broadcaster.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' };
const escapeHtml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function GET(request) {
  let member = null;
  try {
    member = await currentMember(request);
  } catch {
    member = null;
  }
  const role = getBrokerStaffRole(member);
  if (!role) {
    return Response.json({ success: false, error: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
  }

  const url = new URL(request.url);
  const reqBrokerId = url.searchParams.get('brokerId');
  const reqTeam = url.searchParams.get('brokerTeam');
  const leadType = url.searchParams.get('leadType');
  const status = url.searchParams.get('status');
  const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get('limit') || '100', 10)));

  // If officer for a specific broker (or ASL sub-team), forcibly lock to their scope!
  const targetBrokerId = role.isSuper ? reqBrokerId : role.brokerId;
  const targetTeam = !role.isSuper && role.brokerTeam ? role.brokerTeam : reqTeam;

  const currentMonth = bangkokMonth();
  const approvedMonthNeedle = `"volumeMonth":"${currentMonth}"`;
  let sql = `SELECT l.*, m.display_name AS member_display_name, m.portfolio_status AS member_portfolio_status,
    m.broker_monthly_volume_thb AS member_commission_thb, m.broker_volume_month AS member_volume_month,
    m.broker_trade_checked_at AS member_trade_checked_at,
    COALESCE(m.broker_volume_target_thb, ${DEFAULT_BROKER_MONTHLY_TARGET_THB}) AS member_target_thb, m.subscription_ends_at AS member_subscription_ends_at,
    m.vip_revoked_reason AS member_vip_revoked_reason,
    EXISTS(
      SELECT 1 FROM membership_events e
      WHERE e.member_id = l.member_id
        AND e.event_type = 'broker_vip_approved'
        AND e.details LIKE ?
    ) AS member_vip_approved_month
    FROM partner_account_leads l
    LEFT JOIN members m ON m.id = l.member_id
    WHERE 1=1`;
  const params = [`%${approvedMonthNeedle}%`];
  if (targetBrokerId) {
    sql += ' AND l.broker_id = ?';
    params.push(targetBrokerId);
  }
  if (targetTeam === 'unassigned') {
    sql += " AND l.broker_id = '050' AND (l.broker_team IS NULL OR l.broker_team = '')";
  } else if (targetTeam && Object.prototype.hasOwnProperty.call(ASL_TEAMS, targetTeam)) {
    sql += ' AND l.broker_team = ?';
    params.push(targetTeam);
  }
  if (leadType && ['new_account', 'existing_port'].includes(leadType)) {
    sql += ' AND l.lead_type = ?';
    params.push(leadType);
  }
  if (status && !['pending_owner_approval', 'failed_commission'].includes(status)) {
    sql += ' AND l.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY l.created_at DESC LIMIT ?';
  params.push(limit);

  try {
    const rawLeads = await storage.all(sql, ...params);
    const enrichedLeads = rawLeads.map(row => {
      const target = Math.max(0, Number(row.member_target_thb) || DEFAULT_BROKER_MONTHLY_TARGET_THB);
      const checkedThisMonth = Boolean(row.member_volume_month === currentMonth && row.member_trade_checked_at);
      const comm = row.member_volume_month === currentMonth ? Math.max(0, Number(row.member_commission_thb) || 0) : 0;
      const vipApprovedThisMonth = Boolean(row.member_vip_approved_month);
      const vipActive = Boolean(row.member_subscription_ends_at && Date.parse(row.member_subscription_ends_at) > Date.now());
      const commissionQualified = comm >= target;
      const commissionStatus = !checkedThisMonth ? 'unchecked' : commissionQualified ? 'passed' : 'failed';
      const vipPendingOwnerApproval = Boolean(row.member_id && commissionQualified && !vipApprovedThisMonth);
      return {
        ...row,
        brokerTeamLabel: row.broker_team ? (ASL_TEAMS[row.broker_team] || row.broker_team) : null,
        currentCommissionThb: comm,
        targetCommissionThb: target,
        commissionQualified,
        commissionCheckedThisMonth: checkedThisMonth,
        commissionStatus,
        vipActive,
        vipApprovedThisMonth,
        vipPendingOwnerApproval,
        currentMonth,
      };
    });
    const leads = status === 'pending_owner_approval'
      ? enrichedLeads.filter(row => row.vipPendingOwnerApproval)
      : status === 'failed_commission'
        ? enrichedLeads.filter(row => row.commissionStatus === 'failed')
        : enrichedLeads;

    // Summary scope: if broker admin (or sub-team), count only their own scope!
    const summaryClauses = [];
    const summaryParams = [];
    if (!role.isSuper) {
      summaryClauses.push('l.broker_id = ?');
      summaryParams.push(role.brokerId);
      if (role.brokerTeam) {
        summaryClauses.push('l.broker_team = ?');
        summaryParams.push(role.brokerTeam);
      }
    }
    const summaryFilter = summaryClauses.length ? `WHERE ${summaryClauses.join(' AND ')}` : '';
    const summary = await storage.first(`
      SELECT
        COUNT(*) as totalLeads,
        COALESCE(SUM(l.status = 'new'), 0) as newLeads,
        COALESCE(SUM(l.status = 'contacted'), 0) as contactedLeads,
        COALESCE(SUM(l.status = 'account_opened'), 0) as openedLeads,
        COALESCE(SUM(l.broker_id = '003'), 0) as piLeads,
        COALESCE(SUM(l.broker_id = '022'), 0) as trinityLeads,
        COALESCE(SUM(l.broker_id = '050'), 0) as aslLeads,
        COALESCE(SUM(l.broker_id = '050' AND l.broker_team = 'kaija'), 0) as aslKaijaLeads,
        COALESCE(SUM(l.broker_id = '050' AND l.broker_team = 'mira'), 0) as aslMiraLeads,
        COALESCE(SUM(l.broker_id = '050' AND l.broker_team = 'toke'), 0) as aslTokeLeads,
        COALESCE(SUM(l.broker_id = '050' AND (l.broker_team IS NULL OR l.broker_team = '')), 0) as aslUnassignedLeads,
        COALESCE(SUM(l.lead_type = 'existing_port'), 0) as existingPortLeads,
        COALESCE(SUM(l.lead_type = 'new_account'), 0) as newAccountLeads,
        COALESCE(SUM(
          l.member_id IS NOT NULL
          AND m.broker_volume_month = ?
          AND COALESCE(m.broker_monthly_volume_thb, 0) >= COALESCE(m.broker_volume_target_thb, ${DEFAULT_BROKER_MONTHLY_TARGET_THB})
          AND NOT EXISTS(
            SELECT 1 FROM membership_events e
            WHERE e.member_id = l.member_id
              AND e.event_type = 'broker_vip_approved'
              AND e.details LIKE ?
          )
        ), 0) as pendingOwnerApprovalLeads,
        COALESCE(SUM(
          l.member_id IS NOT NULL
          AND m.broker_volume_month = ?
          AND m.broker_trade_checked_at IS NOT NULL
          AND COALESCE(m.broker_monthly_volume_thb, 0) < COALESCE(m.broker_volume_target_thb, ${DEFAULT_BROKER_MONTHLY_TARGET_THB})
        ), 0) as failedCommissionLeads
      FROM partner_account_leads l
      LEFT JOIN members m ON m.id = l.member_id
      ${summaryFilter}
    `, currentMonth, `%${approvedMonthNeedle}%`, currentMonth, ...summaryParams);

    return Response.json({ success: true, leads, summary, brokerRole: role }, { headers: NO_STORE });
  } catch (err) {
    console.error('[Admin Partner Leads GET] Failed:', err?.message);
    return Response.json({ success: false, error: 'LOAD_LEADS_FAILED' }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request) {
  let member = null;
  try {
    member = await currentMember(request);
  } catch {
    member = null;
  }
  const role = getBrokerStaffRole(member);
  if (!role) {
    return Response.json({ success: false, error: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
  }

  if (!sameOrigin(request)) {
    return Response.json({ success: false, error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  let body;
  try {
    body = await readJsonBody(request, 8192);
  } catch (e) {
    return requestErrorResponse(e);
  }

  const { id, status, notes } = body || {};
  if (!id) {
    return Response.json({ success: false, error: 'ID_REQUIRED' }, { status: 400, headers: NO_STORE });
  }

  const validStatuses = ['new', 'contacted', 'in_progress', 'account_opened', 'cancelled'];
  if (status && !validStatuses.includes(status)) {
    return Response.json({ success: false, error: 'INVALID_STATUS' }, { status: 400, headers: NO_STORE });
  }

  try {
    // If broker admin (or ASL sub-team), ensure lead belongs to their broker & team!
    const existing = await storage.first('SELECT * FROM partner_account_leads WHERE id = ?', id);
    if (
      !existing ||
      (!role.isSuper && existing.broker_id !== role.brokerId) ||
      (!role.isSuper && role.brokerTeam && existing.broker_team !== role.brokerTeam)
    ) {
      return Response.json({ success: false, error: 'FORBIDDEN_BROKER_MISMATCH', message: 'ท่านสามารถจัดการได้เฉพาะลูกค้าของทีม/โบรกเกอร์ท่านเท่านั้น' }, { status: 403, headers: NO_STORE });
    }

    const now = new Date().toISOString();

    if (body?.action === 'assign-team') {
      if (!role.isSuper && !(role.brokerId === '050' && !role.brokerTeam)) {
        return Response.json({ success: false, error: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
      }
      if (existing.broker_id !== '050') {
        return Response.json({ success: false, error: 'TEAM_ONLY_FOR_ASL' }, { status: 400, headers: NO_STORE });
      }
      const nextTeam = normalizeBrokerTeam('050', body.brokerTeam);
      await storage.run('UPDATE partner_account_leads SET broker_team = ?, updated_at = ? WHERE id = ?', nextTeam, now, id);
      if (existing.member_id) {
        await storage.run('UPDATE members SET broker_team = ? WHERE id = ?', nextTeam, existing.member_id);
      }
      return Response.json({ success: true, id, brokerTeam: nextTeam, brokerTeamLabel: nextTeam ? ASL_TEAMS[nextTeam] : null, updatedAt: now }, { headers: NO_STORE });
    }

    if (body?.action === 'approve-issue-code') {
      if (!role.isSuper) {
        return Response.json(
          { success: false, error: 'SUPER_ADMIN_APPROVAL_REQUIRED', message: 'เฉพาะเจ้าของระบบ (Super Admin) เท่านั้นที่อนุมัติออกโค้ดต่อสิทธิ์ได้' },
          { status: 403, headers: NO_STORE }
        );
      }
      if (!existing.member_id) {
        return Response.json(
          { success: false, error: 'MEMBER_NOT_LINKED', message: 'ลูกค้ารายนี้ยังไม่ได้ผูกบัญชี LINE ในระบบ ไม่สามารถออกโค้ดผูกตัวตนได้' },
          { status: 400, headers: NO_STORE }
        );
      }
      const linkedMember = await storage.first('SELECT * FROM members WHERE id = ?', existing.member_id);
      const currentMonth = bangkokMonth();
      const targetThb = Number(body.targetThb) || Number(linkedMember?.broker_volume_target_thb) || DEFAULT_BROKER_MONTHLY_TARGET_THB;
      const approveDays = Math.max(1, Math.min(365, Math.floor(Number(body.days) || 30)));
      const memberOutcome = await recordBrokerCommissionByStaff(member, {
        memberId: existing.member_id,
        brokerId: existing.broker_id,
        brokerTeam: existing.broker_team || null,
        accountNo: body.accountNo || existing.account_no || existing.phone || '',
        commissionThb: targetThb,
        targetThb,
        extendVipDays: 0,
        markOwnerApproved: true,
        note: typeof notes === 'string' && notes.trim()
          ? notes.trim()
          : `Owner อนุมัติ & ออกโค้ดต่อสิทธิ์ ${approveDays} วัน (บล.${existing.broker_name} เกณฑ์ ≥ ฿${targetThb.toLocaleString('en-US')})`,
      });
      const code = await issueCode(member, existing.member_id, body.operationId || undefined, {
        grantType: 'partner_vip',
        durationDays: approveDays,
        minVolumeThb: targetThb,
        note: `Owner อนุมัติต่อสิทธิ์ ${currentMonth} · ${existing.full_name} (${existing.broker_name})`,
      });
      const approvalNote = `[Owner อนุมัติ & ออกโค้ดต่อสิทธิ์ ${approveDays} วัน · ${currentMonth} · เกณฑ์ ≥ ฿${targetThb.toLocaleString('en-US')}]`;
      await storage.run(
        "UPDATE partner_account_leads SET status = 'account_opened', notes = ?, updated_at = ? WHERE id = ?",
        approvalNote,
        now,
        id
      );
      return Response.json(
        {
          success: true,
          id,
          status: 'account_opened',
          code,
          codeId: digest(code),
          grantType: 'partner_vip',
          durationDays: approveDays,
          minVolumeThb: targetThb,
          memberName: existing.full_name,
          lineDisplayName: linkedMember?.display_name || '',
          commissionThb: targetThb,
          vipExtended: false,
          codeIssued: true,
          memberOutcome,
          updatedAt: now,
        },
        { headers: NO_STORE }
      );
    }

    if (body?.action === 'reject-owner-approval') {
      if (!role.isSuper) {
        return Response.json(
          { success: false, error: 'SUPER_ADMIN_APPROVAL_REQUIRED', message: 'เฉพาะเจ้าของระบบ (Super Admin) เท่านั้นที่ปฏิเสธคำขออนุมัติได้' },
          { status: 403, headers: NO_STORE }
        );
      }
      const currentMonth = bangkokMonth();
      const targetThb = Number(body.targetThb) || DEFAULT_BROKER_MONTHLY_TARGET_THB;
      const reasonText = typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 180) : 'ชื่อ/พอร์ตไม่ตรงหรือไม่ผ่านเกณฑ์';
      if (existing.member_id) {
        await recordBrokerCommissionByStaff(member, {
          memberId: existing.member_id,
          brokerId: existing.broker_id,
          brokerTeam: existing.broker_team || null,
          accountNo: existing.account_no || existing.phone || '',
          commissionThb: 0,
          targetThb,
          extendVipDays: 0,
          note: `Owner ปฏิเสธการต่อสิทธิ์ ${currentMonth}: ${reasonText}`,
        });
      }
      const rejectNote = `[Owner ปฏิเสธ · ${currentMonth} · ${reasonText}]`;
      await storage.run(
        'UPDATE partner_account_leads SET notes = ?, updated_at = ? WHERE id = ?',
        rejectNote,
        now,
        id
      );
      return Response.json(
        {
          success: true,
          id,
          rejected: true,
          commissionStatus: 'failed',
          updatedAt: now,
        },
        { headers: NO_STORE }
      );
    }

    if (body?.action === 'approve-free-vip') {
      if (!role.isSuper) {
        return Response.json(
          { success: false, error: 'SUPER_ADMIN_APPROVAL_REQUIRED', message: 'เฉพาะเจ้าของระบบ (Super Admin) เท่านั้นที่อนุมัติสิทธิ์ใช้ฟรีได้' },
          { status: 403, headers: NO_STORE }
        );
      }
      if (!existing.member_id) {
        return Response.json(
          { success: false, error: 'MEMBER_NOT_LINKED', message: 'ลูกค้ารายนี้ยังไม่ได้ผูกบัญชี LINE ในระบบ' },
          { status: 400, headers: NO_STORE }
        );
      }
      const linkedMember = await storage.first('SELECT * FROM members WHERE id = ?', existing.member_id);
      const currentMonth = bangkokMonth();
      const targetThb = Number(body.targetThb) || Number(linkedMember?.broker_volume_target_thb) || DEFAULT_BROKER_MONTHLY_TARGET_THB;
      const recordedComm = linkedMember?.broker_volume_month === currentMonth ? Number(linkedMember?.broker_monthly_volume_thb || 0) : 0;
      const effectiveComm = body.commissionThb !== undefined ? Math.round(Number(body.commissionThb)) : Math.max(recordedComm, targetThb);
      if (!Number.isFinite(effectiveComm) || effectiveComm < 0) {
        return Response.json({ success: false, error: 'INVALID_COMMISSION' }, { status: 400, headers: NO_STORE });
      }
      const approveDays = Math.max(1, Math.min(365, Math.floor(Number(body.days) || 30)));
      const memberOutcome = await recordBrokerCommissionByStaff(member, {
        memberId: existing.member_id,
        brokerId: existing.broker_id,
        brokerTeam: existing.broker_team || null,
        accountNo: body.accountNo || existing.account_no || existing.phone || '',
        commissionThb: effectiveComm,
        targetThb,
        extendVipDays: approveDays,
        note: typeof notes === 'string' && notes.trim()
          ? notes.trim()
          : `Super Admin อนุมัติสิทธิ์ใช้ฟรี ${approveDays} วัน (บล.${existing.broker_name} ค่าคอม ฿${effectiveComm.toLocaleString('en-US')})`,
      });
      const approvalNote = `[Owner อนุมัติใช้ฟรี ${approveDays} วัน · ${currentMonth} · ค่าคอม ฿${effectiveComm.toLocaleString('en-US')}]`;
      await storage.run(
        "UPDATE partner_account_leads SET status = 'account_opened', notes = ?, updated_at = ? WHERE id = ?",
        approvalNote,
        now,
        id
      );
      return Response.json(
        {
          success: true,
          id,
          status: 'account_opened',
          commissionThb: effectiveComm,
          vipExtended: memberOutcome.vipExtended,
          memberOutcome,
          updatedAt: now,
        },
        { headers: NO_STORE }
      );
    }

    if (body?.action === 'record-commission') {
      const targetThb = Number(body.targetThb) || DEFAULT_BROKER_MONTHLY_TARGET_THB;
      const isPassFailMode = typeof body.passed === 'boolean';
      const comm = isPassFailMode ? (body.passed ? targetThb : 0) : Number(body.commissionThb);
      if (!Number.isFinite(comm) || comm < 0) {
        return Response.json({ success: false, error: 'INVALID_COMMISSION' }, { status: 400, headers: NO_STORE });
      }
      const roundedComm = Math.round(comm);
      const passed = roundedComm >= targetThb;
      const canAutoExtend = role.isSuper && (isPassFailMode ? body.extendVip === true : body.extendVip !== false) && passed;
      let memberOutcome = null;
      if (existing.member_id) {
        memberOutcome = await recordBrokerCommissionByStaff(member, {
          memberId: existing.member_id,
          brokerId: existing.broker_id,
          brokerTeam: existing.broker_team || role.brokerTeam || null,
          accountNo: body.accountNo || existing.account_no || existing.phone || '',
          commissionThb: roundedComm,
          targetThb,
          extendVipDays: canAutoExtend ? 30 : 0,
          note: typeof notes === 'string' && notes.trim()
            ? notes.trim()
            : passed
              ? `ติ๊กผ่านเกณฑ์ค่าคอม ≥ ฿${targetThb.toLocaleString('en-US')} (บล.${existing.broker_name})`
              : `ติ๊กไม่ผ่านเกณฑ์ค่าคอม < ฿${targetThb.toLocaleString('en-US')} (บล.${existing.broker_name})`,
        });
      }
      const monthLabel = bangkokMonth();
      const pendingOwnerApproval = Boolean(!role.isSuper && existing.member_id && passed);
      const autoNote = typeof notes === 'string' && notes.trim()
        ? notes.trim().slice(0, 500)
        : passed
          ? pendingOwnerApproval
            ? `[ผลตรวจ ${monthLabel}: ✅ ผ่านเกณฑ์ ≥ ฿${targetThb.toLocaleString('en-US')} · รอ Owner อนุมัติโค้ด]`
            : `[ผลตรวจ ${monthLabel}: ✅ ผ่านเกณฑ์ ≥ ฿${targetThb.toLocaleString('en-US')}]`
          : `[ผลตรวจ ${monthLabel}: ❌ ไม่ผ่านเกณฑ์ < ฿${targetThb.toLocaleString('en-US')}]`;
      const nextStatus = canAutoExtend && existing.status !== 'account_opened'
        ? 'account_opened'
        : existing.status === 'new' && passed
          ? 'contacted'
          : existing.status;
      await storage.run(
        'UPDATE partner_account_leads SET status = ?, notes = ?, updated_at = ? WHERE id = ?',
        nextStatus,
        autoNote,
        now,
        id
      );
      if (!role.isSuper && existing.member_id && (pendingOwnerApproval || isPassFailMode) && process.env.NODE_ENV !== 'test') {
        const ownerDest = resolveTelegramStaffPaymentDestination();
        if (process.env.TELEGRAM_BOT_TOKEN && ownerDest?.chatId) {
          const linkedMember = await storage.first('SELECT display_name FROM members WHERE id = ?', existing.member_id);
          const teamTag = existing.broker_team ? ` (${ASL_TEAMS[existing.broker_team] || existing.broker_team})` : '';
          const lineName = linkedMember?.display_name || 'ไม่พบชื่อบัญชี LINE';
          const text = passed
            ? `✅ <b>บล.ติ๊กผ่านเกณฑ์ค่าคอม ≥ ฿${targetThb.toLocaleString('en-US')} (รอ Owner อนุมัติออกโค้ด)</b>\n` +
              `• ผู้ตรวจ: ${escapeHtml(role.brokerName)}${escapeHtml(teamTag)}\n` +
              `• ชื่อลูกค้าที่ยื่นพอร์ต: <b>${escapeHtml(existing.full_name)}</b>\n` +
              `• ชื่อบัญชี LINE ในระบบ: <b>${escapeHtml(lineName)}</b>\n` +
              `• เลขพอร์ต: <code>${escapeHtml(existing.account_no || 'ไม่ระบุ')}</code> · โทร: ${escapeHtml(existing.phone || '-')}\n` +
              `• ผลตรวจเดือน ${escapeHtml(monthLabel)}: <b>✅ ผ่านเกณฑ์ (≥ ฿${targetThb.toLocaleString('en-US')})</b>\n` +
              `👉 เข้าหน้า /admin เพื่อตรวจเทียบชื่อและกดอนุมัติออกโค้ด NUG-... เฉพาะบัญชีนี้`
            : `❌ <b>บล.ติ๊กไม่ผ่านเกณฑ์ค่าคอมเดือน ${escapeHtml(monthLabel)}</b>\n` +
              `• ผู้ตรวจ: ${escapeHtml(role.brokerName)}${escapeHtml(teamTag)}\n` +
              `• ชื่อลูกค้าที่ยื่นพอร์ต: <b>${escapeHtml(existing.full_name)}</b>\n` +
              `• ชื่อบัญชี LINE ในระบบ: <b>${escapeHtml(lineName)}</b>\n` +
              `• เลขพอร์ต: <code>${escapeHtml(existing.account_no || 'ไม่ระบุ')}</code>\n` +
              `• ผลตรวจ: <b>❌ ไม่ผ่านเกณฑ์ (&lt; ฿${targetThb.toLocaleString('en-US')})</b> — ยังไม่อนุมัติต่อสิทธิ์รอบนี้`;
          sendTelegramMessage({
            token: process.env.TELEGRAM_BOT_TOKEN,
            chatId: ownerDest.chatId,
            messageThreadId: ownerDest.messageThreadId,
            text,
          }).catch((err) => {
            console.warn('[Admin Partner Leads] Owner Telegram notification failed:', err?.message);
          });
        }
      }
      return Response.json(
        {
          success: true,
          id,
          status: nextStatus,
          passed,
          commissionStatus: passed ? 'passed' : 'failed',
          commissionThb: roundedComm,
          targetCommissionThb: targetThb,
          vipExtended: Boolean(memberOutcome?.vipExtended),
          pendingOwnerApproval,
          memberOutcome,
          updatedAt: now,
        },
        { headers: NO_STORE }
      );
    }

    let updateSql = 'UPDATE partner_account_leads SET updated_at = ?';
    const params = [now];
    if (status) {
      updateSql += ', status = ?';
      params.push(status);
    }
    if (typeof notes === 'string') {
      updateSql += ', notes = ?';
      params.push(notes.slice(0, 500));
    }
    updateSql += ' WHERE id = ?';
    params.push(id);

    await storage.run(updateSql, ...params);
    return Response.json({ success: true, id, status, updatedAt: now }, { headers: NO_STORE });
  } catch (err) {
    console.error('[Admin Partner Leads GET] Failed:', err?.message);
    return Response.json({ success: false, error: 'LOAD_LEADS_FAILED' }, { status: 500, headers: NO_STORE });
  }
}

