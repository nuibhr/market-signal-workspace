#!/usr/bin/env node
/**
 * Idempotently provisions Stripe Products, Prices, Billing Portal Configuration,
 * and Webhook Endpoint for Nugaom AI Pick (supports both test & live secret keys).
 *
 * Usage:
 *   STRIPE_SECRET_KEY=sk_... [APP_ORIGIN=https://nugaom.io] [COINS_100_BAHT=59] node scripts/provision-stripe.mjs
 */
import Stripe from 'stripe';

const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
if (!secretKey || !/^(?:sk|rk)_(test|live)_/.test(secretKey)) {
  console.error('Error: STRIPE_SECRET_KEY (sk_test_... or sk_live_...) is required.');
  process.exit(1);
}

const mode = secretKey.includes('_live_') ? 'live' : 'test';
const appOrigin = (process.env.APP_ORIGIN || 'https://nugaom.io').replace(/\/+$/, '');
const coins100Baht = Number(process.env.COINS_100_BAHT || 59);
const webhookUrl = `${appOrigin}/api/billing/webhook`;

const stripe = new Stripe(secretKey, { maxNetworkRetries: 2 });

const PLAN_SPECS = [
  {
    lookupKey: 'nugaom_starter_monthly_v1',
    envKey: 'STRIPE_PRICE_STARTER_MONTHLY',
    productName: 'Nugaom AI Pick — BASIC (Starter)',
    productDesc: 'สแกนหุ้นไทย + DR80, แผน 1.5R/2.5R, Sector Heatmap, เสียงแจ้งเตือน AI และถาม AI 10 ครั้ง/วัน',
    productMetaKey: 'nugaom_starter_v1',
    amountBaht: 159,
    recurring: { interval: 'month', interval_count: 1 },
  },
  {
    lookupKey: 'nugaom_starter_annual_v1',
    envKey: 'STRIPE_PRICE_STARTER_ANNUAL',
    productName: 'Nugaom AI Pick — BASIC (Starter)',
    productDesc: 'สแกนหุ้นไทย + DR80, แผน 1.5R/2.5R, Sector Heatmap, เสียงแจ้งเตือน AI และถาม AI 10 ครั้ง/วัน',
    productMetaKey: 'nugaom_starter_v1',
    amountBaht: 1590,
    recurring: { interval: 'year', interval_count: 1 },
  },
  {
    lookupKey: 'nugaom_pro_monthly_v1',
    envKey: 'STRIPE_PRICE_PRO_MONTHLY',
    productName: 'Nugaom AI Pick — PRO VIP',
    productDesc: 'ครบทั้ง 5 ตลาด (ไทย/DR/US/TFEX/Forex), สแกน 8 การ์ด/รอบ, AI 50 ครั้ง/วัน, คอมมูนิตี้ & Telegram VIP',
    productMetaKey: 'nugaom_pro_v1',
    amountBaht: 399,
    recurring: { interval: 'month', interval_count: 1 },
  },
  {
    lookupKey: 'nugaom_pro_annual_v1',
    envKey: 'STRIPE_PRICE_PRO_ANNUAL',
    productName: 'Nugaom AI Pick — PRO VIP',
    productDesc: 'ครบทั้ง 5 ตลาด (ไทย/DR/US/TFEX/Forex), สแกน 8 การ์ด/รอบ, AI 50 ครั้ง/วัน, คอมมูนิตี้ & Telegram VIP',
    productMetaKey: 'nugaom_pro_v1',
    amountBaht: 3990,
    recurring: { interval: 'year', interval_count: 1 },
  },
  {
    lookupKey: `nugaom_coins_100_${coins100Baht}thb_v1`,
    envKey: 'STRIPE_PRICE_COMMUNITY_COINS_100',
    productName: 'Nugaom ลานนักเทรด — เติม 100 Coins',
    productDesc: 'เติม 100 เหรียญสำหรับลานนักเทรด (เลี้ยงสัตว์เลี้ยง ปลดล็อกชุด/สัตว์เลี้ยง แลกเครดิต AI และคิว GM)',
    productMetaKey: 'nugaom_coins_100_v1',
    amountBaht: coins100Baht,
    recurring: null,
  },
];

const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'invoice.paid',
  'invoice.payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'charge.refunded',
];

async function findOrCreateProduct(metaKey, name, description) {
  const existing = await stripe.products.list({ active: true, limit: 100 });
  const match = existing.data.find((p) => p.metadata?.nugaom_key === metaKey);
  if (match) return match;
  return stripe.products.create({
    name,
    description,
    metadata: { nugaom_key: metaKey },
  });
}

async function findOrCreatePrice(product, spec) {
  const existing = await stripe.prices.list({ product: product.id, active: true, limit: 50 });
  const expectedAmount = spec.amountBaht * 100;
  const match = existing.data.find((p) => {
    if (p.currency !== 'thb' || p.unit_amount !== expectedAmount) return false;
    if (spec.recurring) {
      return p.type === 'recurring' &&
        p.recurring?.interval === spec.recurring.interval &&
        p.recurring?.interval_count === spec.recurring.interval_count;
    }
    return p.type === 'one_time';
  });
  if (match) return match;

  return stripe.prices.create({
    product: product.id,
    currency: 'thb',
    unit_amount: expectedAmount,
    ...(spec.recurring ? { recurring: spec.recurring } : {}),
    lookup_key: spec.lookupKey,
    metadata: { nugaom_env: spec.envKey },
  });
}

async function ensurePortalConfig(starterProd, starterPrices, proProd, proPrices) {
  const configs = await stripe.billingPortal.configurations.list({ active: true, limit: 20 });
  const existing = configs.data.find((c) => c.metadata?.nugaom_portal === 'v1');
  if (existing) return existing;

  return stripe.billingPortal.configurations.create({
    business_profile: {
      headline: 'Nugaom AI Pick — จัดการแพ็กเกจสมาชิกและใบเสร็จ',
    },
    default_return_url: `${appOrigin}/account`,
    features: {
      customer_update: { enabled: true, allowed_updates: ['email', 'name'] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: 'at_period_end',
        proration_behavior: 'none',
      },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ['price'],
        proration_behavior: 'create_prorations',
        products: [
          { product: starterProd.id, prices: starterPrices },
          { product: proProd.id, prices: proPrices },
        ],
      },
    },
    metadata: { nugaom_portal: 'v1' },
  });
}

async function ensureWebhook() {
  const list = await stripe.webhookEndpoints.list({ limit: 50 });
  const existing = list.data.find((w) => w.url === webhookUrl && w.status === 'enabled');
  if (existing) {
    await stripe.webhookEndpoints.update(existing.id, { enabled_events: WEBHOOK_EVENTS });
    return { endpoint: existing, secret: null, reused: true };
  }
  const created = await stripe.webhookEndpoints.create({
    url: webhookUrl,
    enabled_events: WEBHOOK_EVENTS,
    description: `Nugaom AI Pick (${mode.toUpperCase()})`,
  });
  return { endpoint: created, secret: created.secret, reused: false };
}

async function main() {
  const products = new Map();
  const envOut = {};

  for (const spec of PLAN_SPECS) {
    let prod = products.get(spec.productMetaKey);
    if (!prod) {
      prod = await findOrCreateProduct(spec.productMetaKey, spec.productName, spec.productDesc);
      products.set(spec.productMetaKey, prod);
    }
    const price = await findOrCreatePrice(prod, spec);
    envOut[spec.envKey] = price.id;
  }

  const portal = await ensurePortalConfig(
    products.get('nugaom_starter_v1'),
    [envOut.STRIPE_PRICE_STARTER_MONTHLY, envOut.STRIPE_PRICE_STARTER_ANNUAL],
    products.get('nugaom_pro_v1'),
    [envOut.STRIPE_PRICE_PRO_MONTHLY, envOut.STRIPE_PRICE_PRO_ANNUAL]
  );
  envOut.STRIPE_PORTAL_CONFIGURATION_ID = portal.id;

  const webhook = await ensureWebhook();
  if (webhook.secret) {
    envOut.STRIPE_WEBHOOK_SECRET = webhook.secret;
  }

  console.log(JSON.stringify({
    ok: true,
    mode,
    webhookUrl,
    webhookId: webhook.endpoint.id,
    webhookReused: webhook.reused,
    coins100Baht,
    env: envOut,
  }, null, 2));
}

main().catch((err) => {
  console.error('Stripe provision failed:', err?.message || err);
  process.exit(1);
});
