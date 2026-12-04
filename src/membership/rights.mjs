import {ALL_MARKETS,TRIAL_FEATURES,configuredPlans,MEMBERSHIP_PLANS} from '../billing/plans.mjs';
import {demoEnabled} from './demo-policy.mjs';
import {isAdmin,getBrokerStaffRole} from './roles.mjs';

export function membershipFor(member) {
  const now = Date.now();
  const demo=demoEnabled()&&Date.parse(member?.demo?.expiresAt)>now?member.demo:null;
  let plan;try{plan=demo?MEMBERSHIP_PLANS.find(p=>p.id===demo.role):configuredPlans().find(p=>p.id===member?.billing?.plan_id);}catch{plan=null;}
  const stripePaid=Boolean(!demo&&plan&&['active','past_due'].includes(member?.billing?.status)&&Date.parse(member.billing.paid_until)>now);
  const planPaid=stripePaid||Boolean(demo&&plan);
  const staffMember=Boolean(!demo&&(isAdmin(member)||getBrokerStaffRole(member)));
  const paid = planPaid || staffMember || Boolean(!demo&&member?.subscription_ends_at && Date.parse(member.subscription_ends_at) > now);
  const trial = demo?demo.role==='trial':Boolean(member?.trial_ends_at && Date.parse(member.trial_ends_at) > now);
  const tier = !member ? 'guest' : paid ? 'subscriber' : trial ? 'trial' : demo?demo.role:member.trial_ends_at
    ? 'expired'
    : 'onboarding';
  const active = tier === 'subscriber' || tier === 'trial';
  const isFullVip = (tier === 'subscriber' && !planPaid) || (planPaid && plan.id === 'pro');
  const isStarter = planPaid && plan.id === 'starter';
  // Generous 7-day web trial: all 5 markets, 8 scan cards, 10 AI/day, voice & community on web — Telegram VIP stays paid/partner only.
  const enabled=feature=>!active ? false : planPaid ? plan.features.includes(feature) : tier === 'subscriber' ? true : TRIAL_FEATURES.includes(feature);
  const markets=!active ? [] : planPaid ? [...plan.markets] : [...ALL_MARKETS];
  const dailyScanSymbols=enabled('manualDailyScan') ? (isStarter ? 3 : (isFullVip || tier === 'trial') ? 8 : 3) : 0;
  const freeAiQuestionsDaily=enabled('aiQuestions') ? (planPaid ? plan.aiDailyLimit : tier === 'subscriber' ? 50 : 10) : 0;

  return {
    tier,
    label: { guest: 'ยังไม่เข้าสู่ระบบ', subscriber: 'สมาชิก', trial: 'ทดลองใช้ฟรี', expired: 'สิทธิหมดอายุ', onboarding: 'สมาชิกใหม่', 'portfolio-fix': 'แจ้งเลขพอร์ตใหม่' }[tier],
    authenticated: Boolean(member),
    planId:planPaid?plan.id:null,
    planName:planPaid?plan.name:staffMember?'PRO VIP (ผู้ดูแล/ทีมงาน)':paid?'PRO VIP (พาร์ทเนอร์)':trial?'ทดลองใช้ฟรี':null,
    billingSource:demo?'demo':stripePaid?'stripe':paid?'admin':null,
    expiresAt: demo?demo.expiresAt:stripePaid ? member.billing.paid_until : paid ? member.subscription_ends_at : trial ? member.trial_ends_at : null,
    markets,
    capabilities: {
      symbolSearch: true,
      marketChart: true,
      manualDailyScan: enabled('manualDailyScan'),
      autoPickFeed: enabled('autoPickFeed'),
      aiQuestions: enabled('aiQuestions'),
      localWatchlist: true,
      multiTimeframe: true,
      serverAlerts: false,
      savedCloudWorkspace: false,
      deepScan: false,
      communityPosting: enabled('communityPosting'),
      telegramVip: enabled('telegramVip'),
      voiceAlerts: enabled('voiceAlerts'),
    },
    limits: {
      dailyScanSymbols,
      freeAiQuestionsDaily,
      extraAiQuestionCredits: 1,
      allowExtraAiCredits: !planPaid && !demo,
    },
  };
}
