import { randomInt, randomUUID } from 'node:crypto';
import { creditCoinsOnce } from '../community/economy.mjs';
import { isDemoIdentity } from '../membership/demo-policy.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { storage } from '../storage/database.mjs';
import { billingOrigin, stripeClient, stripeRedirect } from './client.mjs';
import { stripeMode } from './plans.mjs';
import { ensureCustomer } from './store.mjs';

const PACKAGE = { id: 'community_coins_100_v1', coins: 100 };
const PAYMENT_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);
const pricePattern = /^price_[A-Za-z0-9_]+$/;
const resourceId = value => typeof value === 'string' ? value : value?.id;

export function coinTopupAllowed(member) {
  return Boolean(member?.id && !member.demo && !isDemoIdentity(member));
}

async function configuredPrice(stripe, mode) {
  const id = process.env.STRIPE_PRICE_COMMUNITY_COINS_100?.trim();
  if (!pricePattern.test(id || '') || !process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')) {
    throw new RequestError('COIN_TOPUP_UNAVAILABLE', 503);
  }
  const price = await stripe.prices.retrieve(id);
  if (price.id !== id || !price.active || price.livemode !== (mode === 'live') || price.currency !== 'thb' ||
      price.type !== 'one_time' || !Number.isSafeInteger(price.unit_amount) || price.unit_amount <= 0) {
    throw new RequestError('COIN_TOPUP_UNAVAILABLE', 503);
  }
  return price;
}

export async function coinTopupOffer({ stripe } = {}) {
  if (!process.env.STRIPE_PRICE_COMMUNITY_COINS_100?.trim()) return null;
  billingOrigin();
  const price = await configuredPrice(stripe ?? stripeClient(), stripeMode());
  return { coins: PACKAGE.coins, amount: price.unit_amount, currency: price.currency };
}

export async function createCoinTopupCheckout(member, amount, { stripe } = {}) {
  if (!coinTopupAllowed(member)) throw new RequestError('DEMO_READ_ONLY', 403);
  const mode = stripeMode();
  const origin = billingOrigin();
  const client = stripe ?? stripeClient();
  const price = await configuredPrice(client, mode);
  if (amount !== price.unit_amount) throw new RequestError('COIN_TOPUP_PRICE_CHANGED', 409);
  const customer = await ensureCustomer(member, client, mode);
  const suffix = Array.from({ length: 8 }, () => String.fromCharCode(97 + randomInt(26))).join('');
  const session = await client.checkout.sessions.create({
    mode: 'payment',
    allowed_payment_method_types: ['promptpay', 'card'],
    adaptive_pricing: { enabled: false },
    customer,
    client_reference_id: member.id,
    line_items: [{ price: price.id, quantity: 1 }],
    metadata: { package: PACKAGE.id, price_id: price.id, amount: String(price.unit_amount) },
    success_url: `${origin}/community?coinTopup=returned`,
    cancel_url: `${origin}/community?coinTopup=cancelled`,
    integration_identifier: `nugaom-community-coins-${suffix}`,
  }, { idempotencyKey: `nugaom-coin-topup-${randomUUID()}` });
  return { url: stripeRedirect(session.url) };
}

export function isCoinTopupEvent(event) {
  const session = event.data?.object;
  return PAYMENT_EVENTS.has(event.type) && session?.mode === 'payment' && session.metadata?.package === PACKAGE.id;
}

export async function fulfillCoinTopup(event, stripe) {
  const mode = stripeMode();
  const eventSessionId = event.data.object.id;
  if (event.livemode !== (mode === 'live') || !/^cs_[A-Za-z0-9_]+$/.test(eventSessionId || '')) {
    throw new Error('INVALID_TOPUP_EVENT');
  }
  const session = await stripe.checkout.sessions.retrieve(eventSessionId, { expand: ['line_items'] });
  if (session.id !== eventSessionId || session.livemode !== event.livemode ||
      session.mode !== 'payment' || session.metadata?.package !== PACKAGE.id) {
    throw new Error('INVALID_TOPUP_SESSION');
  }
  if (session.payment_status !== 'paid') return { ignored: true };

  // Use the original order's price even if the shop catalog has since changed.
  const { price_id: priceId, amount: expectedAmount } = session.metadata;
  const total = Number(expectedAmount);
  const payment = resourceId(session.payment_intent);
  const items = session.line_items;
  const item = items?.data?.[0];
  if (session.status !== 'complete' || !/^pi_[A-Za-z0-9_]+$/.test(payment || '') ||
      !pricePattern.test(priceId || '') || !Number.isSafeInteger(total) || total <= 0 ||
      session.amount_total !== total || session.currency !== 'thb' || items?.has_more ||
      items?.data?.length !== 1 || item.quantity !== 1 || item.price?.id !== priceId ||
      item.price?.type !== 'one_time' || item.price?.currency !== 'thb' || item.price?.unit_amount !== total ||
      item.amount_total !== total) {
    throw new Error('INVALID_TOPUP_ORDER');
  }
  const member = await storage.first(`
    SELECT m.id, m.line_id FROM billing_customers c JOIN members m ON m.id=c.member_id
    WHERE c.customer_id=? AND c.mode=? AND c.member_id=?`,
  resourceId(session.customer) || '', mode, session.client_reference_id || '');
  if (!coinTopupAllowed(member)) throw new Error('INVALID_TOPUP_MEMBER');

  const result = await creditCoinsOnce(member.id, {
    amount: PACKAGE.coins,
    kind: `stripe_topup:${mode}`,
    refId: payment,
    note: 'เติมเหรียญผ่าน Stripe',
  });
  return { credited: result.amount, duplicate: result.alreadyClaimed };
}
