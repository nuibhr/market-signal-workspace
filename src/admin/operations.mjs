import {withBilling} from '../billing/store.mjs';
import {configuredPlans,stripeMode} from '../billing/plans.mjs';
import { storage } from '../storage/database.mjs';
import { aiQuota, DEFAULT_BROKER_MONTHLY_TARGET_THB, isAdmin } from '../membership/store.mjs';
import { membershipFor } from '../membership/rights.mjs';

const fields=`m.id,m.display_name,m.picture_url,m.broker,m.portfolio_last4,m.portfolio_status,
  m.portfolio_submitted_at,m.portfolio_verified_at,m.trial_started_at,m.trial_ends_at,
  m.subscription_ends_at,m.broker_trade_checked_at,m.broker_last_trade_at,
  m.broker_monthly_volume_thb,m.broker_volume_month,m.broker_volume_target_thb,
  m.vip_revoked_reason,m.vip_revoked_at,m.referred_by_code,
  m.created_at,m.updated_at`;
const tierSql=`CASE WHEN m.subscription_ends_at>? THEN 'subscriber'
  WHEN m.trial_ends_at>? AND m.portfolio_status<>'missing' THEN 'trial'
  WHEN m.trial_ends_at IS NULL THEN 'onboarding'
  WHEN m.trial_ends_at>? AND m.portfolio_status='missing' THEN 'portfolio-fix' ELSE 'expired' END`;
const DAY=86400000;
const bangkokDay=(ts=Date.now())=>new Date(ts+7*3600000).toISOString().slice(0,10);
const bangkokMonth=(ts=Date.now())=>bangkokDay(ts).slice(0,7);
function monthBoundsUtc(ym){
  const [y,m]=ym.split('-').map(Number);
  const next=m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`;
  return {
    start:new Date(Date.parse(`${ym}-01T00:00:00+07:00`)).toISOString(),
    end:new Date(Date.parse(`${next}-01T00:00:00+07:00`)).toISOString(),
  };
}
function activeStripeMode(){try{return stripeMode();}catch{return null;}}
function requireAdmin(admin){if(!isAdmin(admin))throw new Error('FORBIDDEN');}
function pagination(page,size=12){return {page:Math.max(1,Math.min(100000,parseInt(page,10)||1)),pageSize:Math.max(1,Math.min(50,parseInt(size,10)||12))};}
function pageFor(total,page,pageSize){return Math.min(page,Math.max(1,Math.ceil(total/pageSize)));}
function queryText(input){return typeof input==='string'?input.trim().slice(0,80):'';}
const like=value=>`%${value.replace(/[\\%_]/g,'\\$&')}%`;
const withTier=async(row,currentMonth=bangkokMonth())=>{
  const rights=membershipFor(await withBilling(row));
  const targetThb=Math.max(0,Number(row.broker_volume_target_thb)||DEFAULT_BROKER_MONTHLY_TARGET_THB);
  const monthlyVolumeThb=row.broker_volume_month===currentMonth?Math.max(0,Number(row.broker_monthly_volume_thb)||0):0;
  const expiresAt=rights.expiresAt||null;
  const daysRemaining=expiresAt?Math.ceil((Date.parse(expiresAt)-Date.now())/DAY):null;
  return {
    ...row,
    tier:rights.tier,
    tierLabel:rights.billingSource==='stripe'?rights.planName:rights.label,
    planId:rights.planId,
    planName:rights.planName,
    billingSource:rights.billingSource,
    aiDailyLimit:rights.limits?.freeAiQuestionsDaily??3,
    aiUsedToday:Number(row.ai_used_today)||0,
    monthlyVolumeThb,
    volumeTargetThb:targetThb,
    volumeProgressPct:targetThb>0?Math.min(100,Math.round((monthlyVolumeThb/targetThb)*100)):100,
    volumeQualified:monthlyVolumeThb>=targetThb,
    stripeTotalPaidThb:Math.round(Number(row.stripe_total_paid_satang||0))/100,
    stripePaymentCount:Number(row.stripe_payment_count||0),
    stripeLastPaidAt:row.stripe_last_paid_at||null,
    stripeLastInterval:row.stripe_last_interval||null,
    stripeStatus:row.stripe_status||null,
    stripeCancelAtPeriodEnd:Boolean(row.stripe_cancel_at_period_end),
    stripePaidUntil:row.stripe_paid_until||null,
    daysRemaining,
    expiresAt,
  };
};
function directoryTier(now){
 let plans,mode;try{plans=configuredPlans();mode=stripeMode();}catch{return {sql:tierSql,params:[now,now,now],stripePlanSql:'NULL',stripePlanParams:[],mode:null};}
 if(!plans.length)return {sql:tierSql,params:[now,now,now],stripePlanSql:'NULL',stripePlanParams:[],mode};
 const planPlaceholders=plans.map(()=>'?').join(',');
 const stripePaid=`EXISTS(SELECT 1 FROM billing_subscriptions bs WHERE bs.member_id=m.id AND bs.mode=? AND bs.status IN ('active','past_due') AND bs.paid_until>? AND bs.plan_id IN (${planPlaceholders}))`;
 const stripePlanSql=`(SELECT bs.plan_id FROM billing_subscriptions bs WHERE bs.member_id=m.id AND bs.mode=? AND bs.status IN ('active','past_due') AND bs.paid_until>? AND bs.plan_id IN (${planPlaceholders}) ORDER BY bs.paid_until DESC LIMIT 1)`;
 return {
   sql:tierSql.replace('m.subscription_ends_at>?',`(${stripePaid} OR m.subscription_ends_at>?)`),
   params:[mode,now,...plans.map(p=>p.id),now,now,now],
   stripePlanSql,
   stripePlanParams:[mode,now,...plans.map(p=>p.id)],
   mode,
 };
}

export async function adminMemberships(admin,options={}){
  requireAdmin(admin);
  const ts=Date.now(),now=new Date(ts).toISOString(),soon7d=new Date(ts+7*DAY).toISOString();
  const today=bangkokDay(ts),currentMonth=today.slice(0,7);
  const {start:monthStart,end:monthEnd}=monthBoundsUtc(currentMonth);
  const query=queryText(options.q),filter=options.filter||'all',sort=options.sort||'recent';
  const tier=directoryTier(now);
  const mode=tier.mode;
  const subModeClause=mode?'bs.mode=?':'1=1';
  const subModeParams=mode?[mode]:[];
  const payModeClause=mode?'bp.mode=?':'1=1';
  const payModeParams=mode?[mode]:[];
  const cte=`WITH directory AS (SELECT ${fields},COALESCE(c.balance,0) AS ai_credits,
    ${tier.stripePlanSql} AS stripe_plan_id,
    (SELECT bs.status FROM billing_subscriptions bs WHERE bs.member_id=m.id AND ${subModeClause} ORDER BY bs.paid_until DESC,bs.updated_at DESC LIMIT 1) AS stripe_status,
    (SELECT bs.cancel_at_period_end FROM billing_subscriptions bs WHERE bs.member_id=m.id AND ${subModeClause} ORDER BY bs.paid_until DESC,bs.updated_at DESC LIMIT 1) AS stripe_cancel_at_period_end,
    (SELECT bs.paid_until FROM billing_subscriptions bs WHERE bs.member_id=m.id AND ${subModeClause} ORDER BY bs.paid_until DESC,bs.updated_at DESC LIMIT 1) AS stripe_paid_until,
    COALESCE((SELECT SUM(bp.amount_paid_satang) FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause}),0) AS stripe_total_paid_satang,
    (SELECT COUNT(*) FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause}) AS stripe_payment_count,
    (SELECT MAX(bp.paid_at) FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause}) AS stripe_last_paid_at,
    (SELECT bp.interval FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause} ORDER BY bp.paid_at DESC LIMIT 1) AS stripe_last_interval,
    (SELECT pal.full_name FROM partner_account_leads pal WHERE pal.member_id=m.id ORDER BY pal.updated_at DESC LIMIT 1) AS lead_full_name,
    (SELECT pal.phone FROM partner_account_leads pal WHERE pal.member_id=m.id ORDER BY pal.updated_at DESC LIMIT 1) AS lead_phone,
    tg.status AS tg_status,tg.telegram_user_id,tg.telegram_username,tg.joined_at AS tg_joined_at,tg.kicked_at AS tg_kicked_at,tg.kick_reason AS tg_kick_reason,
    (SELECT COUNT(*) FROM ai_questions aq WHERE aq.member_id=m.id AND aq.day_key=? AND aq.charge_type='free') AS ai_used_today,
    ${tier.sql} AS tier
    FROM members m
    LEFT JOIN ai_credit_accounts c ON c.member_id=m.id
    LEFT JOIN telegram_vip_members tg ON tg.member_id=m.id)`;
  const cteParams=[...tier.stripePlanParams,...subModeParams,...subModeParams,...subModeParams,...payModeParams,...payModeParams,...payModeParams,...payModeParams,today,...tier.params];
  const params=[...cteParams],where=[];
  if(query){
    const qLike=like(query);
    where.push("(display_name LIKE ? ESCAPE '\\' OR broker LIKE ? ESCAPE '\\' OR portfolio_last4 LIKE ? ESCAPE '\\' OR COALESCE(telegram_username,'') LIKE ? ESCAPE '\\' OR COALESCE(referred_by_code,'') LIKE ? ESCAPE '\\' OR COALESCE(lead_full_name,'') LIKE ? ESCAPE '\\' OR COALESCE(lead_phone,'') LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM partner_account_leads pal WHERE pal.member_id=directory.id AND (pal.full_name LIKE ? ESCAPE '\\' OR pal.phone LIKE ? ESCAPE '\\' OR COALESCE(pal.line_id,'') LIKE ? ESCAPE '\\' OR COALESCE(pal.account_no,'') LIKE ? ESCAPE '\\')))");
    params.push(qLike,qLike,qLike,qLike,qLike,qLike,qLike,qLike,qLike,qLike,qLike);
  }
  if(filter==='pending')where.push("portfolio_status='pending'");
  else if(['trial','subscriber','expired','onboarding','portfolio-fix'].includes(filter)){where.push('tier=?');params.push(filter);}
  else if(filter==='partner_vip')where.push("tier='subscriber' AND stripe_plan_id IS NULL");
  else if(filter==='stripe_pro')where.push("stripe_plan_id='pro'");
  else if(filter==='stripe_starter')where.push("stripe_plan_id='starter'");
  else if(filter==='stripe_paid')where.push("stripe_payment_count>0");
  else if(filter==='stripe_cancel_pending')where.push("stripe_cancel_at_period_end=1 AND stripe_status IN ('active','past_due')");
  else if(filter==='volume_pass'){where.push(`tier='subscriber' AND stripe_plan_id IS NULL AND COALESCE(broker_volume_month,'')=? AND COALESCE(broker_monthly_volume_thb,0)>=COALESCE(broker_volume_target_thb,${DEFAULT_BROKER_MONTHLY_TARGET_THB})`);params.push(currentMonth);}
  else if(filter==='volume_risk'){where.push(`tier='subscriber' AND stripe_plan_id IS NULL AND (COALESCE(broker_volume_month,'')<>? OR COALESCE(broker_monthly_volume_thb,0)<COALESCE(broker_volume_target_thb,${DEFAULT_BROKER_MONTHLY_TARGET_THB}))`);params.push(currentMonth);}
  else if(filter==='expiring_7d'){where.push("subscription_ends_at IS NOT NULL AND subscription_ends_at>? AND subscription_ends_at<=?");params.push(now,soon7d);}
  else if(filter==='revoked')where.push("vip_revoked_at IS NOT NULL");
  else if(filter==='telegram_active')where.push("tg_status='active'");
  const clause=where.length?`WHERE ${where.join(' AND ')}`:'';
  const orderSql=sort==='paid_desc'
    ?'ORDER BY stripe_total_paid_satang DESC, COALESCE(stripe_last_paid_at,\'\') DESC, updated_at DESC, id DESC'
    :sort==='expires_asc'
      ?"ORDER BY COALESCE(stripe_paid_until, subscription_ends_at, trial_ends_at, '9999-12-31T00:00:00Z') ASC, updated_at DESC, id DESC"
      :'ORDER BY updated_at DESC,id DESC';
  let {page,pageSize}=pagination(options.page,options.limit||12);
  const {total}=await storage.first(`${cte} SELECT COUNT(*) AS total FROM directory ${clause}`,...params);
  page=pageFor(total,page,pageSize);
  const rows=await storage.all(`${cte} SELECT * FROM directory ${clause}
    ${orderSql} LIMIT ? OFFSET ?`,...params,pageSize,(page-1)*pageSize);
  const members=await Promise.all(rows.map(row=>withTier(row,currentMonth)));
  const summary=await storage.first(`${cte} SELECT COUNT(*) AS total,
    COALESCE(SUM(portfolio_status='pending'),0) AS pendingPortfolios,
    COALESCE(SUM(tier='subscriber'),0) AS subscribers,COALESCE(SUM(tier='trial'),0) AS trials,
    COALESCE(SUM(tier='expired'),0) AS expired,COALESCE(SUM(tier IN ('onboarding','portfolio-fix')),0) AS onboarding,
    COALESCE(SUM(stripe_plan_id='pro'),0) AS stripeProCount,
    COALESCE(SUM(stripe_plan_id='starter'),0) AS stripeStarterCount,
    COALESCE(SUM(CASE WHEN stripe_cancel_at_period_end=1 AND stripe_status IN ('active','past_due') THEN 1 ELSE 0 END),0) AS stripeCancelPendingCount,
    COALESCE(SUM(tier='subscriber' AND stripe_plan_id IS NULL),0) AS partnerVipCount,
    COALESCE(SUM(CASE WHEN tier='subscriber' AND stripe_plan_id IS NULL AND COALESCE(broker_volume_month,'')=? AND COALESCE(broker_monthly_volume_thb,0)>=COALESCE(broker_volume_target_thb,${DEFAULT_BROKER_MONTHLY_TARGET_THB}) THEN 1 ELSE 0 END),0) AS volumePassedCount,
    COALESCE(SUM(CASE WHEN tier='subscriber' AND stripe_plan_id IS NULL AND (COALESCE(broker_volume_month,'')<>? OR COALESCE(broker_monthly_volume_thb,0)<COALESCE(broker_volume_target_thb,${DEFAULT_BROKER_MONTHLY_TARGET_THB})) THEN 1 ELSE 0 END),0) AS volumeRiskCount,
    COALESCE(SUM(CASE WHEN subscription_ends_at IS NOT NULL AND subscription_ends_at>? AND subscription_ends_at<=? THEN 1 ELSE 0 END),0) AS expiring7dCount,
    COALESCE(SUM(vip_revoked_at IS NOT NULL),0) AS revokedCount,
    COALESCE(SUM(tg_status='active'),0) AS telegramActiveCount,
    COALESCE(SUM(ai_used_today),0) AS aiUsedTodayTotal
    FROM directory`,...cteParams,currentMonth,currentMonth,now,soon7d);
  const stripeStats=await storage.first(`SELECT
    COALESCE(SUM(CASE WHEN status='paid' THEN amount_paid_satang ELSE 0 END),0) AS totalSatang,
    COALESCE(SUM(CASE WHEN status='paid' AND paid_at>=? AND paid_at<? THEN amount_paid_satang ELSE 0 END),0) AS monthSatang,
    COALESCE(SUM(CASE WHEN status='paid' THEN 1 ELSE 0 END),0) AS paidInvoicesCount,
    COUNT(DISTINCT CASE WHEN status='paid' THEN member_id END) AS payingCustomersCount
    FROM billing_payments bp WHERE ${payModeClause}`,monthStart,monthEnd,...payModeParams);
  const renewalState=['pending','approved','rejected','all'].includes(options.renewalState)?options.renewalState:'pending';
  const renewalWhere=renewalState==='all'?'':'WHERE r.status=?',renewalParams=renewalState==='all'?[]:[renewalState];
  const {total:renewalTotal}=await storage.first(`SELECT COUNT(*) AS total FROM renewal_requests r ${renewalWhere}`,...renewalParams);
  const renewalPage=pageFor(renewalTotal,pagination(options.renewalPage,7).page,7);
  const renewals=await storage.all(`SELECT r.id,r.member_id,r.status,r.created_at,r.resolved_at,
    m.display_name,m.broker,m.portfolio_last4,a.display_name AS resolved_by_name
    FROM renewal_requests r JOIN members m ON m.id=r.member_id LEFT JOIN members a ON a.id=r.resolved_by
    ${renewalWhere} ORDER BY r.created_at DESC,r.id DESC LIMIT 7 OFFSET ?`,...renewalParams,(renewalPage-1)*7);
  const pending=await storage.first("SELECT COUNT(*) AS n FROM renewal_requests WHERE status='pending'");
  const availableCodes=await storage.first("SELECT COUNT(*) AS n FROM monthly_codes WHERE redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>?",now);
  const estimatedMrrThb=(Number(summary?.stripeProCount)||0)*399+(Number(summary?.stripeStarterCount)||0)*159;
  return {members,summary:{...summary,estimatedMrrThb,
    stripeGrossRevenueThb:Math.round(Number(stripeStats?.totalSatang||0))/100,
    stripeMonthRevenueThb:Math.round(Number(stripeStats?.monthSatang||0))/100,
    stripePaidInvoicesCount:Number(stripeStats?.paidInvoicesCount||0),
    stripePayingCustomersCount:Number(stripeStats?.payingCustomersCount||0),
    pendingRenewals:pending.n,availableCodesCount:availableCodes.n,currentMonth},
    total,page,pageSize,query,filter,sort,renewals,renewalTotal,renewalPage,renewalPageSize:7,renewalState,updatedAt:new Date().toISOString()};
}

export async function adminAudit(admin,{memberId=null,page=1}={}){
  requireAdmin(admin);
  const condition=memberId?'WHERE e.member_id=?':'',params=memberId?[memberId]:[];
  const ledger=`WITH ledger AS (
    SELECT e.id,e.member_id,e.actor_id,e.event_type,e.created_at,e.details,NULL AS amount,NULL AS balance_after,NULL AS note
      FROM membership_events e ${condition}
    UNION ALL SELECT e.id,e.member_id,e.actor_id,e.reason AS event_type,e.created_at,NULL AS details,e.amount,e.balance_after,g.note
      FROM ai_credit_events e LEFT JOIN admin_credit_grants g ON e.id='admin-grant:'||g.id ${condition}
  )`;
  const bindings=[...params,...params],{total}=await storage.first(`${ledger} SELECT COUNT(*) AS total FROM ledger`,...bindings);
  const safePage=pageFor(total,pagination(page,15).page,15);
  const events=await storage.all(`${ledger} SELECT l.*,m.display_name AS member_name,a.display_name AS actor_name
    FROM ledger l JOIN members m ON m.id=l.member_id LEFT JOIN members a ON a.id=l.actor_id
    ORDER BY l.created_at DESC,l.id DESC LIMIT 15 OFFSET ?`,...bindings,(safePage-1)*15);
  return {events,total,page:safePage,pageSize:15};
}

export async function adminMemberDetail(admin,id){
  requireAdmin(admin);
  const today=bangkokDay(),currentMonth=today.slice(0,7);
  const mode=activeStripeMode();
  const subModeClause=mode?'bs.mode=?':'1=1';
  const payModeClause=mode?'bp.mode=?':'1=1';
  const modeArgs=mode?[mode]:[];
  const row=await storage.first(`SELECT ${fields},COALESCE(c.balance,0) AS ai_credits,
    (SELECT bs.status FROM billing_subscriptions bs WHERE bs.member_id=m.id AND ${subModeClause} ORDER BY bs.paid_until DESC,bs.updated_at DESC LIMIT 1) AS stripe_status,
    (SELECT bs.cancel_at_period_end FROM billing_subscriptions bs WHERE bs.member_id=m.id AND ${subModeClause} ORDER BY bs.paid_until DESC,bs.updated_at DESC LIMIT 1) AS stripe_cancel_at_period_end,
    (SELECT bs.paid_until FROM billing_subscriptions bs WHERE bs.member_id=m.id AND ${subModeClause} ORDER BY bs.paid_until DESC,bs.updated_at DESC LIMIT 1) AS stripe_paid_until,
    COALESCE((SELECT SUM(bp.amount_paid_satang) FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause}),0) AS stripe_total_paid_satang,
    (SELECT COUNT(*) FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause}) AS stripe_payment_count,
    (SELECT MAX(bp.paid_at) FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause}) AS stripe_last_paid_at,
    (SELECT bp.interval FROM billing_payments bp WHERE bp.member_id=m.id AND bp.status='paid' AND ${payModeClause} ORDER BY bp.paid_at DESC LIMIT 1) AS stripe_last_interval,
    m.referred_at,
    tg.status AS tg_status,tg.telegram_user_id,tg.telegram_username,tg.joined_at AS tg_joined_at,tg.kicked_at AS tg_kicked_at,tg.kick_reason AS tg_kick_reason,
    (SELECT COUNT(*) FROM ai_questions aq WHERE aq.member_id=m.id AND aq.day_key=? AND aq.charge_type='free') AS ai_used_today
    FROM members m
    LEFT JOIN ai_credit_accounts c ON c.member_id=m.id
    LEFT JOIN telegram_vip_members tg ON tg.member_id=m.id
    WHERE m.id=?`,...modeArgs,...modeArgs,...modeArgs,...modeArgs,...modeArgs,...modeArgs,...modeArgs,today,id);
  if(!row)throw new Error('REQUEST_UNAVAILABLE');
  const [audit,codes,quota,workspace,customerRow,subRow,paymentRows,affCommRows,referrerRow]=await Promise.all([
    adminAudit(admin,{memberId:id}),
    storage.all(`SELECT code_hash AS id,grant_type,duration_days,min_volume_thb,note,created_at,expires_at,redeemed_at,revoked_at
      FROM monthly_codes WHERE member_id=? ORDER BY created_at DESC LIMIT 20`,id),
    aiQuota(row),
    storage.first(`SELECT
      (SELECT COUNT(*) FROM customer_favorites WHERE member_id=?) AS favorites,
      (SELECT COUNT(*) FROM customer_holdings WHERE member_id=?) AS holdings,
      (SELECT COUNT(*) FROM sessions WHERE member_id=? AND expires_at>?) AS sessions`,id,id,id,new Date().toISOString()),
    storage.first(`SELECT customer_id, mode FROM billing_customers WHERE member_id=? ${mode?'AND mode=?':''} LIMIT 1`,id,...modeArgs),
    storage.first(`SELECT subscription_id, mode, plan_id, status, paid_until, cancel_at_period_end, updated_at
      FROM billing_subscriptions WHERE member_id=? ${mode?'AND mode=?':''} ORDER BY paid_until DESC, updated_at DESC LIMIT 1`,id,...modeArgs),
    storage.all(`SELECT invoice_id, subscription_id, mode, plan_id, interval, amount_paid_satang, currency, status, period_start, period_end, paid_at, invoice_number, hosted_invoice_url
      FROM billing_payments WHERE member_id=? ${mode?'AND mode=?':''} ORDER BY paid_at DESC LIMIT 30`,id,...modeArgs),
    storage.all(`SELECT ac.id, ac.referral_code, ac.plan_id, ac.interval, ac.invoice_id, ac.gross_amount_thb, ac.commission_rate_pct, ac.commission_thb, ac.status, ac.paid_at, ac.created_at, pm.display_name AS partner_name
      FROM affiliate_commissions ac
      LEFT JOIN members pm ON pm.id = ac.affiliate_member_id
      WHERE ac.referred_member_id = ?
      ORDER BY ac.created_at DESC LIMIT 20`,id),
    row.referred_by_code
      ?storage.first(`SELECT ap.code, ap.commission_rate_pct, m.display_name AS partner_name
        FROM members rm
        LEFT JOIN affiliate_partners ap ON ap.member_id = rm.referred_by_member_id
        LEFT JOIN members m ON m.id = rm.referred_by_member_id
        WHERE rm.id = ?`,id)
      :Promise.resolve(null),
  ]);
  const member=await withTier(row,currentMonth);
  const now=new Date().toISOString();
  const payments=paymentRows.map(p=>({
    ...p,
    amountThb:Math.round(Number(p.amount_paid_satang||0))/100,
  }));
  return {
    member,
    audit,
    quota,
    workspace,
    billing:{
      mode:mode||customerRow?.mode||subRow?.mode||null,
      customerId:customerRow?.customer_id||null,
      subscription:subRow?{
        subscriptionId:subRow.subscription_id,
        planId:subRow.plan_id,
        status:subRow.status,
        paidUntil:subRow.paid_until,
        cancelAtPeriodEnd:Boolean(subRow.cancel_at_period_end),
        updatedAt:subRow.updated_at,
      }:null,
      totalPaidThb:member.stripeTotalPaidThb,
      paymentCount:member.stripePaymentCount,
      lastPaidAt:member.stripeLastPaidAt,
      payments,
    },
    affiliate:{
      referredByCode:row.referred_by_code||null,
      referredAt:row.referred_at||null,
      partnerName:referrerRow?.partner_name||null,
      commissionRatePct:referrerRow?.commission_rate_pct??null,
      commissions:affCommRows,
    },
    codes:codes.map(code=>({...code,
      status:code.redeemed_at?'redeemed':code.revoked_at?'revoked':code.expires_at<=now?'expired':'available'})),
  };
}

export async function adminStripePayments(admin,options={}){
  requireAdmin(admin);
  const ts=Date.now(),currentMonth=bangkokMonth(ts),now=new Date(ts).toISOString();
  const {start:monthStart,end:monthEnd}=monthBoundsUtc(currentMonth);
  const mode=activeStripeMode();
  const payModeClause=mode?'bp.mode=?':'1=1';
  const modeArgs=mode?[mode]:[];
  const q=queryText(options.q);
  const plan=['pro','starter'].includes(options.plan)?options.plan:'all';
  const interval=['month','year'].includes(options.interval)?options.interval:'all';
  const view=options.view==='customers'?'customers':'invoices';
  const {page:reqPage,pageSize}=pagination(options.page,options.limit||15);

  const summaryRow=await storage.first(`SELECT
    COALESCE(SUM(CASE WHEN bp.status='paid' THEN bp.amount_paid_satang ELSE 0 END),0) AS totalSatang,
    COALESCE(SUM(CASE WHEN bp.status='paid' AND bp.paid_at>=? AND bp.paid_at<? THEN bp.amount_paid_satang ELSE 0 END),0) AS monthSatang,
    COALESCE(SUM(CASE WHEN bp.status='paid' THEN 1 ELSE 0 END),0) AS totalCount,
    COALESCE(SUM(CASE WHEN bp.status='paid' AND bp.paid_at>=? AND bp.paid_at<? THEN 1 ELSE 0 END),0) AS monthCount,
    COUNT(DISTINCT CASE WHEN bp.status='paid' THEN bp.member_id END) AS uniqueCustomers
    FROM billing_payments bp WHERE ${payModeClause}`,monthStart,monthEnd,monthStart,monthEnd,...modeArgs);

  const subRow=await storage.first(`SELECT
    COUNT(*) AS activeSubscriptions,
    COALESCE(SUM(CASE WHEN plan_id='pro' THEN 1 ELSE 0 END),0) AS proActiveCount,
    COALESCE(SUM(CASE WHEN plan_id='starter' THEN 1 ELSE 0 END),0) AS starterActiveCount,
    COALESCE(SUM(CASE WHEN cancel_at_period_end=1 THEN 1 ELSE 0 END),0) AS cancellingCount
    FROM billing_subscriptions WHERE status IN ('active','past_due') AND paid_until>? ${mode?'AND mode=?':''}`,now,...modeArgs);

  const commRow=await storage.first(`SELECT
    COALESCE(SUM(CASE WHEN status<>'cancelled' THEN commission_thb ELSE 0 END),0) AS stripeCommissionTotalThb,
    COALESCE(SUM(CASE WHEN status='pending' THEN commission_thb ELSE 0 END),0) AS stripeCommissionPendingThb
    FROM affiliate_commissions WHERE invoice_id NOT LIKE 'manual_%'`);

  const totalRevenueThb=Math.round(Number(summaryRow?.totalSatang||0))/100;
  const monthRevenueThb=Math.round(Number(summaryRow?.monthSatang||0))/100;
  const uniqueCustomers=Number(summaryRow?.uniqueCustomers||0);
  const summary={
    mode,
    currentMonth,
    totalRevenueThb,
    monthRevenueThb,
    totalCount:Number(summaryRow?.totalCount||0),
    monthCount:Number(summaryRow?.monthCount||0),
    uniqueCustomers,
    avgPaidPerCustomerThb:uniqueCustomers>0?Math.round((totalRevenueThb/uniqueCustomers)*100)/100:0,
    activeSubscriptions:Number(subRow?.activeSubscriptions||0),
    proActiveCount:Number(subRow?.proActiveCount||0),
    starterActiveCount:Number(subRow?.starterActiveCount||0),
    cancellingCount:Number(subRow?.cancellingCount||0),
    stripeCommissionTotalThb:Math.round(Number(commRow?.stripeCommissionTotalThb||0)*100)/100,
    stripeCommissionPendingThb:Math.round(Number(commRow?.stripeCommissionPendingThb||0)*100)/100,
  };

  if(view==='customers'){
    const custWhere=[payModeClause,"bp.status='paid'"];
    const custArgs=[...modeArgs];
    if(plan!=='all'){custWhere.push('bp.plan_id=?');custArgs.push(plan);}
    if(interval!=='all'){custWhere.push('bp.interval=?');custArgs.push(interval);}
    if(q){
      custWhere.push("(m.display_name LIKE ? ESCAPE '\\' OR COALESCE(m.referred_by_code,'') LIKE ? ESCAPE '\\' OR bp.invoice_id LIKE ? ESCAPE '\\')");
      custArgs.push(like(q),like(q),like(q));
    }
    const custClause=`WHERE ${custWhere.join(' AND ')}`;
    const totalRow=await storage.first(`SELECT COUNT(DISTINCT bp.member_id) AS total FROM billing_payments bp JOIN members m ON m.id=bp.member_id ${custClause}`,...custArgs);
    const total=Number(totalRow?.total||0);
    const page=pageFor(total,reqPage,pageSize);
    const rows=await storage.all(`SELECT
      m.id AS member_id,
      m.display_name,
      m.picture_url,
      m.referred_by_code,
      COUNT(bp.invoice_id) AS payment_count,
      SUM(bp.amount_paid_satang) AS total_satang,
      MAX(bp.paid_at) AS last_paid_at,
      (SELECT bp2.plan_id FROM billing_payments bp2 WHERE bp2.member_id=m.id AND bp2.status='paid' ${mode?'AND bp2.mode=?':''} ORDER BY bp2.paid_at DESC LIMIT 1) AS latest_plan_id,
      (SELECT bp2.interval FROM billing_payments bp2 WHERE bp2.member_id=m.id AND bp2.status='paid' ${mode?'AND bp2.mode=?':''} ORDER BY bp2.paid_at DESC LIMIT 1) AS latest_interval,
      (SELECT bs.status FROM billing_subscriptions bs WHERE bs.member_id=m.id ${mode?'AND bs.mode=?':''} ORDER BY bs.paid_until DESC, bs.updated_at DESC LIMIT 1) AS stripe_status,
      (SELECT bs.paid_until FROM billing_subscriptions bs WHERE bs.member_id=m.id ${mode?'AND bs.mode=?':''} ORDER BY bs.paid_until DESC, bs.updated_at DESC LIMIT 1) AS paid_until,
      (SELECT bs.cancel_at_period_end FROM billing_subscriptions bs WHERE bs.member_id=m.id ${mode?'AND bs.mode=?':''} ORDER BY bs.paid_until DESC, bs.updated_at DESC LIMIT 1) AS cancel_at_period_end,
      COALESCE((SELECT SUM(ac.commission_thb) FROM affiliate_commissions ac WHERE ac.referred_member_id=m.id AND ac.status<>'cancelled'),0) AS commission_generated_thb
      FROM billing_payments bp
      JOIN members m ON m.id=bp.member_id
      ${custClause}
      GROUP BY m.id
      ORDER BY total_satang DESC, last_paid_at DESC
      LIMIT ? OFFSET ?`,...modeArgs,...modeArgs,...modeArgs,...modeArgs,...modeArgs,...custArgs,pageSize,(page-1)*pageSize);
    return {
      view,
      summary,
      customers:rows.map(r=>({
        memberId:r.member_id,
        displayName:r.display_name,
        pictureUrl:r.picture_url||null,
        referredByCode:r.referred_by_code||null,
        paymentCount:Number(r.payment_count||0),
        totalPaidThb:Math.round(Number(r.total_satang||0))/100,
        lastPaidAt:r.last_paid_at,
        planId:r.latest_plan_id||null,
        interval:r.latest_interval||'month',
        stripeStatus:r.stripe_status||null,
        paidUntil:r.paid_until||null,
        cancelAtPeriodEnd:Boolean(r.cancel_at_period_end),
        commissionGeneratedThb:Math.round(Number(r.commission_generated_thb||0)*100)/100,
      })),
      payments:[],
      total,page,pageSize,
    };
  }

  const invWhere=[payModeClause];
  const invArgs=[...modeArgs];
  if(plan!=='all'){invWhere.push('bp.plan_id=?');invArgs.push(plan);}
  if(interval!=='all'){invWhere.push('bp.interval=?');invArgs.push(interval);}
  if(q){
    invWhere.push("(m.display_name LIKE ? ESCAPE '\\' OR bp.invoice_id LIKE ? ESCAPE '\\' OR COALESCE(bp.invoice_number,'') LIKE ? ESCAPE '\\' OR COALESCE(ac.referral_code,'') LIKE ? ESCAPE '\\')");
    invArgs.push(like(q),like(q),like(q),like(q));
  }
  const invClause=`WHERE ${invWhere.join(' AND ')}`;
  const totalRow=await storage.first(`SELECT COUNT(*) AS total
    FROM billing_payments bp
    JOIN members m ON m.id=bp.member_id
    LEFT JOIN affiliate_commissions ac ON ac.invoice_id=bp.invoice_id
    ${invClause}`,...invArgs);
  const total=Number(totalRow?.total||0);
  const page=pageFor(total,reqPage,pageSize);
  const rows=await storage.all(`SELECT bp.*,
    m.display_name,m.picture_url,m.referred_by_code,
    ac.id AS affiliate_commission_id,ac.referral_code AS aff_code,ac.commission_thb,ac.status AS affiliate_status,
    pm.display_name AS affiliate_partner_name
    FROM billing_payments bp
    JOIN members m ON m.id=bp.member_id
    LEFT JOIN affiliate_commissions ac ON ac.invoice_id=bp.invoice_id
    LEFT JOIN members pm ON pm.id=ac.affiliate_member_id
    ${invClause}
    ORDER BY bp.paid_at DESC, bp.created_at DESC
    LIMIT ? OFFSET ?`,...invArgs,pageSize,(page-1)*pageSize);

  return {
    view,
    summary,
    customers:[],
    payments:rows.map(r=>({
      invoiceId:r.invoice_id,
      invoiceNumber:r.invoice_number||null,
      hostedInvoiceUrl:r.hosted_invoice_url||null,
      memberId:r.member_id,
      displayName:r.display_name,
      pictureUrl:r.picture_url||null,
      planId:r.plan_id,
      interval:r.interval,
      amountThb:Math.round(Number(r.amount_paid_satang||0))/100,
      currency:r.currency,
      status:r.status,
      periodStart:r.period_start,
      periodEnd:r.period_end,
      paidAt:r.paid_at,
      referralCode:r.aff_code||r.referred_by_code||null,
      affiliatePartnerName:r.affiliate_partner_name||null,
      affiliateCommissionThb:r.commission_thb!==null&&r.commission_thb!==undefined?Number(r.commission_thb):null,
      affiliateStatus:r.affiliate_status||null,
    })),
    total,page,pageSize,
  };
}
