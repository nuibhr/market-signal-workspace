import { storage } from '../../../../storage/database.mjs';
import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { ASL_TEAMS, getBrokerStaffRole, normalizeBrokerTeam, submitPortfolio } from '../../../../membership/store.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';
import { sendTelegramMessage, resolveTelegramStaffLeadDestination } from '../../../../notifications/broadcaster.mjs';
import { issueMemberJoinRequestInvite, isVipMembershipActive } from '../../../../notifications/vip-access.mjs';
import { randomUUID } from 'node:crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' };
const escapeHtml = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const safeDecodeUriComponent = (value) => {
  try { return decodeURIComponent(value || ''); } catch { return ''; }
};

const BROKER_CONFIG = {
  '003': {
    id: '003',
    name: 'Pi Securities (บล.พาย)',
    thaiName: 'บล.พาย (มหาชน)',
    tag: 'OFFICIAL PARTNER',
  },
  '022': {
    id: '022',
    name: 'Trinity Securities (บล.ทรีนีตี้)',
    thaiName: 'บล.ทรีนีตี้',
    tag: 'OFFICIAL PARTNER',
  },
  '050': {
    id: '050',
    name: 'ASL Securities (บล.เอเอสแอล)',
    thaiName: 'บล.เอเอสแอล',
    tag: 'OFFICIAL PARTNER',
  },
};

function inferAslTeamFromCode(raw) {
  const code = String(raw || '').trim().toUpperCase();
  if (!code) return null;
  if (code.includes('KAIJA')) return 'kaija';
  if (code.includes('MIRA')) return 'mira';
  if (code.includes('TOKE')) return 'toke';
  return null;
}

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ success: false, error: 'INVALID_ORIGIN' }, { status: 403, headers: NO_STORE });
  }

  let body;
  try {
    body = await readJsonBody(request, 16384);
  } catch (e) {
    return requestErrorResponse(e);
  }

  const {
    brokerId = '022',
    brokerTeam = null,
    leadType = 'new_account', // 'new_account' | 'existing_port'
    accountNo = '',
    fullName = '',
    phone = '',
    lineId = '',
    email = '',
    interests = [],
    notes = '',
  } = body || {};

  // Validate broker
  if (!BROKER_CONFIG[brokerId]) {
    return Response.json(
      { success: false, error: 'INVALID_BROKER', message: 'กรุณาเลือกโบรกเกอร์พันธมิตรที่ถูกต้อง (Pi 003, Trinity 022 หรือ ASL 050)' },
      { status: 400, headers: NO_STORE }
    );
  }

  const validLeadType = leadType === 'existing_port' ? 'existing_port' : 'new_account';
  const trimmedAccountNo = String(accountNo || '').trim().slice(0, 40);

  if (validLeadType === 'existing_port' && (!trimmedAccountNo || trimmedAccountNo.length < 3)) {
    return Response.json(
      { success: false, error: 'ACCOUNT_NO_REQUIRED', message: 'กรุณาระบุเลขที่บัญชีหุ้น / เลขพอร์ตเพื่อยืนยันสิทธิ์' },
      { status: 400, headers: NO_STORE }
    );
  }

  // Validate fullName
  const trimmedName = String(fullName || '').trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    return Response.json(
      { success: false, error: 'INVALID_NAME', message: 'กรุณากรอกชื่อ-นามสกุลให้ถูกต้อง (2-100 ตัวอักษร)' },
      { status: 400, headers: NO_STORE }
    );
  }

  // Validate phone (Thai phone format, removing hyphens and spaces)
  const cleanedPhone = String(phone || '').replace(/[\s-]/g, '');
  if (!/^0[689]\d{8}$/.test(cleanedPhone) && !/^0\d{8,9}$/.test(cleanedPhone)) {
    return Response.json(
      { success: false, error: 'INVALID_PHONE', message: 'กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักให้ถูกต้อง (เช่น 0812345678)' },
      { status: 400, headers: NO_STORE }
    );
  }

  // Optional lineId & email sanitization
  const trimmedLineId = String(lineId || '').trim().slice(0, 80);
  const trimmedEmail = String(email || '').trim().slice(0, 120);
  if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return Response.json(
      { success: false, error: 'INVALID_EMAIL', message: 'รูปแบบอีเมลไม่ถูกต้อง' },
      { status: 400, headers: NO_STORE }
    );
  }

  let member = null;
  try {
    member = await currentMember();
  } catch {
    member = null;
  }
  const rateLimitKey = member?.id || cleanedPhone || 'lead-rate-limit';
  const limited = await rateLimit('partner-lead-submit', rateLimitKey, 5);
  if (limited) return limited;

  const cookieRef = request.headers.get('cookie')?.match(/(?:^|;\s*)nugaom_ref=([^;]+)/)?.[1] || '';
  const resolvedTeam = normalizeBrokerTeam(
    brokerId,
    brokerTeam || inferAslTeamFromCode(member?.referred_by_code) || inferAslTeamFromCode(safeDecodeUriComponent(cookieRef))
  );
  const teamLabel = resolvedTeam ? ASL_TEAMS[resolvedTeam] : null;
  const broker = BROKER_CONFIG[brokerId];
  const leadId = `lead_${randomUUID()}`;
  const now = new Date().toISOString();
  const safeInterests = Array.isArray(interests) ? interests.slice(0, 10).map((i) => String(i).slice(0, 50)) : [];
  const trimmedNotes = String(notes || '').trim().slice(0, 500);

  try {
    await storage.run(
      `INSERT INTO partner_account_leads (
        id, member_id, broker_id, broker_name, broker_team, full_name, phone, line_id, email,
        interests, status, notes, lead_type, account_no, ip_hash, user_agent, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?)`,
      leadId,
      member?.id || null,
      brokerId,
      broker.name,
      resolvedTeam,
      trimmedName,
      cleanedPhone,
      trimmedLineId || null,
      trimmedEmail || null,
      JSON.stringify(safeInterests),
      trimmedNotes || null,
      validLeadType,
      trimmedAccountNo || null,
      request.headers.get('x-forwarded-for')?.slice(0, 50) || 'client',
      request.headers.get('user-agent')?.slice(0, 200) || null,
      now,
      now
    );

    if (member?.id && resolvedTeam) {
      await storage.run('UPDATE members SET broker_team = COALESCE(broker_team, ?) WHERE id = ?', resolvedTeam, member.id);
    }

    // Dedicated Telegram Alert to Staff/Marketing Team ONLY (Never sent to customer channel!)
    const staffDest = resolveTelegramStaffLeadDestination(brokerId, process.env, resolvedTeam);
    if (process.env.TELEGRAM_BOT_TOKEN && staffDest.chatId) {
      const timeStr = new Date().toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
      const dateStr = new Date().toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' });
      const interestLabels = safeInterests.length > 0 ? safeInterests.join(', ') : validLeadType === 'existing_port' ? 'ขอรับสิทธิ์ VIP รายเดือน' : 'หุ้นไทย & DR ทั่วไป';

      const alertHeader = validLeadType === 'existing_port'
        ? `👑 <b>[แจ้งเตือนทีมมาร์เก็ตติ้ง] ลูกค้ายืนยันเลขพอร์ต VIP!</b>`
        : `📝 <b>[แจ้งเตือนทีมมาร์เก็ตติ้ง] ลูกค้าใหม่ขอเปิดบัญชีหุ้น!</b>`;

      const alertText = `${alertHeader}
────────────────────────
🏛️ <b>โบรกเกอร์:</b> <b>${escapeHtml(broker.name)}</b> (รหัส ${escapeHtml(brokerId)})${teamLabel ? ` · <b>${escapeHtml(teamLabel)}</b>` : ''}
${validLeadType === 'existing_port' ? `🆔 <b>เลขที่พอร์ต:</b> <code>${escapeHtml(trimmedAccountNo)}</code>\n` : ''}👤 <b>ชื่อ-สกุล:</b> ${escapeHtml(trimmedName)}
📞 <b>เบอร์โทรติดต่อ:</b> <code>${escapeHtml(cleanedPhone)}</code>
💬 <b>LINE ID:</b> <code>${escapeHtml(trimmedLineId || '—')}</code>
📧 <b>อีเมล:</b> <code>${escapeHtml(trimmedEmail || '—')}</code>
🎯 <b>${validLeadType === 'existing_port' ? 'สิทธิ์ที่ต้องการยืนยัน' : 'สิ่งที่สนใจ'}:</b> ${escapeHtml(interestLabels)}
${trimmedNotes ? `📝 <b>หมายเหตุ:</b> ${escapeHtml(trimmedNotes)}\n` : ''}⏱️ <b>เวลาส่งเรื่อง:</b> ${escapeHtml(dateStr)} เวลา ${escapeHtml(timeStr)} น.
────────────────────────
💾 <b>บันทึกในฐานข้อมูล:</b> ตาราง <code>partner_account_leads</code> (รหัส ${escapeHtml(leadId)})
⚡ <b>ขั้นตอนถัดไป (Action Required):</b>
${validLeadType === 'existing_port'
  ? `เจ้าหน้าที่/มาร์เก็ตติ้งของ ${escapeHtml(broker.name)} เข้าตรวจสอบในระบบหลังบ้านเพื่ออนุมัติสิทธิ์ VIP ให้ลูกค้า`
  : `เจ้าหน้าที่การตลาดของ ${escapeHtml(broker.name)} โทรติดต่อประสานงานเปิดบัญชีให้ลูกค้าโดยตรง`}`;

      sendTelegramMessage({
        token: process.env.TELEGRAM_BOT_TOKEN,
        chatId: staffDest.chatId,
        messageThreadId: staffDest.messageThreadId,
        text: alertText,
      }).catch((err) => {
        console.warn('[Partner Lead] Telegram staff notification skipped or failed:', err.message);
      });
    } else {
      console.info('[Partner Lead] Staff alert skipped: Dedicated staff Telegram channel not configured (TELEGRAM_CHAT_ID_STAFF / TELEGRAM_CHAT_ID_LEADS).');
    }

    // Sync portfolio to logged-in member record if available
    if (member && validLeadType === 'existing_port' && trimmedAccountNo) {
      try {
        await submitPortfolio(member, broker.name, trimmedAccountNo);
      } catch (err) {
        console.warn('[Partner Lead] Auto-submit portfolio to member record skipped:', err.message);
      }
    }

    // Issue a join-request Telegram VIP invite ONLY for verified active VIP members (never mint unverified direct invites for guests).
    const customerVipChatId = process.env.TELEGRAM_CHAT_ID_VIP || process.env.TELEGRAM_CHAT_ID_THAI || process.env.TELEGRAM_CHAT_ID;
    let inviteLink = null;
    if (member?.id && isVipMembershipActive(member) && process.env.TELEGRAM_BOT_TOKEN && customerVipChatId) {
      try {
        const invite = await issueMemberJoinRequestInvite({
          member,
          token: process.env.TELEGRAM_BOT_TOKEN,
          chatId: customerVipChatId,
          name: `VIP · ${trimmedName.slice(0, 16)} (${brokerId})`,
        });
        inviteLink = invite?.inviteLink || null;
      } catch (err) {
        console.warn('[Partner Lead] Telegram customer invite creation skipped or failed:', err.message);
      }
    }

    const confirmMessage = validLeadType === 'existing_port'
      ? `บันทึกข้อมูลแจ้งเลขพอร์ต ${broker.name} เรียบร้อยแล้ว เจ้าหน้าที่จะตรวจสอบเพื่อยืนยันสิทธิ์ VIP ให้ท่านโดยเร็ว`
      : `บันทึกข้อมูลขอเปิดบัญชี ${broker.name} สำเร็จ เจ้าหน้าที่การตลาดจะติดต่อประสานงานดูแลท่านโดยเร็ว`;

    return Response.json(
      {
        success: true,
        leadId,
        brokerId,
        brokerName: broker.name,
        brokerTeam: resolvedTeam,
        leadType: validLeadType,
        accountNo: trimmedAccountNo || null,
        inviteLink,
        trialActivated: true,
        message: confirmMessage,
      },
      { status: 201, headers: NO_STORE }
    );
  } catch (err) {
    console.error('[Partner Lead] Save failed:', err);
    return Response.json(
      { success: false, error: 'SAVE_FAILED', message: 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function GET(request) {
  let member = null;
  try {
    member = await currentMember();
  } catch {
    member = null;
  }
  const role = getBrokerStaffRole(member);
  if (!role) {
    return Response.json({ success: false, error: 'FORBIDDEN' }, { status: 403, headers: NO_STORE });
  }

  const url = new URL(request.url);
  const reqBrokerId = url.searchParams.get('brokerId');
  const leadType = url.searchParams.get('leadType');
  const status = url.searchParams.get('status');
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10)));

  // If officer for a specific broker, forcibly lock to their brokerId!
  const targetBrokerId = role.isSuper ? reqBrokerId : role.brokerId;

  let sql = 'SELECT * FROM partner_account_leads WHERE 1=1';
  const params = [];
  if (targetBrokerId) {
    sql += ' AND broker_id = ?';
    params.push(targetBrokerId);
  }
  if (!role.isSuper && role.brokerTeam) {
    sql += ' AND broker_team = ?';
    params.push(role.brokerTeam);
  }
  if (leadType && ['new_account', 'existing_port'].includes(leadType)) {
    sql += ' AND lead_type = ?';
    params.push(leadType);
  }
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  sql += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);

  try {
    const leads = await storage.all(sql, ...params);
    return Response.json({ success: true, leads, brokerRole: role }, { headers: NO_STORE });
  } catch (err) {
    console.error('[Partner Lead GET] Failed:', err?.message);
    return Response.json({ success: false, error: 'LOAD_LEADS_FAILED' }, { status: 500, headers: NO_STORE });
  }
}
