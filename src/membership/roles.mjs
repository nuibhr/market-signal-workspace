import { isDemoIdentity } from './demo-policy.mjs';

export const ASL_TEAMS = Object.freeze({
  kaija: 'ASL ไก่จ๋า',
  mira: 'ASL Mira',
  toke: 'ASL Toke',
});

export const BUILTIN_ASL_STAFF_LINE_IDS = Object.freeze({
  kaija: 'U050KAIJA050050050050050050050050',
  mira: 'U050MIRA0500500500500500500500500',
  toke: 'U050TOKE0500500500500500500500500',
});

export function normalizeBrokerTeam(brokerId, rawTeam) {
  if (brokerId !== '050') return null;
  const clean = String(rawTeam ?? '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(ASL_TEAMS, clean) ? clean : null;
}

export function isAdmin(member, env = process.env) {
  return Boolean(
    member &&
    !isDemoIdentity(member) &&
    env.ADMIN_LINE_IDS?.split(',').map((id) => id.trim()).filter(Boolean).includes(member.line_id)
  );
}

export function getBrokerStaffRole(member, env = process.env) {
  if (!member || isDemoIdentity(member) || !member.line_id) return null;
  const superIds = (env.ADMIN_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (superIds.includes(member.line_id)) {
    return { isSuper: true, brokerId: null, brokerTeam: null, brokerName: 'All Brokers', role: 'super_admin' };
  }
  const piIds = (env.BROKER_003_ADMIN_LINE_IDS || env.BROKER_PI_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (piIds.includes(member.line_id)) {
    return { isSuper: false, brokerId: '003', brokerTeam: null, brokerName: 'Pi Securities (บล.พาย)', role: 'broker_admin' };
  }
  const trinityIds = (env.BROKER_022_ADMIN_LINE_IDS || env.BROKER_TRINITY_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (trinityIds.includes(member.line_id)) {
    return { isSuper: false, brokerId: '022', brokerTeam: null, brokerName: 'Trinity Securities (บล.ทรีนีตี้)', role: 'broker_admin' };
  }
  const aslKaijaIds = (env.BROKER_050_KAIJA_ADMIN_LINE_IDS || env.BROKER_ASL_KAIJA_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (aslKaijaIds.includes(member.line_id) || member.line_id === BUILTIN_ASL_STAFF_LINE_IDS.kaija) {
    return { isSuper: false, brokerId: '050', brokerTeam: 'kaija', brokerName: 'ASL ไก่จ๋า (050)', role: 'broker_admin' };
  }
  const aslMiraIds = (env.BROKER_050_MIRA_ADMIN_LINE_IDS || env.BROKER_ASL_MIRA_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (aslMiraIds.includes(member.line_id) || member.line_id === BUILTIN_ASL_STAFF_LINE_IDS.mira) {
    return { isSuper: false, brokerId: '050', brokerTeam: 'mira', brokerName: 'ASL Mira (050)', role: 'broker_admin' };
  }
  const aslTokeIds = (env.BROKER_050_TOKE_ADMIN_LINE_IDS || env.BROKER_ASL_TOKE_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (aslTokeIds.includes(member.line_id) || member.line_id === BUILTIN_ASL_STAFF_LINE_IDS.toke) {
    return { isSuper: false, brokerId: '050', brokerTeam: 'toke', brokerName: 'ASL Toke (050)', role: 'broker_admin' };
  }
  const aslIds = (env.BROKER_050_ADMIN_LINE_IDS || env.BROKER_ASL_LINE_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (aslIds.includes(member.line_id)) {
    return { isSuper: false, brokerId: '050', brokerTeam: null, brokerName: 'ASL Securities (บล.เอเอสแอล)', role: 'broker_admin' };
  }
  return null;
}
