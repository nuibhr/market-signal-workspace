import test from 'node:test';
import assert from 'node:assert/strict';
import { membershipFor } from './rights.mjs';
import { isAdmin, getBrokerStaffRole } from './roles.mjs';
import { ALL_MARKETS } from '../billing/plans.mjs';

test('LINE login for configured admin and broker staff auto-grants PRO VIP customer rights', () => {
  const prevAdmin = process.env.ADMIN_LINE_IDS;
  const prevAslToke = process.env.BROKER_050_TOKE_ADMIN_LINE_IDS;
  try {
    process.env.ADMIN_LINE_IDS = 'U11111111111111111111111111111111';
    process.env.BROKER_050_TOKE_ADMIN_LINE_IDS = 'U22222222222222222222222222222222';

    const adminMember = { id: 'adm-1', line_id: 'U11111111111111111111111111111111', subscription_ends_at: null, trial_ends_at: null };
    assert.equal(isAdmin(adminMember), true);
    const adminRights = membershipFor(adminMember);
    assert.equal(adminRights.tier, 'subscriber');
    assert.equal(adminRights.planName, 'PRO VIP (ผู้ดูแล/ทีมงาน)');
    assert.deepEqual(adminRights.markets, ALL_MARKETS);
    assert.equal(adminRights.limits.dailyScanSymbols, 8);
    assert.equal(adminRights.capabilities.manualDailyScan, true);
    assert.equal(adminRights.capabilities.telegramVip, true);

    const staffMember = { id: 'stf-1', line_id: 'U22222222222222222222222222222222', subscription_ends_at: null, trial_ends_at: null };
    assert.equal(getBrokerStaffRole(staffMember)?.brokerTeam, 'toke');
    const staffRights = membershipFor(staffMember);
    assert.equal(staffRights.tier, 'subscriber');
    assert.deepEqual(staffRights.markets, ALL_MARKETS);
    assert.equal(staffRights.limits.dailyScanSymbols, 8);

    const regularMember = { id: 'cust-1', line_id: 'U33333333333333333333333333333333', subscription_ends_at: null, trial_ends_at: null };
    assert.equal(isAdmin(regularMember), false);
    assert.equal(getBrokerStaffRole(regularMember), null);
    assert.equal(membershipFor(regularMember).tier, 'onboarding');
  } finally {
    if (prevAdmin === undefined) delete process.env.ADMIN_LINE_IDS;
    else process.env.ADMIN_LINE_IDS = prevAdmin;
    if (prevAslToke === undefined) delete process.env.BROKER_050_TOKE_ADMIN_LINE_IDS;
    else process.env.BROKER_050_TOKE_ADMIN_LINE_IDS = prevAslToke;
  }
});
