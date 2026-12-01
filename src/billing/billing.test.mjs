import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import Stripe from 'stripe';
const dir=mkdtempSync(join(tmpdir(),'nugaom-billing-'));
process.env.DATABASE_PATH=join(dir,'fixture.sqlite');
process.env.STRIPE_SECRET_KEY='sk_test_fixture_only';
process.env.STRIPE_WEBHOOK_SECRET='whsec_fixture_only';
process.env.STRIPE_PRICE_STARTER_MONTHLY='price_starter';process.env.STRIPE_PRICE_PRO_MONTHLY='price_pro';
process.env.STRIPE_PRICE_STARTER_ANNUAL='price_starterAnnual';process.env.STRIPE_PRICE_PRO_ANNUAL='price_proAnnual';
process.env.APP_ORIGIN='http://localhost:3000';process.env.SESSION_SECRET='fixture-session-secret-at-least-32-characters';
const {storage}=await import('../storage/database.mjs');
const {sharedDatabase}=await import('../storage/sqlite.mjs');
const {membershipFor}=await import('../membership/rights.mjs');
const memberStore=await import('../membership/store.mjs');
const {configuredPlans,validMonthlyPrice,validAnnualPrice}=await import('./plans.mjs');
const {withBilling,applyStripeEvent,checkout,portal,listPlans}=await import('./store.mjs');
const {webhookHandler}=await import('./webhook.mjs');
const signer=new Stripe('sk_test_fixture_only');
const end=Math.floor(Date.now()/1000)+86400*20;
const price=(id,interval='month')=>({id:interval==='year'?`price_${id}Annual`:`price_${id}`,active:true,livemode:false,currency:'thb',unit_amount:interval==='year'?{starter:159000,pro:399000}[id]:{starter:15900,pro:39900}[id],type:'recurring',recurring:{interval,interval_count:1,usage_type:'licensed'}});
async function fixture(plan='starter',interval='month'){
 const id=randomUUID(),customer=`cus_${id}`;
 const m=await memberStore.upsertLineMember({lineId:`fixture-${id}`,displayName:'Billing test only'});
 await storage.run('INSERT INTO billing_customers VALUES(?,?,?)',m.id,'test',customer);
 const p=price(plan,interval);
 const sub={id:`sub_${id}`,customer,livemode:false,status:'active',cancel_at_period_end:false,items:{data:[{price:p,quantity:1,current_period_end:end}]},latest_invoice:{status:'paid',lines:{data:[{price:p,period:{end}}]}}};
 const stripe={webhooks:signer.webhooks,subscriptions:{retrieve:async()=>sub,list:async()=>({data:[],has_more:false})},prices:{retrieve:async pid=>{const annual=pid.endsWith('Annual');return price(pid.replace('price_','').replace('Annual',''),annual?'year':'month');}},checkout:{sessions:{create:async()=>({id:'cs_fixture',url:'https://checkout.stripe.com/c/pay/fixture'})}},billingPortal:{sessions:{create:async()=>({url:'https://billing.stripe.com/p/session/fixture'})}}};
 const event=(type='invoice.paid',created=Math.floor(Date.now()/1000),eventId=`evt_${randomUUID()}`)=>({id:eventId,created,type,livemode:false,data:{object:type.startsWith('customer.subscription')?sub:{subscription:sub.id}}});
 return {m,sub,stripe,event};
}
test.after(()=>{sharedDatabase().close();rmSync(dir,{recursive:true,force:true});});
test('monthly and annual prices require exact approved THB amounts, mode and interval',async()=>{
 assert.deepEqual(configuredPlans().map(x=>x.aiDailyLimit),[10,50]);
 const p=configuredPlans()[0];assert.ok(validMonthlyPrice(price('starter'),p,'test'));assert.ok(validAnnualPrice(price('starter','year'),p,'test'));
 for(const change of [{unit_amount:19900},{currency:'usd'},{livemode:true},{recurring:{interval:'year',interval_count:1}},{active:false}])assert.equal(validMonthlyPrice({...price('starter'),...change},p,'test'),false);
 assert.throws(()=>configuredPlans({...process.env,STRIPE_PRICE_PRO_MONTHLY:'price_starter'}),/INVALID_BILLING_CONFIG/);
 const f=await fixture();const catalog=await listPlans({stripe:f.stripe});assert.deepEqual(catalog.map(p=>p.amount),[15900,39900]);assert.deepEqual(catalog.map(p=>p.annualAmount),[159000,399000]);
});
test('annual checkout and webhook map cleanly to PRO VIP entitlement',async()=>{
 const f=await fixture('pro','year');let chosenPrice='';
 f.stripe.checkout.sessions.create=async body=>{chosenPrice=body.line_items[0].price;return {id:'cs_yr',url:'https://checkout.stripe.com/c/pay/yr'};};
 await checkout(f.m,'pro',{interval:'year',stripe:f.stripe});assert.equal(chosenPrice,'price_proAnnual');
 await applyStripeEvent(f.event(),{stripe:f.stripe});
 const rights=membershipFor(await withBilling(f.m));assert.equal(rights.planId,'pro');assert.equal(rights.capabilities.telegramVip,true);assert.equal(rights.limits.freeAiQuestionsDaily,50);
});
test('paid webhook preserves member identity and enables the matching scanner/AI package',async()=>{
 const f=await fixture('pro');await applyStripeEvent(f.event(),{stripe:f.stripe});
 const rights=membershipFor(await withBilling(f.m));
 assert.equal(rights.planName,'Pro');assert.equal(rights.capabilities.manualDailyScan,true);assert.equal(rights.capabilities.autoPickFeed,true);assert.equal(rights.limits.freeAiQuestionsDaily,50);
 const session=await memberStore.createSession(f.m.id);assert.equal((await memberStore.sessionMember(session.value)).id,f.m.id);assert.equal(membershipFor(await memberStore.sessionMember(session.value)).planId,'pro');
 assert.equal(membershipFor(f.m).capabilities.aiQuestions,false,'Unpaid fresh member has no paid capability');
 assert.equal((await storage.first('SELECT subscription_ends_at FROM members WHERE id=?',f.m.id)).subscription_ends_at,null,'Legacy dates are not overwritten');
});
test('duplicates and old events cannot restore canceled access; cancel-at-period-end keeps paid time',async()=>{
 const f=await fixture(),e=f.event();await applyStripeEvent(e,{stripe:f.stripe});assert.equal((await applyStripeEvent(e,{stripe:f.stripe})).duplicate,true);
 f.sub.cancel_at_period_end=true;await applyStripeEvent(f.event('customer.subscription.updated',e.created+1),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).tier,'subscriber');
 f.sub.status='canceled';await applyStripeEvent(f.event('customer.subscription.deleted',e.created+2),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).capabilities.autoPickFeed,false);
 f.sub.status='active';await applyStripeEvent(f.event('customer.subscription.updated',e.created-10),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).capabilities.autoPickFeed,false);
});
test('unpaid invoices and unrelated customer metadata do not grant or upgrade membership',async()=>{
 const f=await fixture();f.sub.latest_invoice.status='open';await applyStripeEvent(f.event(),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).tier,'onboarding');
 f.sub.latest_invoice.status='paid';await applyStripeEvent(f.event('invoice.paid',10000000000),{stripe:f.stripe});
 f.sub.items.data[0].price=price('pro'); // An old Starter invoice does not pay for a Pro upgrade.
 await applyStripeEvent(f.event('customer.subscription.updated',10000000001),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).planId,'starter');
 f.sub.latest_invoice.lines.data[0].price=price('pro');await applyStripeEvent(f.event('invoice.paid',10000000002),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).planId,'pro');
 f.sub.customer='cus_unknown';f.sub.metadata={member_id:f.m.id};assert.equal((await applyStripeEvent(f.event(),{stripe:f.stripe})).ignored,true);
});
for(const [plan,limit] of [['starter',10],['pro',50]])test(`${plan}: atomic ${limit}-question daily cap, failure refund, reset time and no extra credit charge`,async()=>{
 const f=await fixture(plan);await applyStripeEvent(f.event(),{stripe:f.stripe});
 const day=(await memberStore.aiQuota(f.m)).day,conversation=randomUUID();
 await storage.run('INSERT INTO ai_credit_accounts VALUES(?,20)',f.m.id);
 for(let i=0;i<limit-1;i++)await storage.run("INSERT INTO ai_questions(id,member_id,day_key,charge_type,status,created_at) VALUES(?,?,?,'free','completed',?)",randomUUID(),f.m.id,day,new Date().toISOString());
 let quota=await memberStore.aiQuota(f.m);assert.equal(quota.freeRemaining,1);assert.equal(quota.freeLimit,limit);assert.equal(new Date(quota.resetAt).getTime(),Date.parse(`${day}T00:00:00+07:00`)+86400000);assert.equal(quota.allowExtraCredits,false);
 let request=randomUUID(),reservation=await memberStore.reserveAiQuestion(f.m,request,'Fixture question',conversation);
 assert.equal((await memberStore.aiQuota(f.m)).freeRemaining,0);
 await memberStore.releaseAiQuestion(f.m,request,reservation.reservationToken);assert.equal((await memberStore.aiQuota(f.m)).freeRemaining,1);
 const attempts=await Promise.allSettled([0,1].map(()=>{const id=randomUUID();return memberStore.reserveAiQuestion(f.m,id,'Concurrent test',conversation).then(r=>({id,...r}));}));
 const accepted=attempts.filter(r=>r.status==='fulfilled');assert.equal(accepted.length,1);request=accepted[0].value;
 await memberStore.completeAiQuestion(f.m,request.id,{answer:'fixture'},null,request.reservationToken);
 await assert.rejects(memberStore.reserveAiQuestion(f.m,randomUUID(),'Over daily quota',conversation),/AI_QUOTA_EXHAUSTED/);
 quota=await memberStore.aiQuota(f.m);assert.equal(quota.freeRemaining,0);assert.equal(quota.credits,20);assert.equal(quota.freeUsed,limit);
 const before=quota.freeUsed;await portal(f.m,{stripe:f.stripe});assert.equal((await memberStore.aiQuota(f.m)).freeUsed,before,'Billing activity does not consume AI quota');
});
test('checkout reuses the open session, expires old session when switching plans, rejects active subscriptions and cannot choose an arbitrary price',async()=>{
 const f=await fixture();let creates=0;const expired=[];
 f.stripe.checkout.sessions.expire=async id=>{expired.push(id);return {id,status:'expired'};};
 f.stripe.checkout.sessions.create=async body=>{creates++;assert.equal(body.mode,'subscription');assert.equal(body.customer,f.sub.customer);assert.match(body.integration_identifier,/^nugaom-membership-[a-z]{8}$/);return {id:`cs_test_${creates}`,url:`https://checkout.stripe.com/c/pay/fixture_${creates}`};};
 const one=await checkout(f.m,'starter',{stripe:f.stripe});assert.equal(one.url,'https://checkout.stripe.com/c/pay/fixture_1');assert.deepEqual(await checkout(f.m,'starter',{stripe:f.stripe}),one);assert.equal(creates,1);
 const switched=await checkout(f.m,'pro',{stripe:f.stripe});assert.deepEqual(expired,['cs_test_1']);assert.equal(switched.url,'https://checkout.stripe.com/c/pay/fixture_2');assert.equal(creates,2);
 await assert.rejects(checkout(f.m,'price_attacker',{stripe:f.stripe}),/INVALID_PLAN/);
 f.stripe.subscriptions.list=async()=>({data:[{status:'past_due'}]});await assert.rejects(checkout(f.m,'starter',{stripe:f.stripe}),/SUBSCRIPTION_EXISTS/);
});
test('portal pins the Nugaom configuration and rejects malformed configuration before creating a session',async()=>{
 const f=await fixture();const previous=process.env.STRIPE_PORTAL_CONFIGURATION_ID;let calls=0;
 f.stripe.billingPortal.sessions.create=async body=>{calls++;assert.equal(body.configuration,'bpc_nugaom');assert.equal(body.customer,f.sub.customer);return {url:'https://billing.stripe.com/p/session/fixture'};};
 try{
  process.env.STRIPE_PORTAL_CONFIGURATION_ID='bpc_nugaom';await portal(f.m,{stripe:f.stripe});
  process.env.STRIPE_PORTAL_CONFIGURATION_ID='invalid';await assert.rejects(portal(f.m,{stripe:f.stripe}),/INVALID_BILLING_CONFIG/);assert.equal(calls,1);
 }finally{if(previous===undefined)delete process.env.STRIPE_PORTAL_CONFIGURATION_ID;else process.env.STRIPE_PORTAL_CONFIGURATION_ID=previous;}
});
test('a retried Checkout attempt keeps the exact request body and Stripe idempotency key',async()=>{
 const f=await fixture();let original,calls=0;
 f.stripe.checkout.sessions.create=async(body,options)=>{
  calls++;if(calls===1){original=structuredClone({body,options});throw Error('Simulated response timeout');}
  assert.deepEqual({body,options},original);return {id:'cs_retry',url:'https://checkout.stripe.com/c/pay/retry'};
 };
 await assert.rejects(checkout(f.m,'starter',{stripe:f.stripe}),/Simulated response timeout/);
 await checkout(f.m,'starter',{stripe:f.stripe});assert.equal(calls,2);
});
test('asynchronous Checkout grants access only after the subscription invoice is actually paid',async()=>{
 const f=await fixture('pro');const event=()=>({...f.event('checkout.session.async_payment_succeeded'),data:{object:{id:'cs_async',mode:'subscription',subscription:f.sub.id}}});
 f.sub.latest_invoice.status='open';await applyStripeEvent(event(),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).capabilities.aiQuestions,false);
 f.sub.latest_invoice.status='paid';await applyStripeEvent(event(),{stripe:f.stripe});assert.equal(membershipFor(await withBilling(f.m)).planId,'pro');
});
test('webhook verifies the exact raw body and signature, rejects tampering and wrong modes',async()=>{
 const f=await fixture(),event=f.event(),body=JSON.stringify(event),secret=process.env.STRIPE_WEBHOOK_SECRET;
 const signature=signer.webhooks.generateTestHeaderString({payload:body,secret});
 const request=(raw,header=signature)=>new Request('http://localhost/api/billing/webhook',{method:'POST',headers:{'stripe-signature':header},body:raw});
 assert.equal((await webhookHandler(request(body),{stripe:f.stripe,secret})).status,200);
 assert.equal((await webhookHandler(request(body+' '),{stripe:f.stripe,secret})).status,400);
 assert.equal((await webhookHandler(request(body,'bad'),{stripe:f.stripe,secret})).status,400);
 assert.equal((await webhookHandler(request('x'.repeat(262145)),{stripe:f.stripe,secret})).status,413);
 await assert.rejects(applyStripeEvent({...f.event(),livemode:true},{stripe:f.stripe}),/INVALID_STRIPE_EVENT/);
});

test('admin directory, subscriber filter and detail agree with the Stripe entitlement',async()=>{
 const f=await fixture('pro');await applyStripeEvent(f.event(),{stripe:f.stripe});
 process.env.ADMIN_LINE_IDS='fixture-admin-line';
 const admin=await memberStore.upsertLineMember({lineId:'fixture-admin-line',displayName:'Fixture admin'});
 const {adminMemberships,adminMemberDetail}=await import('../admin/operations.mjs');
 const directory=await adminMemberships(admin,{filter:'subscriber',q:'Billing test only'});
 assert.ok(directory.members.some(m=>m.id===f.m.id&&m.planName==='Pro'));assert.ok(directory.summary.subscribers>0);
 const detail=await adminMemberDetail(admin,f.m.id);assert.equal(detail.member.planId,'pro');assert.equal(detail.quota.freeLimit,50);
});

test('Stripe community entitlement follows the same current package and expiry',async()=>{
 const basic=await fixture('starter');await applyStripeEvent(basic.event(),{stripe:basic.stripe});
 const {communityAccess,mutateCommunity}=await import('../community/store.mjs');
 assert.equal((await communityAccess(basic.m)).rooms,false);
 await assert.rejects(mutateCommunity(basic.m,{action:'send',operationId:randomUUID(),kind:'room',channelId:'lounge',body:'Basic cannot post'}),/MEMBERSHIP_REQUIRED/);
 const f=await fixture('pro');await applyStripeEvent(f.event(),{stripe:f.stripe});
 assert.equal((await communityAccess(f.m)).rooms,true);
 await mutateCommunity(f.m,{action:'send',operationId:randomUUID(),kind:'room',channelId:'lounge',body:'Stripe fixture message'});
 await storage.run('UPDATE billing_subscriptions SET paid_until=? WHERE member_id=?',new Date(Date.now()-1000).toISOString(),f.m.id);
 assert.equal((await communityAccess(f.m)).rooms,false);
 await assert.rejects(mutateCommunity(f.m,{action:'send',operationId:randomUUID(),kind:'room',channelId:'lounge',body:'Expired fixture message'}),/MEMBERSHIP_REQUIRED/);
});

test('Stripe payment ledger tracks per-customer totals, out-of-order invoice.paid + 30% affiliate commissions, and admin payment views',async()=>{
 process.env.ADMIN_LINE_IDS='fixture-admin-payments';
 const admin=await memberStore.upsertLineMember({lineId:'fixture-admin-payments',displayName:'Payment Admin'});
 const partner=await memberStore.upsertLineMember({lineId:'fixture-aff-partner',displayName:'Partner Coach'});
 const {createOrUpdateAffiliatePartner,attributeReferralToMember,listAffiliateDashboard}=await import('../membership/affiliates.mjs');
 await createOrUpdateAffiliatePartner(admin,{memberId:partner.id,code:'PAY30',commissionRatePct:30});

 const f1=await fixture('pro','month');
 await attributeReferralToMember(f1.m.id,'PAY30');

 // Simulate out-of-order delivery: customer.subscription.updated (without invoice id) arrives at T+5, then invoice.paid arrives at T
 const baseTs=Math.floor(Date.now()/1000);
 f1.sub.latest_invoice={status:'paid',lines:{data:[{price:price('pro','month'),period:{start:baseTs,end}}]}};
 await applyStripeEvent(f1.event('customer.subscription.updated',baseTs+5),{stripe:f1.stripe});

 const inv1={
   id:`in_${randomUUID().slice(0,8)}`,
   customer:f1.sub.customer,
   status:'paid',
   amount_paid:39900,
   currency:'thb',
   number:'INV-0001',
   hosted_invoice_url:'https://invoice.stripe.com/i/acct_test/test1',
   status_transitions:{paid_at:baseTs},
   lines:{data:[{price:price('pro','month'),period:{start:baseTs,end}}]},
 };
 f1.sub.latest_invoice=inv1;
 await applyStripeEvent({id:`evt_${randomUUID()}`,created:baseTs,type:'invoice.paid',livemode:false,data:{object:{...inv1,subscription:f1.sub.id}}},{stripe:f1.stripe});

 // Second renewal bill for f1
 const inv2={
   id:`in_${randomUUID().slice(0,8)}`,
   customer:f1.sub.customer,
   status:'paid',
   amount_paid:39900,
   currency:'thb',
   number:'INV-0002',
   status_transitions:{paid_at:baseTs+10},
   lines:{data:[{price:price('pro','month'),period:{start:baseTs+10,end}}]},
 };
 f1.sub.latest_invoice=inv2;
 await applyStripeEvent({id:`evt_${randomUUID()}`,created:baseTs+10,type:'invoice.paid',livemode:false,data:{object:{...inv2,subscription:f1.sub.id}}},{stripe:f1.stripe});

 // Customer 2 buys annual Starter (1,590 THB)
 const f2=await fixture('starter','year');
 const inv3={
   id:`in_${randomUUID().slice(0,8)}`,
   customer:f2.sub.customer,
   status:'paid',
   amount_paid:159000,
   currency:'thb',
   number:'INV-0003',
   status_transitions:{paid_at:baseTs+20},
   lines:{data:[{price:price('starter','year'),period:{start:baseTs+20,end}}]},
 };
 f2.sub.latest_invoice=inv3;
 await applyStripeEvent({id:`evt_${randomUUID()}`,created:baseTs+20,type:'invoice.paid',livemode:false,data:{object:{...inv3,subscription:f2.sub.id}}},{stripe:f2.stripe});

 const {adminMemberships,adminMemberDetail,adminStripePayments}=await import('../admin/operations.mjs');
 const dir=await adminMemberships(admin,{filter:'stripe_paid',sort:'paid_desc'});
 assert.ok(dir.members.some(m=>m.id===f1.m.id&&m.stripeTotalPaidThb===798&&m.stripePaymentCount===2));
 assert.ok(dir.members.some(m=>m.id===f2.m.id&&m.stripeTotalPaidThb===1590&&m.stripePaymentCount===1));
 assert.equal(dir.members[0].id,f2.m.id,'Highest paying customer ranks first with paid_desc');
 assert.ok(dir.summary.stripeGrossRevenueThb>=2388);

 const detail=await adminMemberDetail(admin,f1.m.id);
 assert.equal(detail.billing.totalPaidThb,798);
 assert.equal(detail.billing.paymentCount,2);
 assert.equal(detail.billing.payments.length,2);
 assert.equal(detail.affiliate.referredByCode,'PAY30');
 assert.equal(detail.affiliate.commissions.length,2);

 const custView=await adminStripePayments(admin,{view:'customers'});
 const c1=custView.customers.find(c=>c.memberId===f1.m.id);
 assert.equal(c1.totalPaidThb,798);
 assert.equal(c1.paymentCount,2);
 assert.equal(c1.commissionGeneratedThb,239.4);

 const invView=await adminStripePayments(admin,{view:'invoices',q:'INV-0001'});
 assert.equal(invView.payments.length,1);
 assert.equal(invView.payments[0].amountThb,399);
 assert.equal(invView.payments[0].affiliateCommissionThb,119.7);

 const affDash=await listAffiliateDashboard(partner);
 assert.equal(affDash.referrals.length,1);
 assert.equal(affDash.referrals[0].total_paid_thb,798);
 assert.equal(affDash.referrals[0].payment_count,2);

 const paymentsRoute=await import('../app/api/admin/payments/route.js');
 const denied=await paymentsRoute.GET(new Request('http://localhost/api/admin/payments'));
 assert.equal(denied.status,403);
});

test('100-coin Checkout validates price and credits only a paid Stripe purchase once', async t => {
  const { coinTopupOffer, createCoinTopupCheckout } = await import('./coin-topup.mjs');
  const { purchasePlazaItem } = await import('../community/economy.mjs');
  const config = 'STRIPE_PRICE_COMMUNITY_COINS_100';
  const previous = process.env[config];
  t.after(() => { if (previous === undefined) delete process.env[config]; else process.env[config] = previous; });
  delete process.env[config];
  assert.equal(await coinTopupOffer(), null);
  process.env[config] = 'price_test_coins';

  const { m, stripe, sub } = await fixture();
  const pack = { id: 'price_test_coins', active: true, livemode: false, currency: 'thb', type: 'one_time', unit_amount: 4900 };
  stripe.prices.retrieve = async id => { assert.equal(id, pack.id); return pack; };
  assert.deepEqual(await coinTopupOffer({ stripe }), { coins: 100, amount: 4900, currency: 'thb' });
  await assert.rejects(createCoinTopupCheckout(m, 4800, { stripe }), /COIN_TOPUP_PRICE_CHANGED/);
  await assert.rejects(createCoinTopupCheckout({ ...m, demo: true }, 4900, { stripe }), /DEMO_READ_ONLY/);

  let checkoutBody;
  stripe.checkout.sessions.create = async body => {
    checkoutBody = body;
    return { url: 'https://checkout.stripe.com/c/pay/fixture' };
  };
  await createCoinTopupCheckout(m, 4900, { stripe });
  assert.equal(checkoutBody.mode, 'payment');
  assert.equal(checkoutBody.customer, sub.customer);
  assert.equal(checkoutBody.client_reference_id, m.id);
  assert.deepEqual(checkoutBody.line_items, [{ price: pack.id, quantity: 1 }]);

  const session = {
    id: 'cs_test_coins_fixture', mode: 'payment', livemode: false, status: 'complete', payment_status: 'unpaid',
    metadata: checkoutBody.metadata, customer: sub.customer, client_reference_id: m.id, payment_intent: 'pi_test_coins_fixture',
    currency: 'thb', amount_total: 4900, line_items: { has_more: false, data: [{ price: pack, quantity: 1, amount_total: 4900 }] },
  };
  stripe.checkout.sessions.retrieve = async id => { assert.equal(id, session.id); return session; };
  const deliver = async (type, sign = true) => {
    const body = JSON.stringify({ id: `evt_${randomUUID()}`, type, livemode: false, data: { object: session } });
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const signature = sign ? signer.webhooks.generateTestHeaderString({ payload: body, secret }) : 'invalid';
    const response = await webhookHandler(new Request('http://localhost/stripe', {
      method: 'POST', headers: { 'stripe-signature': signature }, body,
    }), { stripe, secret });
    return { status: response.status, ...await response.json() };
  };
  const balance = async () => (await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?', m.id))?.balance;

  assert.equal((await deliver('checkout.session.completed', false)).status, 400);
  assert.equal((await deliver('checkout.session.completed')).ignored, true);
  assert.equal(await balance(), undefined);

  session.payment_status = 'paid';
  session.amount_total = 1;
  assert.equal((await deliver('checkout.session.async_payment_succeeded')).status, 500);
  assert.equal(await balance(), undefined);
  session.amount_total = 4900;
  // A sale in progress still clears after the package is disabled or repriced.
  delete process.env[config];
  const payments = await Promise.all([
    deliver('checkout.session.async_payment_succeeded'),
    deliver('checkout.session.completed'),
  ]);
  assert.deepEqual(payments.map(result => result.credited).sort((a, b) => a - b), [0, 100]);
  assert.equal(await balance(), 100);

  const [exchange, replay] = await Promise.all([
    purchasePlazaItem(m, { itemType: 'perk', itemId: 'ai_credits_3' }),
    deliver('checkout.session.completed'),
  ]);
  assert.equal(exchange.aiBalance, 3);
  assert.equal(replay.duplicate, true);
  assert.equal(await balance(), 0);
});

test('PromptPay QR membership checkout grants 30-day PRO VIP access, records ledger payment, and stays idempotent', async () => {
  const { m, stripe } = await fixture('pro', 'month');
  stripe.subscriptions.list = async () => ({ has_more: false, data: [] });
  let createdParams = null;
  stripe.checkout.sessions.create = async (params) => {
    createdParams = params;
    return { id: 'cs_test_promptpay_pro', url: 'https://checkout.stripe.com/c/pay/cs_test_promptpay_pro' };
  };

  const res = await checkout(m, 'pro', { interval: 'month', method: 'promptpay', stripe });
  assert.equal(res.url, 'https://checkout.stripe.com/c/pay/cs_test_promptpay_pro');
  assert.equal(createdParams.mode, 'payment');
  assert.deepEqual(createdParams.allowed_payment_method_types, ['promptpay']);
  assert.equal(createdParams.line_items[0].price_data.currency, 'thb');
  assert.equal(createdParams.line_items[0].price_data.unit_amount, 39900);
  assert.equal(createdParams.metadata.kind, 'promptpay_membership_v1');

  const session = {
    id: 'cs_test_promptpay_pro',
    mode: 'payment',
    livemode: false,
    status: 'complete',
    payment_status: 'paid',
    currency: 'thb',
    amount_total: 39900,
    customer: createdParams.customer,
    client_reference_id: m.id,
    payment_intent: 'pi_test_promptpay_pro_1',
    metadata: createdParams.metadata,
  };
  stripe.checkout.sessions.retrieve = async (id) => {
    assert.equal(id, session.id);
    return session;
  };

  const eventId = `evt_${randomUUID()}`;
  const deliver = async (id = eventId) => {
    const body = JSON.stringify({ id, type: 'checkout.session.completed', created: Math.floor(Date.now() / 1000), livemode: false, data: { object: session } });
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    const signature = signer.webhooks.generateTestHeaderString({ payload: body, secret });
    const response = await webhookHandler(new Request('http://localhost/stripe', {
      method: 'POST', headers: { 'stripe-signature': signature }, body,
    }), { stripe, secret });
    return { status: response.status, ...await response.json() };
  };

  const first = await deliver();
  assert.equal(first.status, 200);
  assert.equal(first.processed, true);
  assert.equal(first.method, 'promptpay');

  const dup = await deliver();
  assert.equal(dup.status, 200);
  assert.equal(dup.duplicate, true);

  const hydrated = await withBilling(m);
  const rights = membershipFor(hydrated);
  assert.equal(rights.tier, 'subscriber');
  assert.equal(rights.planId, 'pro');
  assert.equal(rights.billingSource, 'stripe');
  assert.equal(hydrated.billing.subscription_id, 'pp_pi_test_promptpay_pro_1');
  const paidRow = await storage.first('SELECT amount_paid_satang, invoice_number, plan_id FROM billing_payments WHERE invoice_id=?', 'pi_test_promptpay_pro_1');
  assert.equal(paidRow.amount_paid_satang, 39900);
  assert.equal(paidRow.plan_id, 'pro');
  assert.ok(paidRow.invoice_number.startsWith('PP-'));

  // Full refund via Stripe Dashboard automatically marks payment refunded and revokes PromptPay pass
  const refundBody = JSON.stringify({
    id: `evt_${randomUUID()}`,
    type: 'charge.refunded',
    created: Math.floor(Date.now() / 1000) + 10,
    livemode: false,
    data: { object: { object: 'charge', payment_intent: 'pi_test_promptpay_pro_1', amount: 39900, amount_refunded: 39900, refunded: true } },
  });
  const refundSig = signer.webhooks.generateTestHeaderString({ payload: refundBody, secret: process.env.STRIPE_WEBHOOK_SECRET });
  const refundRes = await webhookHandler(new Request('http://localhost/stripe', {
    method: 'POST', headers: { 'stripe-signature': refundSig }, body: refundBody,
  }), { stripe, secret: process.env.STRIPE_WEBHOOK_SECRET });
  assert.equal(refundRes.status, 200);
  const afterRefundPay = await storage.first('SELECT status FROM billing_payments WHERE invoice_id=?', 'pi_test_promptpay_pro_1');
  assert.equal(afterRefundPay.status, 'refunded');
  const afterRefundRights = membershipFor(await withBilling(m));
  assert.notEqual(afterRefundRights.tier, 'subscriber');
});
