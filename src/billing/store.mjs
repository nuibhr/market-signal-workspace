import {randomUUID,createHash} from 'node:crypto';
import {storage,operation as op} from '../storage/database.mjs';
import {MEMBERSHIP_PLANS,configuredPlans,stripeMode,validAnnualPrice,validMonthlyPrice,validPlanPrice} from './plans.mjs';
import {stripeClient,billingOrigin,stripeRedirect} from './client.mjs';
import {demoEnabled,isDemoIdentity} from '../membership/demo-policy.mjs';
const idOf=v=>typeof v==='string'?v:v?.id;
export async function withBilling(member){
  if(!member)return null;
  if(isDemoIdentity(member)){
    const access=demoEnabled()?await storage.first('SELECT role,expires_at FROM demo_access WHERE member_id=? AND expires_at>?',member.id,new Date().toISOString()):null;
    return {...member,billing:null,demo:access?{role:access.role,expiresAt:access.expires_at}:null};
  }
  let mode;try{mode=stripeMode();}catch{return {...member,billing:null};}
  const rows=await storage.all('SELECT * FROM billing_subscriptions WHERE member_id=? AND mode=? ORDER BY paid_until DESC',member.id,mode);
  const now=Date.now();
  const billing=rows.find(r=>['active','past_due'].includes(r.status)&&Date.parse(r.paid_until)>now)??rows[0]??null;
  return {...member,billing};
}
export async function billingSummary(member){
  let mode;try{mode=stripeMode();}catch{return {configured:false,mode:null,subscription:null,hasCustomer:false};}
  const b=member?.billing;
  let configured=false;try{configured=Boolean(configuredPlans().length===MEMBERSHIP_PLANS.length&&process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')&&process.env.APP_ORIGIN);}catch{}
  return {configured,mode,
    hasCustomer:Boolean(member&&await storage.first('SELECT customer_id FROM billing_customers WHERE member_id=? AND mode=?',member.id,mode)),
    subscription:b?{planId:b.plan_id,status:b.status,paidUntil:b.paid_until,cancelAtPeriodEnd:Boolean(b.cancel_at_period_end),isPromptPayPass:Boolean(b.subscription_id?.startsWith('pp_'))}:null};
}
export async function listPlans({stripe=stripeClient()}={}){
  const mode=stripeMode(),plans=configuredPlans();
  if(plans.length!==MEMBERSHIP_PLANS.length||!process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_'))throw Error('STRIPE_NOT_CONFIGURED');
  billingOrigin();
  return Promise.all(plans.map(async plan=>{
    const price=await stripe.prices.retrieve(plan.priceId);
    if(!validMonthlyPrice(price,plan,mode))throw Error('INVALID_STRIPE_PRICE');
    let annualPriceReady=false,annualAmount=plan.annualBaht*100;
    if(plan.annualPriceId){
      const annualPrice=await stripe.prices.retrieve(plan.annualPriceId);
      if(!validAnnualPrice(annualPrice,plan,mode))throw Error('INVALID_STRIPE_PRICE');
      annualAmount=annualPrice.unit_amount;
      annualPriceReady=true;
    }
    return {id:plan.id,name:plan.name,amount:price.unit_amount,annualAmount,annualPriceReady,currency:'thb',interval:'month',aiDailyLimit:plan.aiDailyLimit,dailyScanSymbols:plan.dailyScanSymbols,markets:plan.markets,features:plan.features,ready:true};
  }));
}
export async function ensureCustomer(member,stripe,mode){
  let row=await storage.first('SELECT customer_id FROM billing_customers WHERE member_id=? AND mode=?',member.id,mode);
  if(row)return row.customer_id;
  const key=createHash('sha256').update(`${mode}:${member.id}`).digest('hex');
  const customer=await stripe.customers.create({metadata:{member_id:member.id}},{idempotencyKey:`nugaom-customer-${key}`});
  await storage.run('INSERT OR IGNORE INTO billing_customers(member_id,mode,customer_id) VALUES(?,?,?)',member.id,mode,customer.id);
  row=await storage.first('SELECT customer_id FROM billing_customers WHERE member_id=? AND mode=?',member.id,mode);
  return row.customer_id;
}
export async function checkout(member,planId,{stripe=stripeClient(),now=Math.floor(Date.now()/1000),interval='month',method='card'}={}){
  if(!member)throw Error('LOGIN_REQUIRED');
  if(isDemoIdentity(member)&&(!member.demo||stripeMode()!=='test'))throw Error('DEMO_BILLING_TEST_ONLY');
  if(!['month','year'].includes(interval))throw Error('INVALID_PLAN');
  if(!['card','promptpay'].includes(method))throw Error('INVALID_PLAN');
  const plan=configuredPlans().find(p=>p.id===planId);
  if(!plan)throw Error('INVALID_PLAN');
  const targetPriceId=interval==='year'?plan.annualPriceId:plan.priceId;
  if(method==='card'&&!targetPriceId)throw Error('INVALID_PLAN');
  const isPromptPay=method==='promptpay';
  const expectedAmountSatang=(interval==='year'?plan.annualBaht:plan.monthlyBaht)*100;
  const passDays=interval==='year'?365:30;
  const checkoutPlanKey=isPromptPay?`${plan.id}:${interval}:promptpay`:interval==='year'?`${plan.id}:year`:plan.id;
  await listPlans({stripe});
  const mode=stripeMode(),customer=await ensureCustomer(member,stripe,mode);
  const subscriptions=await stripe.subscriptions.list({customer,status:'all',limit:100});
  if(subscriptions.has_more||subscriptions.data.some(s=>!['canceled','incomplete_expired'].includes(s.status)))throw Error('SUBSCRIPTION_EXISTS');
  let attempt=await storage.first(`INSERT INTO billing_checkouts(member_id,mode,plan_id,request_key,expires_at,lease_until) VALUES(?,?,?,?,?,?)
    ON CONFLICT(member_id,mode) DO UPDATE SET plan_id=excluded.plan_id,request_key=excluded.request_key,session_id=NULL,url=NULL,expires_at=excluded.expires_at,lease_until=excluded.lease_until
    WHERE billing_checkouts.expires_at<=? RETURNING *`,member.id,mode,checkoutPlanKey,randomUUID(),now+1800,now+30,now);
  if(!attempt){
    const previous=await storage.first('SELECT * FROM billing_checkouts WHERE member_id=? AND mode=?',member.id,mode);
    if(previous&&previous.plan_id!==checkoutPlanKey){
      if(!previous.session_id&&previous.lease_until>now)throw Error('CHECKOUT_PENDING');
      if(previous.session_id&&typeof stripe.checkout?.sessions?.expire==='function'){
        try{await stripe.checkout.sessions.expire(previous.session_id);}catch(err){
          const msg=String(err?.message||'');
          if(!/expired|complete|already|not open|no such checkout/i.test(msg)&&err?.statusCode!==400&&err?.statusCode!==404)throw Error('CHECKOUT_ALREADY_OPEN');
        }
      }
      attempt=await storage.first(`UPDATE billing_checkouts SET plan_id=?,request_key=?,session_id=NULL,url=NULL,expires_at=?,lease_until=? WHERE member_id=? AND mode=? AND request_key=? RETURNING *`,
        checkoutPlanKey,randomUUID(),now+1800,now+30,member.id,mode,previous.request_key);
      if(!attempt)throw Error('CHECKOUT_PENDING');
    }else{
      if(previous?.session_id)return {url:stripeRedirect(previous.url)};
      attempt=await storage.first('UPDATE billing_checkouts SET lease_until=? WHERE member_id=? AND mode=? AND lease_until<=? AND session_id IS NULL RETURNING *',now+30,member.id,mode,now);
      if(!attempt)throw Error('CHECKOUT_PENDING');
    }
  }
  try{
    const origin=billingOrigin();
    // Derive the label from the persisted attempt so idempotent retries keep identical parameters.
    const suffix=Array.from(createHash('sha256').update(attempt.request_key).digest().subarray(0,8),value=>String.fromCharCode(97+value%26)).join('');
    const sessionParams=isPromptPay
      ? {
          customer,
          mode:'payment',
          allowed_payment_method_types:['promptpay'],
          adaptive_pricing:{enabled:false},
          line_items:[{
            quantity:1,
            price_data:{
              currency:'thb',
              unit_amount:expectedAmountSatang,
              product_data:{
                name:`Nugaom AI Pick — ${plan.displayName||plan.name} (${interval==='year'?'1 ปี · 365 วัน':'30 วัน'} · QR PromptPay)`,
                description:interval==='year'
                  ?'สแกน QR PromptPay จ่ายครั้งเดียว ใช้งานเต็มสิทธิ์ 365 วัน (ไม่ตัดเงินอัตโนมัติ)'
                  :'สแกน QR PromptPay จ่ายครั้งเดียว ใช้งานเต็มสิทธิ์ 30 วัน (ไม่ตัดเงินอัตโนมัติ)',
              },
            },
          }],
          integration_identifier:`nugaom-promptpay-${suffix}`,
          client_reference_id:member.id,
          metadata:{
            kind:'promptpay_membership_v1',
            member_id:member.id,
            plan_id:plan.id,
            interval,
            days:String(passDays),
            amount:String(expectedAmountSatang),
          },
          success_url:`${origin}/account?billing=success`,
          cancel_url:`${origin}/account?billing=cancelled`,
          expires_at:attempt.expires_at,
        }
      : {
          customer,
          mode:'subscription',
          line_items:[{price:targetPriceId,quantity:1}],
          integration_identifier:`nugaom-membership-${suffix}`,
          client_reference_id:member.id,
          subscription_data:{metadata:{member_id:member.id,plan_id:plan.id,interval}},
          success_url:`${origin}/account?billing=success`,
          cancel_url:`${origin}/account?billing=cancelled`,
          expires_at:attempt.expires_at,
        };
    const session=await stripe.checkout.sessions.create(sessionParams,{idempotencyKey:`nugaom-checkout-${attempt.request_key}`});
    const url=stripeRedirect(session.url);
    await storage.run('UPDATE billing_checkouts SET session_id=?,url=?,lease_until=0 WHERE member_id=? AND mode=? AND request_key=?',session.id,url,member.id,mode,attempt.request_key);
    return {url};
  }catch(error){await storage.run('UPDATE billing_checkouts SET lease_until=0 WHERE member_id=? AND mode=? AND request_key=?',member.id,mode,attempt.request_key);throw error;}
}
export async function portal(member,{stripe=stripeClient()}={}){
  if(!member)throw Error('LOGIN_REQUIRED');
  if(isDemoIdentity(member)&&(!member.demo||stripeMode()!=='test'))throw Error('DEMO_BILLING_TEST_ONLY');
  const configuration=process.env.STRIPE_PORTAL_CONFIGURATION_ID?.trim();
  if(configuration&&!/^bpc_[A-Za-z0-9]+$/.test(configuration))throw Error('INVALID_BILLING_CONFIG');
  const row=await storage.first('SELECT customer_id FROM billing_customers WHERE member_id=? AND mode=?',member.id,stripeMode());
  if(!row)throw Error('BILLING_CUSTOMER_REQUIRED');
  const session=await stripe.billingPortal.sessions.create({customer:row.customer_id,return_url:`${billingOrigin()}/account`,...(configuration?{configuration}:{})});
  return {url:stripeRedirect(session.url)};
}
function resolvePaidInvoiceRecord({event,object,sub,plan,item,invoice,verified,mode}){
  const candidate=event.type==='invoice.paid'&&object?.id?object:verified&&invoice?.status==='paid'&&invoice?.id?invoice:null;
  if(!candidate||candidate.status!=='paid'||typeof candidate.id!=='string'||!candidate.id)return null;
  if(candidate.customer&&idOf(candidate.customer)!==idOf(sub.customer))return null;
  const plans=configuredPlans();
  const lines=candidate.lines?.data?.length?candidate.lines.data:invoice?.lines?.data??[];
  let matchedPlan=verified?plan:null;
  let matchedPrice=verified?item?.price:null;
  let matchedLine=lines.find(l=>matchedPlan&&[matchedPlan.priceId,matchedPlan.annualPriceId].filter(Boolean).includes(idOf(l.pricing?.price_details?.price??l.price)))??lines[0]??null;
  if(!matchedPlan&&lines.length){
    for(const line of lines){
      const rawPrice=line.pricing?.price_details?.price??line.price;
      const priceId=idOf(rawPrice);
      const found=plans.find(p=>p.priceId===priceId||(p.annualPriceId&&p.annualPriceId===priceId));
      if(found&&rawPrice&&typeof rawPrice==='object'&&validPlanPrice(rawPrice,found,mode)){
        matchedPlan=found;
        matchedPrice=rawPrice;
        matchedLine=line;
        break;
      }
    }
  }
  if(!matchedPlan||!matchedPrice)return null;
  const amountPaidSatang=Number.isSafeInteger(candidate.amount_paid)&&candidate.amount_paid>=0
    ?candidate.amount_paid
    :Number.isSafeInteger(matchedPrice.unit_amount)&&matchedPrice.unit_amount>=0?matchedPrice.unit_amount:0;
  const interval=matchedPrice?.recurring?.interval==='year'?'year':'month';
  const paidEpoch=Number.isFinite(candidate.status_transitions?.paid_at)?candidate.status_transitions.paid_at
    :Number.isFinite(candidate.created)?candidate.created:event.created;
  const startEpoch=Number.isFinite(matchedLine?.period?.start)?matchedLine.period.start:item?.current_period_start;
  const endEpoch=Number.isFinite(matchedLine?.period?.end)?matchedLine.period.end:item?.current_period_end??sub.current_period_end;
  const hostedUrl=typeof candidate.hosted_invoice_url==='string'&&/^https:\/\/[a-z0-9.-]+/i.test(candidate.hosted_invoice_url)
    ?candidate.hosted_invoice_url.slice(0,500):null;
  return {
    invoiceId:candidate.id,
    planId:matchedPlan.id,
    interval,
    amountPaidSatang,
    currency:String(candidate.currency||matchedPrice.currency||'thb').toLowerCase().slice(0,10),
    periodStart:Number.isFinite(startEpoch)?new Date(startEpoch*1000).toISOString():null,
    periodEnd:Number.isFinite(endEpoch)?new Date(endEpoch*1000).toISOString():null,
    paidAt:new Date(paidEpoch*1000).toISOString(),
    invoiceNumber:typeof candidate.number==='string'?candidate.number.slice(0,64):null,
    hostedInvoiceUrl:hostedUrl,
  };
}
export async function applyStripeEvent(event,{stripe=stripeClient()}={}){
  const mode=stripeMode();
  if(typeof event.id!=='string'||!/^evt_/.test(event.id)||!Number.isInteger(event.created)||event.livemode!==(mode==='live'))throw Error('INVALID_STRIPE_EVENT');
  if(await storage.first('SELECT event_id FROM billing_events WHERE event_id=?',event.id))return {duplicate:true};
  const object=event.data?.object;
  let id;
  if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed'].includes(event.type))id=object?.id;
  else if(['invoice.paid','invoice.payment_failed'].includes(event.type))id=idOf(object?.parent?.subscription_details?.subscription??object?.subscription);
  else if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)&&object?.mode==='subscription')id=idOf(object.subscription);
  if(!id)return {ignored:true};
  // Read current Stripe state so delayed events cannot restore an obsolete subscription snapshot.
  const sub=await stripe.subscriptions.retrieve(id,{expand:['latest_invoice']});
  if(sub.livemode!==(mode==='live'))throw Error('INVALID_STRIPE_EVENT');
  const owner=await storage.first('SELECT member_id FROM billing_customers WHERE customer_id=? AND mode=?',idOf(sub.customer),mode);
  if(!owner)return {ignored:true};
  const previous=await storage.first('SELECT * FROM billing_subscriptions WHERE subscription_id=?',sub.id);
  if(previous&&previous.member_id!==owner.member_id)throw Error('INVALID_STRIPE_EVENT');
  const items=sub.items?.data??[],item=items.length===1?items[0]:null;
  const itemPriceId=idOf(item?.price);
  const plan=configuredPlans().find(p=>p.priceId===itemPriceId||(p.annualPriceId&&p.annualPriceId===itemPriceId));
  const expectedPriceIds=plan?[plan.priceId,plan.annualPriceId].filter(Boolean):[];
  const invoice=sub.latest_invoice;
  const periodEnd=item?.current_period_end??sub.current_period_end;
  const invoiceMatches=plan&&invoice?.lines?.data?.some(line=>expectedPriceIds.includes(idOf(line.pricing?.price_details?.price??line.price))&&Number.isFinite(line.period?.end)&&line.period.end>=periodEnd);
  const verified=invoiceMatches&&plan&&item.quantity===1&&validPlanPrice(item.price,plan,mode)&&sub.status==='active'&&invoice?.status==='paid'&&Number.isFinite(periodEnd)&&periodEnd*1000>Date.now();
  let planId=verified?plan.id:previous?.plan_id??null,paidUntil=verified?new Date(periodEnd*1000).toISOString():previous?.paid_until??null;
  if(!plan||!['active','past_due'].includes(sub.status)){planId=null;paidUntil=null;}
  const paidRecord=resolvePaidInvoiceRecord({event,object,sub,plan,item,invoice,verified,mode});
  const mutation=randomUUID(),now=new Date().toISOString();
  const queries=[
    op('INSERT OR IGNORE INTO billing_events(event_id,mode,event_created,mutation_token,received_at) VALUES(?,?,?,?,?)',event.id,mode,event.created,mutation,now),
    op(`INSERT INTO billing_subscriptions(subscription_id,member_id,mode,plan_id,status,paid_until,cancel_at_period_end,last_event_created,updated_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)
      ON CONFLICT(subscription_id) DO UPDATE SET plan_id=excluded.plan_id,status=excluded.status,paid_until=excluded.paid_until,cancel_at_period_end=excluded.cancel_at_period_end,last_event_created=excluded.last_event_created,updated_at=excluded.updated_at
      WHERE billing_subscriptions.last_event_created<=excluded.last_event_created`,sub.id,owner.member_id,mode,planId,sub.status,paidUntil,sub.cancel_at_period_end?1:0,event.created,now,event.id,mutation),
  ];
  if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)&&object?.id)queries.push(op('UPDATE billing_checkouts SET expires_at=0 WHERE member_id=? AND mode=? AND session_id=? AND EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)',owner.member_id,mode,object.id,event.id,mutation));
  if(paidRecord){
    queries.push(op(`INSERT INTO billing_payments(invoice_id,member_id,mode,subscription_id,customer_id,plan_id,interval,amount_paid_satang,currency,status,period_start,period_end,paid_at,invoice_number,hosted_invoice_url,stripe_event_id,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,'paid',?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)
      ON CONFLICT(invoice_id) DO NOTHING`,
      paidRecord.invoiceId,owner.member_id,mode,sub.id,idOf(sub.customer),paidRecord.planId,paidRecord.interval,
      paidRecord.amountPaidSatang,paidRecord.currency,paidRecord.periodStart,paidRecord.periodEnd,paidRecord.paidAt,
      paidRecord.invoiceNumber,paidRecord.hostedInvoiceUrl,event.id,now,event.id,mutation));
  }
  const result=await storage.batch(queries);
  const processed=Boolean(result[1].changes);
  if(paidRecord&&paidRecord.amountPaidSatang>0){
    let affiliateResult=null;
    try{
      const {recordStripeAffiliateCommission}=await import('../membership/affiliates.mjs');
      affiliateResult=await recordStripeAffiliateCommission({
        memberId:owner.member_id,
        planId:paidRecord.planId,
        interval:paidRecord.interval,
        invoiceId:paidRecord.invoiceId,
        eventId:event.id,
        grossAmountSatang:paidRecord.amountPaidSatang,
      });
    }catch(error){console.error('[Stripe Affiliate Error]',error);}
    if(processed){
      try{
        const memberRow=await storage.first('SELECT display_name, referred_by_code FROM members WHERE id=?',owner.member_id);
        const {notifyStaffPaymentCompleted}=await import('../notifications/broadcaster.mjs');
        await notifyStaffPaymentCompleted({
          memberId:owner.member_id,
          displayName:memberRow?.display_name||'',
          planId:paidRecord.planId,
          interval:paidRecord.interval,
          amountPaidSatang:paidRecord.amountPaidSatang,
          currency:paidRecord.currency,
          invoiceNumber:paidRecord.invoiceNumber,
          invoiceId:paidRecord.invoiceId,
          affiliateCode:affiliateResult?.referralCode||memberRow?.referred_by_code||'',
          commissionSatang:Math.round(Number(affiliateResult?.commissionThb||0)*100),
          paidUntil,
        });
      }catch{}
    }
  }
  if(processed&&(!plan||!['active','past_due'].includes(sub.status))){
    try{
      const {kickMemberFromVipIfExpired}=await import('../notifications/vip-access.mjs');
      await kickMemberFromVipIfExpired(owner.member_id,{reason:`STRIPE_${String(sub.status||'EXPIRED').toUpperCase()}`});
    }catch{}
  }
  return {processed};
}

const PROMPTPAY_EVENTS=new Set(['checkout.session.completed','checkout.session.async_payment_succeeded']);

export function isPromptPayMembershipEvent(event){
  const session=event?.data?.object;
  return PROMPTPAY_EVENTS.has(event?.type)&&session?.mode==='payment'&&session?.metadata?.kind==='promptpay_membership_v1';
}

export async function fulfillPromptPayMembership(event,{stripe=stripeClient()}={}){
  const mode=stripeMode();
  const eventSessionId=event?.data?.object?.id;
  if(typeof event?.id!=='string'||!/^evt_/.test(event.id)||!Number.isInteger(event.created)||event.livemode!==(mode==='live')||!/^cs_[A-Za-z0-9_]+$/.test(eventSessionId||'')){
    throw Error('INVALID_STRIPE_EVENT');
  }
  if(await storage.first('SELECT event_id FROM billing_events WHERE event_id=?',event.id))return {duplicate:true};

  const session=await stripe.checkout.sessions.retrieve(eventSessionId);
  if(session.id!==eventSessionId||session.livemode!==event.livemode||session.mode!=='payment'||session.metadata?.kind!=='promptpay_membership_v1'){
    throw Error('INVALID_STRIPE_EVENT');
  }
  if(session.payment_status!=='paid')return {ignored:true};

  const planId=session.metadata?.plan_id;
  const interval=session.metadata?.interval==='year'?'year':'month';
  const plan=configuredPlans().find(p=>p.id===planId);
  if(!plan)throw Error('INVALID_STRIPE_EVENT');

  const expectedAmount=(interval==='year'?plan.annualBaht:plan.monthlyBaht)*100;
  const days=interval==='year'?365:30;
  const paymentIntent=idOf(session.payment_intent);
  if(session.status!=='complete'||!/^pi_[A-Za-z0-9_]+$/.test(paymentIntent||'')||session.currency!=='thb'||session.amount_total!==expectedAmount){
    throw Error('INVALID_STRIPE_EVENT');
  }

  const customerId=idOf(session.customer);
  const owner=await storage.first('SELECT member_id FROM billing_customers WHERE customer_id=? AND mode=?',customerId||'',mode);
  if(!owner||(session.client_reference_id&&owner.member_id!==session.client_reference_id))return {ignored:true};

  const nowMs=Date.now();
  const nowIso=new Date(nowMs).toISOString();
  const existingSub=await storage.first(
    `SELECT paid_until FROM billing_subscriptions WHERE member_id=? AND mode=? AND status IN ('active','past_due') AND paid_until>? ORDER BY paid_until DESC LIMIT 1`,
    owner.member_id,mode,nowIso
  );
  const baseMs=existingSub?.paid_until&&Date.parse(existingSub.paid_until)>nowMs?Date.parse(existingSub.paid_until):nowMs;
  const periodStart=new Date(baseMs).toISOString();
  const periodEnd=new Date(baseMs+days*86400_000).toISOString();
  const syntheticSubId=`pp_${paymentIntent}`;
  const invoiceNumber=`PP-${paymentIntent.slice(-8).toUpperCase()}`;
  const mutation=randomUUID();

  const result=await storage.batch([
    op('INSERT OR IGNORE INTO billing_events(event_id,mode,event_created,mutation_token,received_at) VALUES(?,?,?,?,?)',event.id,mode,event.created,mutation,nowIso),
    op(`INSERT INTO billing_subscriptions(subscription_id,member_id,mode,plan_id,status,paid_until,cancel_at_period_end,last_event_created,updated_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)
      ON CONFLICT(subscription_id) DO UPDATE SET plan_id=excluded.plan_id,status=excluded.status,paid_until=excluded.paid_until,cancel_at_period_end=1,last_event_created=excluded.last_event_created,updated_at=excluded.updated_at`,
      syntheticSubId,owner.member_id,mode,plan.id,'active',periodEnd,1,event.created,nowIso,event.id,mutation),
    op('UPDATE billing_checkouts SET expires_at=0 WHERE member_id=? AND mode=? AND session_id=? AND EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)',
      owner.member_id,mode,session.id,event.id,mutation),
    op(`INSERT INTO billing_payments(invoice_id,member_id,mode,subscription_id,customer_id,plan_id,interval,amount_paid_satang,currency,status,period_start,period_end,paid_at,invoice_number,hosted_invoice_url,stripe_event_id,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,'paid',?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)
      ON CONFLICT(invoice_id) DO NOTHING`,
      paymentIntent,owner.member_id,mode,syntheticSubId,customerId,plan.id,interval,expectedAmount,'thb',periodStart,periodEnd,nowIso,invoiceNumber,null,event.id,nowIso,event.id,mutation),
  ]);

  const processed=Boolean(result[1].changes);
  if(processed){
    let affiliateResult=null;
    try{
      const {recordStripeAffiliateCommission}=await import('../membership/affiliates.mjs');
      affiliateResult=await recordStripeAffiliateCommission({
        memberId:owner.member_id,
        planId:plan.id,
        interval,
        invoiceId:paymentIntent,
        eventId:event.id,
        grossAmountSatang:expectedAmount,
      });
    }catch(error){console.error('[PromptPay Affiliate Error]',error);}
    try{
      const memberRow=await storage.first('SELECT display_name, referred_by_code FROM members WHERE id=?',owner.member_id);
      const {notifyStaffPaymentCompleted}=await import('../notifications/broadcaster.mjs');
      await notifyStaffPaymentCompleted({
        memberId:owner.member_id,
        displayName:memberRow?.display_name||'',
        planId:plan.id,
        interval,
        amountPaidSatang:expectedAmount,
        currency:'thb',
        invoiceNumber,
        invoiceId:paymentIntent,
        affiliateCode:affiliateResult?.referralCode||memberRow?.referred_by_code||'',
        commissionSatang:Math.round(Number(affiliateResult?.commissionThb||0)*100),
        paidUntil:periodEnd,
      });
    }catch{}
  }
  return {processed,method:'promptpay',paidUntil:periodEnd};
}

export function isRefundEvent(event){
  return event?.type==='charge.refunded'&&event?.data?.object?.object==='charge';
}

export async function applyStripeRefundEvent(event){
  const mode=stripeMode();
  const charge=event?.data?.object;
  if(typeof event?.id!=='string'||!/^evt_/.test(event.id)||!Number.isInteger(event.created)||event.livemode!==(mode==='live')||!charge){
    throw Error('INVALID_STRIPE_EVENT');
  }
  if(await storage.first('SELECT event_id FROM billing_events WHERE event_id=?',event.id))return {duplicate:true};

  const fullRefund=Boolean(charge.refunded||(Number(charge.amount_refunded||0)>0&&Number(charge.amount_refunded)>=Number(charge.amount||0)));
  const invoiceId=idOf(charge.invoice);
  const paymentIntent=idOf(charge.payment_intent);
  const targetKey=invoiceId||paymentIntent||'';
  if(!targetKey)return {ignored:true};

  const paymentRow=await storage.first(
    'SELECT invoice_id, member_id, subscription_id FROM billing_payments WHERE mode=? AND (invoice_id=? OR invoice_id=?) LIMIT 1',
    mode,invoiceId||'',paymentIntent||''
  );
  if(!paymentRow)return {ignored:true};

  const nowIso=new Date().toISOString();
  const mutation=randomUUID();
  const nextStatus=fullRefund?'refunded':'partially_refunded';
  const queries=[
    op('INSERT OR IGNORE INTO billing_events(event_id,mode,event_created,mutation_token,received_at) VALUES(?,?,?,?,?)',event.id,mode,event.created,mutation,nowIso),
    op(`UPDATE billing_payments SET status=? WHERE invoice_id=? AND mode=? AND EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)`,
      nextStatus,paymentRow.invoice_id,mode,event.id,mutation),
  ];

  if(fullRefund){
    queries.push(
      op(`UPDATE affiliate_commissions SET status='cancelled', payout_note='คืนเงินผ่าน Stripe (Refund)' WHERE invoice_id=? AND status='pending' AND EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)`,
        paymentRow.invoice_id,event.id,mutation)
    );
    if(paymentRow.subscription_id?.startsWith('pp_')){
      queries.push(
        op(`UPDATE billing_subscriptions SET status='canceled', plan_id=NULL, paid_until=NULL, updated_at=? WHERE subscription_id=? AND mode=? AND EXISTS(SELECT 1 FROM billing_events WHERE event_id=? AND mutation_token=?)`,
          nowIso,paymentRow.subscription_id,mode,event.id,mutation)
      );
    }
  }

  const res=await storage.batch(queries);
  const processed=Boolean(res[1]?.changes);
  if(processed&&fullRefund&&paymentRow.subscription_id?.startsWith('pp_')){
    try{
      const {kickMemberFromVipIfExpired}=await import('../notifications/vip-access.mjs');
      await kickMemberFromVipIfExpired(paymentRow.member_id,{reason:'STRIPE_PROMPTPAY_REFUNDED'});
    }catch{}
  }
  return {processed,refundStatus:nextStatus};
}
