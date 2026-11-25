import { extendThirtyDays } from './expiry.mjs';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { storage, operation as op } from '../storage/database.mjs';
import {withBilling} from '../billing/store.mjs';
import {membershipFor} from './rights.mjs';
import {isDemoIdentity} from './demo-policy.mjs';
const DAY = 86_400_000;
export const DEFAULT_BROKER_MONTHLY_TARGET_THB = 1_000;

export function bangkokMonth(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit' }).formatToParts(new Date(now));
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}`;
}
function extendDays(currentIso, days) {
  const safeDays = Math.max(1, Math.min(365, Math.floor(Number(days) || 30)));
  if (safeDays === 30) return extendThirtyDays(currentIso);
  const base = Math.max(Date.now(), currentIso ? Date.parse(currentIso) || 0 : 0);
  return new Date(base + safeDays * DAY).toISOString();
}

export function digest(value) { return createHash('sha256').update(value).digest('hex'); }
function sessionDigest(value) {
  const secret = process.env.SESSION_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SESSION_SECRET_REQUIRED');
  return createHmac('sha256', secret).update(value).digest('hex');
}
export function token() { return randomBytes(32).toString('base64url'); }
export function isConfigured() {
  try {
    const redirect = new URL(process.env.LINE_REDIRECT_URI);
    if (redirect.pathname !== '/api/auth/line/callback' || redirect.search || redirect.hash) return false;
    if (process.env.NODE_ENV === 'production' && (redirect.protocol !== 'https:' || !process.env.APP_ORIGIN || new URL(process.env.APP_ORIGIN).origin !== redirect.origin)) return false;
    return Boolean(process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET && process.env.SESSION_SECRET?.length >= 32 && process.env.PORTFOLIO_HASH_SECRET?.length >= 32);
  } catch { return false; }
}
export function portfolioDigest(broker, number) {
  if (!process.env.PORTFOLIO_HASH_SECRET || process.env.PORTFOLIO_HASH_SECRET.length < 32) throw new Error('PORTFOLIO_HASH_SECRET missing');
  return createHmac('sha256', process.env.PORTFOLIO_HASH_SECRET).update(`${broker.toUpperCase()}:${number.replace(/\s|-/g, '').toUpperCase()}`).digest('hex');
}
export function normalizePortfolio(value) {
  const number = String(value ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-Z0-9]{5,24}$/.test(number)) throw new Error('INVALID_PORTFOLIO');
  return number;
}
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
export function isAdmin(member) { return Boolean(member && !isDemoIdentity(member) && process.env.ADMIN_LINE_IDS?.split(',').map(id => id.trim()).includes(member.line_id)); }
export function getBrokerStaffRole(member, env = process.env) {
  if (!member || isDemoIdentity(member) || !member.line_id) return null;
  const superIds = (env.ADMIN_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (superIds.includes(member.line_id)) {
    return { isSuper: true, brokerId: null, brokerTeam: null, brokerName: 'All Brokers', role: 'super_admin' };
  }
  const piIds = (env.BROKER_003_ADMIN_LINE_IDS || env.BROKER_PI_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (piIds.includes(member.line_id)) {
    return { isSuper: false, brokerId: '003', brokerTeam: null, brokerName: 'Pi Securities (บล.พาย)', role: 'broker_admin' };
  }
  const trinityIds = (env.BROKER_022_ADMIN_LINE_IDS || env.BROKER_TRINITY_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (trinityIds.includes(member.line_id)) {
    return { isSuper: false, brokerId: '022', brokerTeam: null, brokerName: 'Trinity Securities (บล.ทรีนีตี้)', role: 'broker_admin' };
  }
  const aslKaijaIds = (env.BROKER_050_KAIJA_ADMIN_LINE_IDS || env.BROKER_ASL_KAIJA_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (aslKaijaIds.includes(member.line_id) || member.line_id === BUILTIN_ASL_STAFF_LINE_IDS.kaija) {
    return { isSuper: false, brokerId: '050', brokerTeam: 'kaija', brokerName: 'ASL ไก่จ๋า (050)', role: 'broker_admin' };
  }
  const aslMiraIds = (env.BROKER_050_MIRA_ADMIN_LINE_IDS || env.BROKER_ASL_MIRA_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (aslMiraIds.includes(member.line_id) || member.line_id === BUILTIN_ASL_STAFF_LINE_IDS.mira) {
    return { isSuper: false, brokerId: '050', brokerTeam: 'mira', brokerName: 'ASL Mira (050)', role: 'broker_admin' };
  }
  const aslTokeIds = (env.BROKER_050_TOKE_ADMIN_LINE_IDS || env.BROKER_ASL_TOKE_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (aslTokeIds.includes(member.line_id) || member.line_id === BUILTIN_ASL_STAFF_LINE_IDS.toke) {
    return { isSuper: false, brokerId: '050', brokerTeam: 'toke', brokerName: 'ASL Toke (050)', role: 'broker_admin' };
  }
  const aslIds = (env.BROKER_050_ADMIN_LINE_IDS || env.BROKER_ASL_LINE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (aslIds.includes(member.line_id)) {
    return { isSuper: false, brokerId: '050', brokerTeam: null, brokerName: 'ASL Securities (บล.เอเอสแอล)', role: 'broker_admin' };
  }
  return null;
}

const AI_FREE_DAILY = 5;
function bangkokDay() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
async function memberById(id) { return storage.first('SELECT * FROM members WHERE id=?', id); }
function audit(memberId, actorId, type, details, mutation) {
  return op(`INSERT INTO membership_events (id,member_id,actor_id,event_type,created_at,details)
    SELECT ?,id,?,?,?,? FROM members WHERE id=? AND mutation_key=?`,
    token(), actorId, type, new Date().toISOString(), details ?? null, memberId, mutation);
}
// Read outside the transaction, then compare the version inside an atomic SQL batch.
async function mutateMember(memberId, actorId, type, prepare) {
  for (let attempt=0; attempt<4; attempt++) {
    const member = await memberById(memberId);
    if (!member) throw new Error('REQUEST_UNAVAILABLE');
    const { set, params, details } = prepare(member);
    const mutation=token();
    const result=await storage.batch([
      op(`UPDATE members SET ${set},updated_at=?,version=version+1,mutation_key=? WHERE id=? AND version=?`,
        ...params,new Date().toISOString(),mutation,memberId,member.version),
      audit(memberId,actorId,type,details,mutation),
      op('SELECT * FROM members WHERE id=?',memberId),
    ]);
    if (result[0].changes) return result[2].results[0];
  }
  throw new Error('REQUEST_UNAVAILABLE');
}
export async function upsertLineMember({ lineId, displayName, pictureUrl }) {
  const now=new Date().toISOString();
  const result=await storage.batch([
    op(`INSERT INTO members (id,line_id,display_name,picture_url,broker_volume_target_thb,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(line_id) DO UPDATE SET display_name=excluded.display_name,
      picture_url=excluded.picture_url,updated_at=excluded.updated_at,version=members.version+1`,
      token(),lineId,displayName.slice(0,80),pictureUrl||null,DEFAULT_BROKER_MONTHLY_TARGET_THB,now,now),
    op('SELECT * FROM members WHERE line_id=?',lineId),
  ]);
  return result[1].results[0];
}
export async function createLineFlow() {
  const value=token(),state=token(),nonce=token(),verifier=token();
  await storage.batch([op('DELETE FROM line_oauth_flows WHERE expires_at<?',Date.now()),
    op('INSERT INTO line_oauth_flows VALUES(?,?,?,?,?)',sessionDigest(value),state,nonce,verifier,Date.now()+600000)]);
  return {value,state,nonce,verifier};
}
export async function consumeLineFlow(value) {
  if(typeof value!=='string'||value.length>100)return null;
  return storage.first('DELETE FROM line_oauth_flows WHERE token_hash=? RETURNING state,nonce,verifier,expires_at',sessionDigest(value));
}
export async function createSession(memberId,expiresAt=new Date(Date.now()+30*DAY).toISOString()) {
  const value=token();
  await storage.batch([op('DELETE FROM sessions WHERE expires_at<=?',new Date().toISOString()),
    op('INSERT INTO sessions (token_hash,member_id,expires_at) VALUES (?,?,?)',sessionDigest(value),memberId,expiresAt)]);
  return {value,expiresAt};
}
export async function sessionMember(value) {
  if(typeof value!=='string'||value.length>100||!process.env.SESSION_SECRET||process.env.SESSION_SECRET.length<32)return null;
  const member=await storage.first(`SELECT m.* FROM sessions s JOIN members m ON m.id=s.member_id
    WHERE s.token_hash=? AND s.expires_at>?`,sessionDigest(value),new Date().toISOString());
  const resolved=await withBilling(member);
  return isDemoIdentity(resolved)&&!resolved.demo?null:resolved;
}
export async function deleteSession(value) { if(value)await storage.run('DELETE FROM sessions WHERE token_hash=?',sessionDigest(value)); }
// Enrollment is explicit, disabled until launch, and one-time per persisted LINE identity.
export function trialEnrollment(member, env=process.env) {
  const enabled=env.TRIAL_ENROLLMENT_ENABLED==='true';
  return {enabled,days:14,canStart:Boolean(enabled && member && !member.demo && !isDemoIdentity(member)
    && !member.trial_started_at && !member.trial_ends_at && membershipFor(member).tier!=='subscriber')};
}
export async function startTrial(member) {
  if(process.env.TRIAL_ENROLLMENT_ENABLED!=='true')throw Error('TRIAL_ENROLLMENT_CLOSED');
  if(!member?.id || member.demo || isDemoIdentity(member))throw Error('TRIAL_NOT_AVAILABLE');
  const current=await withBilling(await memberById(member.id));
  if(!current || membershipFor(current).tier==='subscriber')throw Error('TRIAL_NOT_AVAILABLE');
  return mutateMember(member.id,member.id,'trial_started',row=>{
    if(row.trial_started_at || row.trial_ends_at)throw Error('TRIAL_ALREADY_USED');
    if(row.subscription_ends_at && Date.parse(row.subscription_ends_at)>Date.now())throw Error('TRIAL_NOT_AVAILABLE');
    const now=Date.now();
    return {set:'trial_started_at=?,trial_ends_at=?',params:[new Date(now).toISOString(),new Date(now+14*DAY).toISOString()],details:'line-self-service-v1'};
  });
}
export async function submitPortfolio(member,brokerInput,numberInput) {
  const broker=String(brokerInput??'').trim().replace(/\s+/g,' ').toUpperCase();
  if(!/^[\p{L}\p{M}\p{N} .&-]{2,40}$/u.test(broker))throw new Error('INVALID_BROKER');
  const number=normalizePortfolio(numberInput),hash=portfolioDigest(broker,number);
  try { return await mutateMember(member.id,member.id,'portfolio_submitted',current=>{
    if(current.portfolio_hash&&current.portfolio_hash!==hash)throw new Error('PORTFOLIO_CHANGE_REQUIRES_ADMIN');
    const started=Date.now(),now=new Date(started).toISOString();
    return {set:`broker=?,portfolio_hash=?,portfolio_last4=?,portfolio_status=CASE WHEN portfolio_status='verified' THEN 'verified' ELSE 'pending' END,
      portfolio_submitted_at=COALESCE(portfolio_submitted_at,?),trial_started_at=COALESCE(trial_started_at,?),trial_ends_at=COALESCE(trial_ends_at,?)`,
      params:[broker,hash,number.slice(-4),now,now,new Date(started+14*DAY).toISOString()],details:broker};
  }); } catch(error) {
    if(String(error.message).includes('members.portfolio_hash'))throw new Error('PORTFOLIO_ALREADY_USED');
    throw error;
  }
}
export async function listAdminMembers() {
  return storage.all(`SELECT m.id,m.display_name,m.broker,m.portfolio_last4,m.portfolio_status,m.trial_ends_at,m.subscription_ends_at,m.created_at,COALESCE(c.balance,0) AS ai_credits
    FROM members m LEFT JOIN ai_credit_accounts c ON c.member_id=m.id WHERE m.portfolio_hash IS NOT NULL ORDER BY CASE m.portfolio_status WHEN 'pending' THEN 0 ELSE 1 END,m.updated_at DESC LIMIT 100`);
}
export async function verifyPortfolio(admin,memberId,numberInput) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  const number=normalizePortfolio(numberInput);
  const now=new Date().toISOString();
  await mutateMember(memberId,admin.id,'portfolio_verified',member=>{
    if(!member.portfolio_hash||member.portfolio_hash!==portfolioDigest(member.broker,number))throw new Error('PORTFOLIO_MISMATCH');
    return {set:"portfolio_status='verified',portfolio_verified_at=?,broker_trade_checked_at=?,vip_revoked_reason=NULL,vip_revoked_at=NULL",params:[now,now]};
  });
}
export async function verifyPartnerBrokerByAdmin(admin,memberId,{broker='PI',accountNo,targetThb=DEFAULT_BROKER_MONTHLY_TARGET_THB,monthlyVolumeThb=null,volumeMonth=null,note=''}={}) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  if(typeof note!=='string'||note.length>200)throw new Error('INVALID_NOTE');
  const brokerAliases={'003':'PI SECURITIES (003)','022':'TRINITY SECURITIES (022)','050':'ASL SECURITIES (050)'};
  const rawBroker=String(broker??'').trim().toUpperCase();
  const cleanBroker=brokerAliases[rawBroker]||rawBroker.replace(/\s+/g,' ');
  if(!/^[\p{L}\p{M}\p{N} .&()-]{2,40}$/u.test(cleanBroker))throw new Error('INVALID_BROKER');
  const number=normalizePortfolio(accountNo);
  const hash=portfolioDigest(cleanBroker,number);
  const safeTarget=Number.isFinite(Number(targetThb))&&Number(targetThb)>0?Math.round(Number(targetThb)):DEFAULT_BROKER_MONTHLY_TARGET_THB;
  const hasVolume=monthlyVolumeThb!==null&&monthlyVolumeThb!==undefined&&monthlyVolumeThb!=='';
  const safeVolume=hasVolume?Math.max(0,Number(monthlyVolumeThb)):null;
  if(hasVolume&&(!Number.isFinite(safeVolume)||safeVolume<0))throw new Error('INVALID_TRADE_VOLUME');
  const cleanMonth=typeof volumeMonth==='string'&&/^\d{4}-\d{2}$/.test(volumeMonth.trim())?volumeMonth.trim():bangkokMonth();
  const now=new Date().toISOString();
  try {
    await mutateMember(memberId,admin.id,'portfolio_verified',()=>{
      const baseSet=[
        "broker=?",
        "portfolio_hash=?",
        "portfolio_last4=?",
        "portfolio_status='verified'",
        "portfolio_submitted_at=COALESCE(portfolio_submitted_at,?)",
        "portfolio_verified_at=?",
        "broker_trade_checked_at=?",
        "broker_volume_target_thb=?",
        "vip_revoked_reason=NULL",
        "vip_revoked_at=NULL",
      ];
      const baseParams=[cleanBroker,hash,number.slice(-4),now,now,now,safeTarget];
      if(hasVolume){
        baseSet.push("broker_monthly_volume_thb=?","broker_volume_month=?","broker_last_trade_at=CASE WHEN ?>0 THEN ? ELSE broker_last_trade_at END");
        baseParams.push(safeVolume,cleanMonth,safeVolume,now);
      }
      return {
        set:baseSet.join(','),
        params:baseParams,
        details:JSON.stringify({broker:cleanBroker,last4:number.slice(-4),targetThb:safeTarget,monthlyVolumeThb:safeVolume,note:note.trim()}),
      };
    });
  } catch(error) {
    if(String(error.message).includes('members.portfolio_hash'))throw new Error('PORTFOLIO_ALREADY_USED');
    throw error;
  }
  const volumeVal=hasVolume?Math.round(safeVolume):0;
  return {
    broker:cleanBroker,
    last4:number.slice(-4),
    targetThb:safeTarget,
    monthlyVolumeThb:volumeVal,
    volumeMonth:cleanMonth,
    qualified:volumeVal>=safeTarget,
  };
}
export async function recordBrokerTradeActivity(admin,memberId,{tradedAt=new Date().toISOString(),monthlyVolumeThb=undefined,volumeMonth=null,targetThb=undefined,note=''}={}) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  if(typeof note!=='string'||note.length>200)throw new Error('INVALID_NOTE');
  const parsed=Date.parse(tradedAt);
  const tradeIso=Number.isFinite(parsed)?new Date(parsed).toISOString():new Date().toISOString();
  const checkedAt=new Date().toISOString();
  const hasVolume=monthlyVolumeThb!==undefined&&monthlyVolumeThb!==null&&monthlyVolumeThb!=='';
  const safeVolume=hasVolume?Number(monthlyVolumeThb):undefined;
  if(hasVolume&&(!Number.isFinite(safeVolume)||safeVolume<0||safeVolume>10_000_000_000))throw new Error('INVALID_TRADE_VOLUME');
  const hasTarget=targetThb!==undefined&&targetThb!==null&&targetThb!=='';
  const safeTarget=hasTarget?Number(targetThb):undefined;
  if(hasTarget&&(!Number.isFinite(safeTarget)||safeTarget<=0))throw new Error('INVALID_TRADE_VOLUME');
  const cleanMonth=typeof volumeMonth==='string'&&/^\d{4}-\d{2}$/.test(volumeMonth.trim())?volumeMonth.trim():bangkokMonth();
  let outcome=null;
  await mutateMember(memberId,admin.id,'broker_trade_verified',member=>{
    const effectiveTarget=hasTarget?Math.round(safeTarget):(Number(member.broker_volume_target_thb)||DEFAULT_BROKER_MONTHLY_TARGET_THB);
    const sets=["broker_trade_checked_at=?"];
    const params=[checkedAt];
    if(!hasVolume||safeVolume>0){
      sets.push("broker_last_trade_at=?");
      params.push(tradeIso);
    }
    if(hasVolume){
      sets.push("broker_monthly_volume_thb=?","broker_volume_month=?");
      params.push(Math.round(safeVolume),cleanMonth);
    }
    if(hasTarget){
      sets.push("broker_volume_target_thb=?");
      params.push(effectiveTarget);
    }
    if(!hasVolume||safeVolume>=effectiveTarget){
      sets.push("vip_revoked_reason=NULL","vip_revoked_at=NULL");
    }
    const finalVolume=hasVolume?Math.round(safeVolume):(member.broker_monthly_volume_thb??0);
    const qualified=hasVolume?safeVolume>=effectiveTarget:true;
    outcome={tradedAt:tradeIso,monthlyVolumeThb:finalVolume,volumeMonth:cleanMonth,targetThb:effectiveTarget,qualified};
    return {
      set:sets.join(','),
      params,
      details:JSON.stringify({
        tradedAt:tradeIso,
        monthlyVolumeThb:finalVolume,
        volumeMonth:cleanMonth,
        targetThb:effectiveTarget,
        qualified,
        note:note.trim(),
      }),
    };
  });
  return outcome;
}
export async function extendVipSubscription(admin,memberId,{days=30,reason='PARTNER_VOLUME_QUALIFIED',note=''}={}) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  if(typeof note!=='string'||note.length>200)throw new Error('INVALID_NOTE');
  const safeDays=Math.max(1,Math.min(365,Math.floor(Number(days)||30)));
  let endsAt=null;
  await mutateMember(memberId,admin.id,'vip_extended',member=>{
    endsAt=extendDays(member.subscription_ends_at,safeDays);
    return {
      set:"subscription_ends_at=?,vip_revoked_reason=NULL,vip_revoked_at=NULL",
      params:[endsAt],
      details:JSON.stringify({subscriptionEndsAt:endsAt,days:safeDays,reason:String(reason||'PARTNER_VOLUME_QUALIFIED').slice(0,60),note:note.trim()}),
    };
  });
  return {subscriptionEndsAt:endsAt,days:safeDays};
}
export async function recordBrokerCommissionByStaff(actor,{memberId,brokerId,brokerTeam=null,accountNo='',commissionThb=0,targetThb=DEFAULT_BROKER_MONTHLY_TARGET_THB,volumeMonth=null,extendVipDays=0,note=''}={}) {
  const role=getBrokerStaffRole(actor);
  const cleanBrokerId=String(brokerId??'').trim();
  const cleanTeam=normalizeBrokerTeam(cleanBrokerId,brokerTeam??role?.brokerTeam);
  if(!role||(!role.isSuper&&role.brokerId!==cleanBrokerId))throw new Error('FORBIDDEN');
  if(!role.isSuper&&role.brokerTeam&&cleanTeam&&role.brokerTeam!==cleanTeam)throw new Error('FORBIDDEN');
  if(typeof note!=='string'||note.length>200)throw new Error('INVALID_NOTE');
  const safeCommission=Number(commissionThb);
  if(!Number.isFinite(safeCommission)||safeCommission<0||safeCommission>10_000_000_000)throw new Error('INVALID_TRADE_VOLUME');
  const safeTarget=Number.isFinite(Number(targetThb))&&Number(targetThb)>0?Math.round(Number(targetThb)):DEFAULT_BROKER_MONTHLY_TARGET_THB;
  const cleanMonth=typeof volumeMonth==='string'&&/^\d{4}-\d{2}$/.test(volumeMonth.trim())?volumeMonth.trim():bangkokMonth();
  const brokerNames={'003':'PI SECURITIES (003)','022':'TRINITY SECURITIES (022)','050':'ASL SECURITIES (050)'};
  const cleanBroker=brokerNames[cleanBrokerId]||(cleanBrokerId||'PARTNER').toUpperCase();
  const now=new Date().toISOString();
  const safeDays=Math.max(0,Math.min(365,Math.floor(Number(extendVipDays)||0)));
  const roundedCommission=Math.round(safeCommission);
  const qualified=roundedCommission>=safeTarget;
  // Security policy: Only Super Admin (Owner) can grant or extend free Partner VIP access.
  // Broker / affiliate staff can record monthly commission and submit for Super Admin approval.
  const canGrantFreeVip=Boolean(role.isSuper);
  const effectiveDays=canGrantFreeVip&&qualified?safeDays:0;
  const pendingOwnerApproval=Boolean(!canGrantFreeVip&&qualified);
  const eventType=effectiveDays>0?'broker_vip_approved':pendingOwnerApproval?'broker_commission_submitted':'broker_trade_verified';
  let subscriptionEndsAt=null;
  let last4=null;
  await mutateMember(memberId,actor.id,eventType,member=>{
    if(!role.isSuper&&role.brokerTeam&&member.broker_team&&member.broker_team!==role.brokerTeam)throw new Error('FORBIDDEN');
    const sets=[
      "broker_trade_checked_at=?",
      "broker_monthly_volume_thb=?",
      "broker_volume_month=?",
      "broker_volume_target_thb=?",
    ];
    const params=[now,roundedCommission,cleanMonth,safeTarget];
    if(cleanTeam){
      sets.push("broker_team=?");
      params.push(cleanTeam);
    }
    if(roundedCommission>0){
      sets.push("broker_last_trade_at=?");
      params.push(now);
    }
    if(canGrantFreeVip&&qualified){
      sets.push("vip_revoked_reason=NULL","vip_revoked_at=NULL");
    }
    if(member.portfolio_status!=='verified'){
      const fallbackAcc=String(member.id).replace(/[^A-Za-z0-9]/g,'').slice(0,12).padEnd(8,'0');
      let candidateAcc;
      try { candidateAcc=normalizePortfolio(accountNo||fallbackAcc); }
      catch { candidateAcc=normalizePortfolio(fallbackAcc); }
      last4=candidateAcc.slice(-4);
      const nextPortfolioStatus=canGrantFreeVip?'verified':'pending';
      sets.push("broker=COALESCE(broker,?)","portfolio_hash=COALESCE(portfolio_hash,?)","portfolio_last4=COALESCE(portfolio_last4,?)","portfolio_status=?","portfolio_submitted_at=COALESCE(portfolio_submitted_at,?)");
      params.push(cleanBroker,portfolioDigest(cleanBroker,candidateAcc),last4,nextPortfolioStatus,now);
      if(canGrantFreeVip){
        sets.push("portfolio_verified_at=COALESCE(portfolio_verified_at,?)");
        params.push(now);
      }
    }else{
      last4=member.portfolio_last4;
    }
    if(effectiveDays>0){
      subscriptionEndsAt=extendDays(member.subscription_ends_at,effectiveDays);
      sets.push("subscription_ends_at=?");
      params.push(subscriptionEndsAt);
    }else{
      subscriptionEndsAt=member.subscription_ends_at||null;
    }
    return {
      set:sets.join(','),
      params,
      details:JSON.stringify({
        brokerId:cleanBrokerId,
        brokerTeam:cleanTeam,
        monthlyCommissionThb:roundedCommission,
        volumeMonth:cleanMonth,
        targetThb:safeTarget,
        qualified,
        approvedByOwner:effectiveDays>0,
        pendingOwnerApproval,
        extendedDays:effectiveDays,
        note:note.trim(),
      }),
    };
  });
  return {
    monthlyCommissionThb:roundedCommission,
    targetThb:safeTarget,
    volumeMonth:cleanMonth,
    qualified,
    vipExtended:effectiveDays>0,
    pendingOwnerApproval,
    subscriptionEndsAt,
    last4,
  };
}
export async function revokePartnerVip(admin,memberId,{reason='NO_TRADING_ACTIVITY'}={}) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  const cleanReason=String(reason||'NO_TRADING_ACTIVITY').trim().slice(0,80)||'NO_TRADING_ACTIVITY';
  const now=new Date().toISOString();
  await mutateMember(memberId,admin.id,'vip_revoked',member=>{
    const nextEnd=member.subscription_ends_at&&Date.parse(member.subscription_ends_at)>Date.parse(now)?now:member.subscription_ends_at;
    return {
      set:"subscription_ends_at=?,vip_revoked_reason=?,vip_revoked_at=?,broker_trade_checked_at=?",
      params:[nextEnd,cleanReason,now,now],
      details:cleanReason,
    };
  });
  let telegramKick={skipped:true};
  try{
    const {kickMemberFromVipIfExpired}=await import('../notifications/vip-access.mjs');
    telegramKick=await kickMemberFromVipIfExpired(memberId,{reason:cleanReason});
  }catch{}
  return {revoked:true,telegramKick};
}
export async function rejectPortfolio(admin,memberId) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  await mutateMember(memberId,admin.id,'portfolio_rejected',member=>{
    if(member.portfolio_status!=='pending')throw new Error('REQUEST_UNAVAILABLE');
    return {set:"broker=NULL,portfolio_hash=NULL,portfolio_last4=NULL,portfolio_status='missing',portfolio_submitted_at=NULL",params:[]};
  });
}
function monthEnd(member) { return extendThirtyDays(member.subscription_ends_at); }
function adminRequestId(value) {
  const id=value??token();
  if(typeof id!=='string'||!/^[-_a-zA-Z0-9]{16,100}$/.test(id))throw new Error('INVALID_REQUEST_ID');
  return id;
}
export async function issueCode(admin,memberId,requestId,options={}) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  const request=adminRequestId(requestId);
  const grantType=options.grantType==='promo_vip'?'promo_vip':'partner_vip';
  const durationDays=Math.max(1,Math.min(365,Math.floor(Number(options.durationDays)||30)));
  const minVolumeThb=options.minVolumeThb!==undefined&&options.minVolumeThb!==null&&options.minVolumeThb!==''
    ?Math.max(0,Math.round(Number(options.minVolumeThb)||0))
    :(grantType==='promo_vip'?0:DEFAULT_BROKER_MONTHLY_TARGET_THB);
  const note=typeof options.note==='string'?options.note.trim().slice(0,200):'';
  const allowUnverified=Boolean(options.allowUnverified)||grantType==='promo_vip';
  // The same acknowledged request returns the same code without storing its plaintext.
  const code=`NUG-${createHmac('sha256',process.env.SESSION_SECRET).update(`monthly-code:${admin.id}:${memberId}:${request}`).digest('hex').slice(0,24).toUpperCase()}`;
  const hash=digest(code),now=new Date().toISOString();
  const details=JSON.stringify({grantType,durationDays,minVolumeThb,note});
  const wherePortfolio=allowUnverified?'':"AND portfolio_status='verified'";
  const result=await storage.batch([
    op(`INSERT OR IGNORE INTO monthly_codes (code_hash,member_id,created_by,created_at,expires_at,grant_type,duration_days,min_volume_thb,note)
      SELECT ?,id,?,?,?,?,?,?,? FROM members WHERE id=? ${wherePortfolio}`,hash,admin.id,now,new Date(Date.now()+30*DAY).toISOString(),grantType,durationDays,minVolumeThb,note||null,memberId),
    op(`INSERT OR IGNORE INTO membership_events SELECT ?,member_id,?,'code_issued',created_at,? FROM monthly_codes WHERE code_hash=?`,
      `code-issued:${hash}`,admin.id,details,hash),
    op('SELECT member_id,expires_at,redeemed_at,revoked_at FROM monthly_codes WHERE code_hash=?',hash),
  ]);
  const record=result[2].results[0];
  if(!record||record.member_id!==memberId)throw new Error(allowUnverified?'REQUEST_UNAVAILABLE':'PORTFOLIO_NOT_VERIFIED');
  if(record.redeemed_at||record.revoked_at||record.expires_at<=now)throw new Error('CODE_UNAVAILABLE');
  return code;
}
export async function revokeCode(admin,memberId,codeId) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  if(typeof codeId!=='string'||!/^[a-f0-9]{64}$/.test(codeId))throw new Error('INVALID_CODE');
  const now=new Date().toISOString();
  const result=await storage.batch([
    op(`UPDATE monthly_codes SET revoked_at=?,revoked_by=?,expires_at=?
      WHERE code_hash=? AND member_id=? AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>?`,
      now,admin.id,now,codeId,memberId,now),
    op(`INSERT OR IGNORE INTO membership_events SELECT ?,member_id,?,'code_revoked',?,NULL
      FROM monthly_codes WHERE code_hash=? AND member_id=? AND revoked_at=? AND revoked_by=?`,
      `code-revoked:${codeId}`,admin.id,now,codeId,memberId,now,admin.id),
  ]);
  if(!result[0].changes)throw new Error('CODE_UNAVAILABLE');
}
export async function redeemCode(member,codeInput) {
  const code=String(codeInput??'').trim().toUpperCase();
  if(!/^NUG-[A-F0-9]{24}$/.test(code))throw new Error('INVALID_CODE');
  const codeHash=digest(code);
  for(let attempt=0;attempt<4;attempt++) {
    const now=new Date().toISOString();
    const record=await storage.first('SELECT member_id,redeemed_at,revoked_at,expires_at,grant_type,duration_days,min_volume_thb FROM monthly_codes WHERE code_hash=?',codeHash);
    if(!record||record.member_id!==member.id||record.redeemed_at||record.revoked_at||record.expires_at<=now)throw new Error('CODE_UNAVAILABLE');
    const current=await memberById(member.id);
    if(!current)throw new Error('LOGIN_REQUIRED');
    const isPromo=record.grant_type==='promo_vip';
    if(!isPromo&&current.portfolio_status!=='verified')throw new Error('PORTFOLIO_NOT_VERIFIED');
    const durationDays=Number(record.duration_days)||30;
    const endsAt=extendDays(current.subscription_ends_at,durationDays);
    const minVolume=Number(record.min_volume_thb)||0;
    const mutation=token();
    const verifiedGuard=isPromo?'':"AND portfolio_status='verified'";
    const targetSql=minVolume>0?',broker_volume_target_thb=?':'';
    const targetParams=minVolume>0?[minVolume]:[];
    const auditDetails=JSON.stringify({subscriptionEndsAt:endsAt,grantType:record.grant_type||'partner_vip',durationDays,minVolumeThb:minVolume});
    const result=await storage.batch([
      op(`UPDATE monthly_codes SET redeemed_at=?,redemption_token=? WHERE code_hash=? AND member_id=? AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>?
        AND EXISTS(SELECT 1 FROM members WHERE id=? ${verifiedGuard} AND version=?)`,now,mutation,codeHash,member.id,now,member.id,current.version),
      op(`UPDATE members SET subscription_ends_at=?,vip_revoked_reason=NULL,vip_revoked_at=NULL${targetSql},updated_at=?,version=version+1,mutation_key=? WHERE id=? AND version=?
        AND EXISTS(SELECT 1 FROM monthly_codes WHERE code_hash=? AND redemption_token=?)`,endsAt,...targetParams,now,mutation,member.id,current.version,codeHash,mutation),
      audit(member.id,member.id,'code_redeemed',auditDetails,mutation),
    ]);
    if(result[0].changes&&result[1].changes)return endsAt;
  }
  throw new Error('REQUEST_UNAVAILABLE');
}
export async function requestRenewal(member) {
  const id=token(),now=new Date().toISOString();
  const results=await storage.batch([
    op(`INSERT OR IGNORE INTO renewal_requests (id,member_id,created_at) SELECT ?,id,? FROM members WHERE id=? AND portfolio_status='verified'`,id,now,member.id),
    op(`INSERT INTO membership_events SELECT ?,member_id,member_id,'renewal_requested',?,NULL FROM renewal_requests WHERE id=?`,token(),now,id),
    op("SELECT id FROM renewal_requests WHERE member_id=? AND status='pending'",member.id),
  ]);
  if(!results[2].results.length)throw new Error('PORTFOLIO_NOT_VERIFIED');
  return results[2].results[0].id;
}
export async function listRenewals() {
  return storage.all(`SELECT r.id,r.member_id,r.created_at,m.display_name,m.broker,m.portfolio_last4
    FROM renewal_requests r JOIN members m ON m.id=r.member_id WHERE r.status='pending' ORDER BY r.created_at LIMIT 100`);
}
export async function approveRenewal(admin,requestId,reference='') {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  if(typeof reference!=='string'||reference.length>160)throw new Error('INVALID_NOTE');
  for(let attempt=0;attempt<4;attempt++) {
    const request=await storage.first("SELECT * FROM renewal_requests WHERE id=? AND status='pending'",requestId);
    if(!request)throw new Error('REQUEST_UNAVAILABLE');
    const member=await memberById(request.member_id);
    if(member?.portfolio_status!=='verified')throw new Error('PORTFOLIO_NOT_VERIFIED');
    const endsAt=monthEnd(member),mutation=token(),now=new Date().toISOString();
    const result=await storage.batch([
      op(`UPDATE renewal_requests SET status='approved',resolved_at=?,resolved_by=?,resolution_token=? WHERE id=? AND status='pending'
        AND EXISTS(SELECT 1 FROM members WHERE id=? AND portfolio_status='verified' AND version=?)`,now,admin.id,mutation,requestId,member.id,member.version),
      op(`UPDATE members SET subscription_ends_at=?,updated_at=?,version=version+1,mutation_key=? WHERE id=? AND version=?
        AND EXISTS(SELECT 1 FROM renewal_requests WHERE id=? AND resolution_token=?)`,endsAt,now,mutation,member.id,member.version,requestId,mutation),
      audit(member.id,admin.id,'renewal_approved',JSON.stringify({subscriptionEndsAt:endsAt,reference:reference.trim()}),mutation),
    ]);
    if(result[0].changes&&result[1].changes)return endsAt;
  }
  throw new Error('REQUEST_UNAVAILABLE');
}
export async function rejectRenewal(admin,requestId) {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  const mutation=token(),now=new Date().toISOString();
  const result=await storage.batch([
    op("UPDATE renewal_requests SET status='rejected',resolved_at=?,resolved_by=?,resolution_token=? WHERE id=? AND status='pending'",now,admin.id,mutation,requestId),
    op(`INSERT INTO membership_events SELECT ?,member_id,?,'renewal_rejected',?,NULL FROM renewal_requests WHERE id=? AND resolution_token=?`,token(),admin.id,now,requestId,mutation),
  ]);
  if(!result[0].changes)throw new Error('REQUEST_UNAVAILABLE');
}
export async function accountSummary(member) {
  if(!member)return null;
  const renewal=await storage.first("SELECT id FROM renewal_requests WHERE member_id=? AND status='pending'",member.id);
  return {id:member.id,displayName:member.display_name,pictureUrl:member.picture_url,demo:member.demo??null,broker:member.broker,
    portfolioLast4:member.portfolio_last4,portfolioStatus:member.portfolio_status,trialStartedAt:member.trial_started_at,
    trialEndsAt:member.trial_ends_at,subscriptionEndsAt:member.subscription_ends_at,
    brokerLastTradeAt:member.broker_last_trade_at??null,
    brokerMonthlyVolumeThb:Number(member.broker_monthly_volume_thb||0),
    brokerVolumeMonth:member.broker_volume_month??null,
    brokerVolumeTargetThb:Number(member.broker_volume_target_thb||DEFAULT_BROKER_MONTHLY_TARGET_THB),
    vipRevokedReason:member.vip_revoked_reason??null,
    vipRevokedAt:member.vip_revoked_at??null,
    renewalPending:Boolean(renewal),admin:isAdmin(member),brokerStaff:Boolean(getBrokerStaffRole(member)),affiliate:Boolean(await storage.first("SELECT member_id FROM affiliate_partners WHERE member_id=? AND status='active'",member.id)),coach:Boolean(await storage.first('SELECT id FROM coach_portfolios WHERE owner_id=? LIMIT 1',member.id))};
}
export async function aiQuota(member) {
  const day=bangkokDay();
  const limit=member?membershipFor(await withBilling(member)).limits.freeAiQuestionsDaily:AI_FREE_DAILY;
  const resetAt=new Date(Date.parse(`${day}T00:00:00+07:00`)+DAY).toISOString();
  const allowExtraCredits=member?membershipFor(await withBilling(member)).limits.allowExtraAiCredits:false;
  if(!member)return {freeLimit:AI_FREE_DAILY,freeUsed:0,freeRemaining:0,credits:0,day,resetAt,allowExtraCredits};
  const row=await storage.first(`SELECT (SELECT COUNT(*) FROM ai_questions WHERE member_id=? AND day_key=? AND charge_type='free') AS used,
    COALESCE((SELECT balance FROM ai_credit_accounts WHERE member_id=?),0) AS credits`,member.id,day,member.id);
  return {freeLimit:limit,freeUsed:row.used,freeRemaining:Math.max(0,limit-row.used),credits:row.credits,day,resetAt,allowExtraCredits};
}
export async function reserveAiQuestion(member,requestId,question,conversationId) {
  if(!/^[a-f0-9-]{36}$/i.test(requestId))throw new Error('INVALID_REQUEST_ID');
  if(!/^[a-f0-9-]{36}$/i.test(conversationId)||typeof question!=='string'||question.length<3||question.length>700)throw new Error('INVALID_REQUEST');
  const rights=membershipFor(await withBilling(await memberById(member.id)));
  if(!rights.capabilities.aiQuestions)throw Error('MEMBERSHIP_REQUIRED');
  const reservationToken=token(),day=bangkokDay(),now=new Date().toISOString();
  let results;
  try { results=await storage.batch([
    op('INSERT INTO member_ai_limits(member_id,free_daily_limit,allow_extra_credits) VALUES(?,?,?) ON CONFLICT(member_id) DO UPDATE SET free_daily_limit=excluded.free_daily_limit,allow_extra_credits=excluded.allow_extra_credits',member.id,rights.limits.freeAiQuestionsDaily,rights.limits.allowExtraAiCredits?1:0),
    op("DELETE FROM ai_questions WHERE member_id=? AND status='pending' AND created_at<?",member.id,new Date(Date.now()-300000).toISOString()),
    op(`INSERT INTO ai_questions (id,member_id,conversation_id,question_text,day_key,charge_type,status,created_at,reservation_token)
      SELECT ?,?,?,?,?,CASE WHEN (SELECT COUNT(*) FROM ai_questions WHERE member_id=? AND day_key=? AND charge_type='free')<(SELECT free_daily_limit FROM member_ai_limits WHERE member_id=?) THEN 'free' ELSE 'credit' END,'pending',?,?
      WHERE NOT EXISTS(SELECT 1 FROM ai_questions WHERE id=?)`,requestId,member.id,conversationId,question,day,member.id,day,member.id,now,reservationToken,requestId),
    op('SELECT * FROM ai_questions WHERE id=?',requestId),
  ]); } catch(error) {
    for(const code of ['QUESTION_IN_PROGRESS','INSUFFICIENT_AI_CREDITS','FREE_QUOTA_EXHAUSTED','AI_QUOTA_EXHAUSTED'])if(String(error.message).includes(code))throw new Error(code);
    throw error;
  }
  const previous=results[3].results[0];
  if(!previous||previous.member_id!==member.id||previous.conversation_id!==conversationId||previous.question_text!==question)throw new Error('INVALID_REQUEST_ID');
  return {kind:previous.reservation_token===reservationToken?'reserved':previous.status==='completed'?'cached':'pending',
    response:previous.response_json?JSON.parse(previous.response_json):null,chargeType:previous.charge_type,
    reservationToken:previous.reservation_token,quota:await aiQuota(member)};
}
export async function aiConversation(member,conversationId) {
  if(!/^[a-f0-9-]{36}$/i.test(conversationId))throw new Error('INVALID_CONVERSATION_ID');
  const row=await storage.first('SELECT member_id,chat_id,checkpoint_id FROM ai_conversations WHERE id=?',conversationId);
  if(row&&row.member_id!==member.id)throw new Error('INVALID_CONVERSATION_ID');
  return row?{chatId:row.chat_id,checkpointId:row.checkpoint_id}:null;
}
export async function latestAiConversation(member) {
  if(!member)return null;
  return (await storage.first('SELECT id FROM ai_conversations WHERE member_id=? ORDER BY updated_at DESC LIMIT 1',member.id))?.id??null;
}
export async function aiHistory(member,conversationId) {
  if(!member||!conversationId)return [];
  if(!/^[a-f0-9-]{36}$/i.test(conversationId))throw new Error('INVALID_CONVERSATION_ID');
  const rows=await storage.all("SELECT id,question_text,response_json,created_at FROM ai_questions WHERE member_id=? AND conversation_id=? AND status='completed' ORDER BY created_at DESC LIMIT 30",member.id,conversationId);
  return rows.reverse().flatMap(row=>{
    if(!row.response_json||!row.question_text)return [];
    let answer;try{answer=JSON.parse(row.response_json);}catch{return [];}
    return [{id:`${row.id}:question`,role:'user',text:row.question_text,at:row.created_at},
      {id:`${row.id}:answer`,role:'assistant',text:answer.answer,sources:answer.sources??[],chargeType:answer.chargeType,at:answer.generatedAt}];
  });
}
export async function completeAiQuestion(member,requestId,response,conversation=null,reservationToken) {
  if(!reservationToken)throw new Error('REQUEST_UNAVAILABLE');
  const queries=[op("UPDATE ai_questions SET status='completed',response_json=? WHERE id=? AND member_id=? AND status='pending' AND reservation_token=?",
    JSON.stringify(response),requestId,member.id,reservationToken)];
  if(conversation?.chatId)queries.push(op(`INSERT INTO ai_conversations (id,member_id,chat_id,checkpoint_id,updated_at)
    SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ai_questions WHERE id=? AND member_id=? AND status='completed' AND reservation_token=? AND response_json=?)
    ON CONFLICT(id) DO UPDATE SET chat_id=excluded.chat_id,checkpoint_id=excluded.checkpoint_id,updated_at=excluded.updated_at WHERE member_id=excluded.member_id`,
    conversation.id,member.id,conversation.chatId,conversation.checkpointId??null,new Date().toISOString(),requestId,member.id,reservationToken,JSON.stringify(response)));
  const result=await storage.batch(queries);
  if(!result[0].changes)throw new Error('REQUEST_UNAVAILABLE');
  return aiQuota(member);
}
export async function releaseAiQuestion(member,requestId,reservationToken) {
  if(reservationToken)await storage.run("DELETE FROM ai_questions WHERE id=? AND member_id=? AND status='pending' AND reservation_token=?",requestId,member.id,reservationToken);
  return aiQuota(member);
}
export async function grantAiCredits(admin,memberId,amount,requestId,note='') {
  if(!isAdmin(admin))throw new Error('FORBIDDEN');
  if(!Number.isInteger(amount)||amount<1||amount>1000)throw new Error('INVALID_CREDIT_AMOUNT');
  if(typeof note!=='string'||note.length>200)throw new Error('INVALID_NOTE');
  note=note.trim();
  const id=digest(`credit-grant:${admin.id}:${adminRequestId(requestId)}`);
  if(!await memberById(memberId))throw new Error('REQUEST_UNAVAILABLE');
  const result=await storage.batch([
    op(`INSERT OR IGNORE INTO admin_credit_grants(id,actor_id,member_id,amount,note,created_at)
      VALUES(?,?,?,?,?,?)`,id,admin.id,memberId,amount,note,new Date().toISOString()),
    op('SELECT actor_id,member_id,amount,note,applied FROM admin_credit_grants WHERE id=?',id),
    op('SELECT balance FROM ai_credit_accounts WHERE member_id=?',memberId),
  ]);
  const grant=result[1].results[0];
  if(!grant||grant.actor_id!==admin.id||grant.member_id!==memberId||grant.amount!==amount||grant.note!==note||grant.applied!==1)
    throw new Error('INVALID_REQUEST_ID');
  return result[2].results[0].balance;
}
