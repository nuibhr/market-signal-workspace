import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const tempDir = mkdtempSync(join(tmpdir(), 'nugaom-partner-leads-route-'));
const prevDbPath = process.env.DATABASE_PATH;
const prevSession = process.env.SESSION_SECRET;
const prevHash = process.env.PORTFOLIO_HASH_SECRET;

process.env.DATABASE_PATH = join(tempDir, 'leads.sqlite');
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'partner-leads-session-secret-'.repeat(3);
process.env.PORTFOLIO_HASH_SECRET = process.env.PORTFOLIO_HASH_SECRET || 'partner-leads-hash-secret-'.repeat(3);

const { GET, POST } = await import('./route.js');
const { getBrokerStaffRole, redeemCode, upsertLineMember, createSession } = await import('../../../../membership/store.mjs');
const { SESSION_COOKIE } = await import('../../../../membership/server.mjs');
const { membershipFor } = await import('../../../../membership/rights.mjs');
const { storage } = await import('../../../../storage/database.mjs');

test.after(() => {
  if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDbPath;
  if (prevSession === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = prevSession;
  if (prevHash === undefined) delete process.env.PORTFOLIO_HASH_SECRET;
  else process.env.PORTFOLIO_HASH_SECRET = prevHash;
  rmSync(tempDir, { recursive: true, force: true });
});

test('getBrokerStaffRole correctly classifies Super Admin vs Broker Officers', () => {
  const env = {
    ADMIN_LINE_IDS: 'U_SUPER_123',
    BROKER_003_ADMIN_LINE_IDS: 'U_PI_001',
    BROKER_022_ADMIN_LINE_IDS: 'U_TRINITY_001',
    BROKER_050_ADMIN_LINE_IDS: 'U_ASL_001',
  };

  // Super Admin
  const superRole = getBrokerStaffRole({ line_id: 'U_SUPER_123' }, env);
  assert.equal(superRole.isSuper, true);
  assert.equal(superRole.role, 'super_admin');

  // ASL Broker Admin
  const aslRole = getBrokerStaffRole({ line_id: 'U_ASL_001' }, env);
  assert.equal(aslRole.isSuper, false);
  assert.equal(aslRole.brokerId, '050');
  assert.equal(aslRole.brokerName, 'ASL Securities (บล.เอเอสแอล)');

  // Pi Broker Admin
  const piRole = getBrokerStaffRole({ line_id: 'U_PI_001' }, env);
  assert.equal(piRole.isSuper, false);
  assert.equal(piRole.brokerId, '003');

  // Trinity Broker Admin
  const trinityRole = getBrokerStaffRole({ line_id: 'U_TRINITY_001' }, env);
  assert.equal(trinityRole.isSuper, false);
  assert.equal(trinityRole.brokerId, '022');

  // Random member (not admin)
  const nonAdminRole = getBrokerStaffRole({ line_id: 'U_NORMAL_USER' }, env);
  assert.equal(nonAdminRole, null);

  // ASL sub-teams (ไก่จ๋า / Mira)
  const subEnv = {
    ...env,
    BROKER_050_KAIJA_ADMIN_LINE_IDS: 'U_ASL_KAIJA_01',
    BROKER_050_MIRA_ADMIN_LINE_IDS: 'U_ASL_MIRA_01',
  };
  const kaijaRole = getBrokerStaffRole({ line_id: 'U_ASL_KAIJA_01' }, subEnv);
  assert.equal(kaijaRole.brokerId, '050');
  assert.equal(kaijaRole.brokerTeam, 'kaija');
  const miraRole = getBrokerStaffRole({ line_id: 'U_ASL_MIRA_01' }, subEnv);
  assert.equal(miraRole.brokerId, '050');
  assert.equal(miraRole.brokerTeam, 'mira');
});

test('admin partner-leads GET denies unauthorized users', async () => {
  const req = new Request('http://localhost:3000/api/admin/partner-leads');
  const res = await GET(req);
  assert.equal(res.status, 403);
});

test('admin partner-leads POST denies unauthorized users', async () => {
  const req = new Request('http://localhost:3000/api/admin/partner-leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    body: JSON.stringify({ id: 'lead_123', status: 'contacted' }),
  });
  const res = await POST(req);
  assert.equal(res.status, 403);
});

test('POST /api/admin/partner-leads record-commission enforces broker isolation and requires Super Admin approval to grant free 30d VIP', async () => {
  const prevAdmins = process.env.ADMIN_LINE_IDS;
  const prevPi = process.env.BROKER_003_ADMIN_LINE_IDS;
  const prevTrinity = process.env.BROKER_022_ADMIN_LINE_IDS;
  process.env.ADMIN_LINE_IDS = 'U_OWNER_ROUTE_TEST';
  process.env.BROKER_003_ADMIN_LINE_IDS = 'U_PI_OFFICER_ROUTE_TEST';
  process.env.BROKER_022_ADMIN_LINE_IDS = 'U_TRINITY_OFFICER_ROUTE_TEST';

  try {
    const owner = await upsertLineMember({
      lineId: 'U_OWNER_ROUTE_TEST',
      displayName: 'Super Admin Owner',
    });
    const customer = await upsertLineMember({
      lineId: 'U_PI_CUSTOMER_ROUTE_TEST',
      displayName: 'ลูกค้าพอร์ต Pi',
    });
    const piStaff = await upsertLineMember({
      lineId: 'U_PI_OFFICER_ROUTE_TEST',
      displayName: 'เจ้าหน้าที่ บล.พาย',
    });
    const trinityStaff = await upsertLineMember({
      lineId: 'U_TRINITY_OFFICER_ROUTE_TEST',
      displayName: 'เจ้าหน้าที่ บล.ทรีนีตี้',
    });

    const now = new Date().toISOString();
    const leadId = 'lead_pi_comm_001';
    await storage.run(
      `INSERT INTO partner_account_leads
        (id, member_id, broker_id, broker_name, full_name, phone, line_id, email, interests, status, notes, lead_type, account_no, created_at, updated_at)
       VALUES (?, ?, '003', 'Pi Securities (บล.พาย)', 'สมชาย ทดสอบพาย', '0812345678', 'somchai_pi', 'somchai@example.com', '["หุ้นไทย Stage 2"]', 'contacted', 'เปิดพอร์ตแล้ว', 'new_account', 'PI-778899', ?, ?)`,
      leadId, customer.id, now, now
    );

    const ownerSession = await createSession(owner.id);
    const piSession = await createSession(piStaff.id);
    const trinitySession = await createSession(trinityStaff.id);

    // 1. Trinity staff cannot record commission on Pi's customer lead -> 403 FORBIDDEN_BROKER_MISMATCH
    const crossReq = new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(trinitySession.value)}`,
      },
      body: JSON.stringify({
        id: leadId,
        action: 'record-commission',
        commissionThb: 1200,
        extendVip: true,
      }),
    });
    const crossRes = await POST(crossReq);
    assert.equal(crossRes.status, 403);
    const crossData = await crossRes.json();
    assert.equal(crossData.error, 'FORBIDDEN_BROKER_MISMATCH');

    // 2. Pi staff records 4,200 THB commission -> saved & queued for Super Admin approval (does NOT unlock free VIP directly!)
    const okReq = new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(piSession.value)}`,
      },
      body: JSON.stringify({
        id: leadId,
        action: 'record-commission',
        commissionThb: 4200,
        extendVip: true,
      }),
    });
    const okRes = await POST(okReq);
    const okData = await okRes.json();
    assert.equal(okRes.status, 200, JSON.stringify(okData));
    assert.equal(okData.success, true);
    assert.equal(okData.commissionThb, 4200);
    assert.equal(okData.vipExtended, false);
    assert.equal(okData.pendingOwnerApproval, true);
    assert.equal(okData.memberOutcome?.qualified, true);
    assert.equal(okData.memberOutcome?.vipExtended, false);

    const pendingMember = await storage.first('SELECT * FROM members WHERE id = ?', customer.id);
    assert.equal(pendingMember.broker_monthly_volume_thb, 4200);
    assert.equal(pendingMember.broker_volume_target_thb, 4000);
    assert.equal(pendingMember.broker, 'PI SECURITIES (003)');
    assert.equal(membershipFor(pendingMember).tier, 'onboarding', 'Broker staff cannot grant free VIP directly without Super Admin');

    // 2b. Pi staff trying approve-free-vip directly -> 403 SUPER_ADMIN_APPROVAL_REQUIRED
    const staffApproveRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(piSession.value)}`,
      },
      body: JSON.stringify({ id: leadId, action: 'approve-free-vip', days: 30 }),
    }));
    assert.equal(staffApproveRes.status, 403);
    assert.equal((await staffApproveRes.json()).error, 'SUPER_ADMIN_APPROVAL_REQUIRED');

    // 3. GET shows pendingOwnerApproval before Owner approves
    const getPendingRes = await GET(new Request('http://localhost:3000/api/admin/partner-leads?status=pending_owner_approval', {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}` },
    }));
    assert.equal(getPendingRes.status, 200);
    const getPendingData = await getPendingRes.json();
    assert.equal(getPendingData.leads.length, 1);
    assert.equal(getPendingData.leads[0].currentCommissionThb, 4200);
    assert.equal(getPendingData.leads[0].targetCommissionThb, 4000);
    assert.equal(getPendingData.leads[0].vipPendingOwnerApproval, true);
    assert.equal(getPendingData.summary.pendingOwnerApprovalLeads, 1);

    // 4. Super Admin approves free 30d VIP -> unlocks PRO VIP!
    const approveRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}`,
      },
      body: JSON.stringify({ id: leadId, action: 'approve-free-vip', days: 30 }),
    }));
    const approveData = await approveRes.json();
    assert.equal(approveRes.status, 200, JSON.stringify(approveData));
    assert.equal(approveData.vipExtended, true);

    const approvedMember = await storage.first('SELECT * FROM members WHERE id = ?', customer.id);
    assert.equal(approvedMember.portfolio_status, 'verified');
    assert.equal(membershipFor(approvedMember).tier, 'subscriber');
    assert.equal(membershipFor(approvedMember).capabilities.telegramVip, true);
    assert.equal(membershipFor(approvedMember).planName, 'PRO VIP (พาร์ทเนอร์)');
    assert.equal(membershipFor(approvedMember).limits.dailyScanSymbols, 8);

    // 5. After Owner approval, GET shows vipApprovedThisMonth=true & vipPendingOwnerApproval=false
    const getAfterRes = await GET(new Request('http://localhost:3000/api/admin/partner-leads', {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(piSession.value)}` },
    }));
    const getAfterData = await getAfterRes.json();
    assert.equal(getAfterData.leads[0].vipApprovedThisMonth, true);
    assert.equal(getAfterData.leads[0].vipPendingOwnerApproval, false);
  } finally {
    if (prevAdmins === undefined) delete process.env.ADMIN_LINE_IDS;
    else process.env.ADMIN_LINE_IDS = prevAdmins;
    if (prevPi === undefined) delete process.env.BROKER_003_ADMIN_LINE_IDS;
    else process.env.BROKER_003_ADMIN_LINE_IDS = prevPi;
    if (prevTrinity === undefined) delete process.env.BROKER_022_ADMIN_LINE_IDS;
    else process.env.BROKER_022_ADMIN_LINE_IDS = prevTrinity;
  }
});

test('ASL sub-teams (kaija vs mira vs toke) support 1-click assign-team and strict sub-team isolation', async () => {
  const prevAdmins = process.env.ADMIN_LINE_IDS;
  const prevKaija = process.env.BROKER_050_KAIJA_ADMIN_LINE_IDS;
  const prevMira = process.env.BROKER_050_MIRA_ADMIN_LINE_IDS;
  const prevToke = process.env.BROKER_050_TOKE_ADMIN_LINE_IDS;
  process.env.ADMIN_LINE_IDS = 'U_ASL_TEST_OWNER';
  process.env.BROKER_050_KAIJA_ADMIN_LINE_IDS = 'U_ASL_KAIJA_OFFICER';
  process.env.BROKER_050_MIRA_ADMIN_LINE_IDS = 'U_ASL_MIRA_OFFICER';
  process.env.BROKER_050_TOKE_ADMIN_LINE_IDS = 'U_ASL_TOKE_OFFICER';

  try {
    const owner = await upsertLineMember({ lineId: 'U_ASL_TEST_OWNER', displayName: 'Owner' });
    const kaijaStaff = await upsertLineMember({ lineId: 'U_ASL_KAIJA_OFFICER', displayName: 'ASL ไก่จ๋า' });
    const miraStaff = await upsertLineMember({ lineId: 'U_ASL_MIRA_OFFICER', displayName: 'ASL Mira' });
    const tokeStaff = await upsertLineMember({ lineId: 'U_ASL_TOKE_OFFICER', displayName: 'ASL Toke' });
    const customer = await upsertLineMember({ lineId: 'U_ASL_SUBTEAM_CUST', displayName: 'ลูกค้า ASL' });
    const tokeCustomer = await upsertLineMember({ lineId: 'U_ASL_TOKE_CUST', displayName: 'ลูกค้า ASL Toke' });

    const now = new Date().toISOString();
    const leadId = 'lead_asl_subteam_01';
    const tokeLeadId = 'lead_asl_toke_01';
    await storage.run(
      `INSERT INTO partner_account_leads
        (id, member_id, broker_id, broker_name, full_name, phone, interests, status, lead_type, account_no, created_at, updated_at)
       VALUES (?, ?, '050', 'ASL Securities (บล.เอเอสแอล)', 'คุณสมหญิง เอเอสแอล', '0811112222', '[]', 'new', 'existing_port', 'ASL-112233', ?, ?)`,
      leadId, customer.id, now, now
    );
    await storage.run(
      `INSERT INTO partner_account_leads
        (id, member_id, broker_id, broker_name, full_name, phone, interests, status, lead_type, account_no, created_at, updated_at)
       VALUES (?, ?, '050', 'ASL Securities (บล.เอเอสแอล)', 'คุณโต๊ค พอร์ตใหม่', '0899998888', '[]', 'new', 'new_account', 'ASL-998877', ?, ?)`,
      tokeLeadId, tokeCustomer.id, now, now
    );

    const ownerSession = await createSession(owner.id);
    const kaijaSession = await createSession(kaijaStaff.id);
    const miraSession = await createSession(miraStaff.id);
    const tokeSession = await createSession(tokeStaff.id);

    // Super Admin assigns lead to ASL ไก่จ๋า and second lead to ASL Toke
    const assignRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}`,
      },
      body: JSON.stringify({ id: leadId, action: 'assign-team', brokerTeam: 'kaija' }),
    }));
    assert.equal(assignRes.status, 200);
    assert.equal((await assignRes.json()).brokerTeam, 'kaija');

    const assignTokeRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}`,
      },
      body: JSON.stringify({ id: tokeLeadId, action: 'assign-team', brokerTeam: 'toke' }),
    }));
    assert.equal(assignTokeRes.status, 200);
    assert.equal((await assignTokeRes.json()).brokerTeam, 'toke');

    // Mira staff cannot see or record commission on Kaija's or Toke's lead
    const miraGet = await GET(new Request('http://localhost:3000/api/admin/partner-leads', {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(miraSession.value)}` },
    }));
    assert.equal((await miraGet.json()).leads.length, 0);

    const miraPost = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(miraSession.value)}`,
      },
      body: JSON.stringify({ id: leadId, action: 'record-commission', commissionThb: 1200 }),
    }));
    assert.equal(miraPost.status, 403);

    // Kaija staff sees only Kaija lead and records commission (pending Owner approval)
    const kaijaGet = await GET(new Request('http://localhost:3000/api/admin/partner-leads', {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(kaijaSession.value)}` },
    }));
    assert.equal((await kaijaGet.json()).leads.length, 1);

    const kaijaPost = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(kaijaSession.value)}`,
      },
      body: JSON.stringify({ id: leadId, action: 'record-commission', commissionThb: 4200, extendVip: true }),
    }));
    assert.equal(kaijaPost.status, 200);
    const kaijaBody = await kaijaPost.json();
    assert.equal(kaijaBody.vipExtended, false);
    assert.equal(kaijaBody.pendingOwnerApproval, true);
    const mRow = await storage.first('SELECT broker_team, broker_monthly_volume_thb, subscription_ends_at FROM members WHERE id = ?', customer.id);
    assert.equal(mRow.broker_team, 'kaija');
    assert.equal(mRow.broker_monthly_volume_thb, 4200);
    assert.equal(mRow.subscription_ends_at, null);

    // Toke staff sees only Toke's lead and cannot touch Kaija's lead
    const tokeGet = await GET(new Request('http://localhost:3000/api/admin/partner-leads', {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(tokeSession.value)}` },
    }));
    const tokeData = await tokeGet.json();
    assert.equal(tokeData.leads.length, 1);
    assert.equal(tokeData.leads[0].id, tokeLeadId);
    assert.equal(tokeData.leads[0].brokerTeamLabel, 'ASL Toke');

    const tokeCross = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(tokeSession.value)}`,
      },
      body: JSON.stringify({ id: leadId, action: 'record-commission', commissionThb: 4500 }),
    }));
    assert.equal(tokeCross.status, 403);

    const tokeOwn = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
        Cookie: `${SESSION_COOKIE}=${encodeURIComponent(tokeSession.value)}`,
      },
      body: JSON.stringify({ id: tokeLeadId, action: 'record-commission', commissionThb: 4500, extendVip: true }),
    }));
    assert.equal(tokeOwn.status, 200);
    assert.equal((await tokeOwn.json()).pendingOwnerApproval, true);
  } finally {
    if (prevAdmins === undefined) delete process.env.ADMIN_LINE_IDS; else process.env.ADMIN_LINE_IDS = prevAdmins;
    if (prevKaija === undefined) delete process.env.BROKER_050_KAIJA_ADMIN_LINE_IDS; else process.env.BROKER_050_KAIJA_ADMIN_LINE_IDS = prevKaija;
    if (prevMira === undefined) delete process.env.BROKER_050_MIRA_ADMIN_LINE_IDS; else process.env.BROKER_050_MIRA_ADMIN_LINE_IDS = prevMira;
    if (prevToke === undefined) delete process.env.BROKER_050_TOKE_ADMIN_LINE_IDS; else process.env.BROKER_050_TOKE_ADMIN_LINE_IDS = prevToke;
  }
});

test('Pass/Fail ฿4,000 checkmark workflow -> Owner approve-issue-code issues member-bound NUG code preventing impersonation', async () => {
  const prevAdmins = process.env.ADMIN_LINE_IDS;
  const prevTrinity = process.env.BROKER_022_ADMIN_LINE_IDS;
  process.env.ADMIN_LINE_IDS = 'U_CODE_APPROVAL_OWNER';
  process.env.BROKER_022_ADMIN_LINE_IDS = 'U_CODE_APPROVAL_TRINITY';

  try {
    const owner = await upsertLineMember({ lineId: 'U_CODE_APPROVAL_OWNER', displayName: 'Owner Boss' });
    const trinityStaff = await upsertLineMember({ lineId: 'U_CODE_APPROVAL_TRINITY', displayName: 'Trinity Officer' });
    const realCustomer = await upsertLineMember({ lineId: 'U_REAL_TRINITY_CUSTOMER', displayName: 'คุณวิชัย (LINE จริง)' });
    const impostor = await upsertLineMember({ lineId: 'U_IMPOSTOR_CUSTOMER', displayName: 'คนแอบอ้างสวมสิทธิ์' });

    const now = new Date().toISOString();
    const leadId = 'lead_trinity_passfail_01';
    await storage.run(
      `INSERT INTO partner_account_leads
        (id, member_id, broker_id, broker_name, full_name, phone, line_id, interests, status, lead_type, account_no, created_at, updated_at)
       VALUES (?, ?, '022', 'Trinity Securities (บล.ทรีนีตี้)', 'วิชัย ใจดี', '0891112233', 'wichai_line', '[]', 'contacted', 'existing_port', 'TR-400099', ?, ?)`,
      leadId, realCustomer.id, now, now
    );

    const ownerSession = await createSession(owner.id);
    const trinitySession = await createSession(trinityStaff.id);

    // 1. Broker staff ticks ❌ ไม่ผ่านเกณฑ์ (passed: false)
    const failRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', Cookie: `${SESSION_COOKIE}=${encodeURIComponent(trinitySession.value)}` },
      body: JSON.stringify({ id: leadId, action: 'record-commission', passed: false }),
    }));
    assert.equal(failRes.status, 200);
    const failData = await failRes.json();
    assert.equal(failData.passed, false);
    assert.equal(failData.commissionStatus, 'failed');
    assert.equal(failData.commissionThb, 0);
    assert.equal(failData.targetCommissionThb, 4000);
    assert.equal(failData.pendingOwnerApproval, false);

    // GET failed_commission filter returns this lead
    const getFailedRes = await GET(new Request('http://localhost:3000/api/admin/partner-leads?status=failed_commission', {
      headers: { Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}` },
    }));
    const getFailedData = await getFailedRes.json();
    assert.equal(getFailedData.leads.length, 1);
    assert.equal(getFailedData.leads[0].commissionStatus, 'failed');
    assert.equal(getFailedData.leads[0].member_display_name, 'คุณวิชัย (LINE จริง)');

    // 2. Broker staff ticks ✅ ผ่านเกณฑ์ ≥ ฿4,000 (passed: true) -> queues for Owner code approval
    const passRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', Cookie: `${SESSION_COOKIE}=${encodeURIComponent(trinitySession.value)}` },
      body: JSON.stringify({ id: leadId, action: 'record-commission', passed: true }),
    }));
    assert.equal(passRes.status, 200);
    const passData = await passRes.json();
    assert.equal(passData.passed, true);
    assert.equal(passData.commissionStatus, 'passed');
    assert.equal(passData.commissionThb, 4000);
    assert.equal(passData.pendingOwnerApproval, true);
    assert.equal(passData.vipExtended, false);

    // 3. Broker staff cannot issue code directly -> 403 SUPER_ADMIN_APPROVAL_REQUIRED
    const staffIssueRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', Cookie: `${SESSION_COOKIE}=${encodeURIComponent(trinitySession.value)}` },
      body: JSON.stringify({ id: leadId, action: 'approve-issue-code', days: 30, operationId: 'op-staff-blocked-0001' }),
    }));
    assert.equal(staffIssueRes.status, 403);
    assert.equal((await staffIssueRes.json()).error, 'SUPER_ADMIN_APPROVAL_REQUIRED');

    // 4. Owner rejects first -> clears pendingOwnerApproval
    const rejectRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}` },
      body: JSON.stringify({ id: leadId, action: 'reject-owner-approval', notes: 'ขอตรวจชื่อซ้ำ' }),
    }));
    assert.equal(rejectRes.status, 200);
    assert.equal((await rejectRes.json()).rejected, true);

    // Re-tick pass, then Owner approves & issues 1-time member-bound NUG-... code
    await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', Cookie: `${SESSION_COOKIE}=${encodeURIComponent(trinitySession.value)}` },
      body: JSON.stringify({ id: leadId, action: 'record-commission', passed: true }),
    }));

    const issueRes = await POST(new Request('http://localhost:3000/api/admin/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', Cookie: `${SESSION_COOKIE}=${encodeURIComponent(ownerSession.value)}` },
      body: JSON.stringify({ id: leadId, action: 'approve-issue-code', days: 30, operationId: 'op-owner-approve-code-01' }),
    }));
    const issueData = await issueRes.json();
    assert.equal(issueRes.status, 200, JSON.stringify(issueData));
    assert.equal(issueData.codeIssued, true);
    assert.equal(issueData.vipExtended, false, 'VIP should activate only when the verified LINE owner redeems the code');
    assert.equal(issueData.minVolumeThb, 4000);
    assert.ok(issueData.code.startsWith('NUG-'));

    // Before code redemption, realCustomer is verified but not yet subscriber
    const preRedeem = await storage.first('SELECT * FROM members WHERE id = ?', realCustomer.id);
    assert.equal(preRedeem.portfolio_status, 'verified');
    assert.notEqual(membershipFor(preRedeem).tier, 'subscriber');

    // 5. ANTI-IMPERSONATION: Impostor trying to redeem realCustomer's code MUST fail!
    await assert.rejects(
      redeemCode(impostor, issueData.code),
      { message: 'CODE_UNAVAILABLE' }
    );

    // 6. Real customer redeems their own bound code -> unlocks PRO VIP 30 days!
    const endsAt = await redeemCode(preRedeem, issueData.code);
    assert.ok(Date.parse(endsAt) > Date.now() + 28 * 86400000);
    const postRedeem = await storage.first('SELECT * FROM members WHERE id = ?', realCustomer.id);
    assert.equal(membershipFor(postRedeem).tier, 'subscriber');
    assert.equal(membershipFor(postRedeem).capabilities.telegramVip, true);
  } finally {
    if (prevAdmins === undefined) delete process.env.ADMIN_LINE_IDS; else process.env.ADMIN_LINE_IDS = prevAdmins;
    if (prevTrinity === undefined) delete process.env.BROKER_022_ADMIN_LINE_IDS; else process.env.BROKER_022_ADMIN_LINE_IDS = prevTrinity;
  }
});

