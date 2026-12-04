import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const temporary = mkdtempSync(join(tmpdir(), 'nugaom-tfex-'));
process.env.DATABASE_PATH = join(temporary, 'fixture.sqlite');
process.env.SESSION_SECRET = 'fixture-session-'.repeat(5);
process.env.PORTFOLIO_HASH_SECRET = 'fixture-portfolio-'.repeat(5);
process.env.ADMIN_LINE_IDS = 'U' + 'a'.repeat(32);

const { storage } = await import('../storage/database.mjs');
const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { upsertLineMember, createSession, sessionMember } = await import('../membership/store.mjs');
const { membershipFor } = await import('../membership/rights.mjs');
const { isAdmin } = await import('../membership/store.mjs');
const {
  buildOptionsStrategyPayoff,
  buildPlaybookLegs,
  calculateTfex2RSizing,
  calculateTfexPlanPnl,
  evaluateTfexPortfolioStress,
  inferTfexProduct,
  summarizeTfexPlans,
} = await import('./engine.mjs');
const { createTfexJournalHandlers } = await import('./handlers.mjs');

const origin = 'https://tfex.fixture.invalid';
const handlers = createTfexJournalHandlers({
  currentMember: request => sessionMember(request.headers.get('cookie')?.match(/(?:^|;\s*)nugaom_session=([^;]+)/)?.[1]),
  sameOrigin: request => request.headers.get('origin') === origin,
  membershipFor,
  isAdmin,
});

async function fixture({ pro = false, admin = false } = {}) {
  const member = await upsertLineMember({
    lineId: admin ? process.env.ADMIN_LINE_IDS : 'U' + randomBytes(16).toString('hex'),
    displayName: 'TFEX Member',
  });
  if (pro) {
    await storage.run(
      "UPDATE members SET subscription_ends_at=?, portfolio_status='verified' WHERE id=?",
      new Date(Date.now() + 86400000).toISOString(),
      member.id
    );
  }
  const session = await createSession(member.id);
  return { member, cookie: `nugaom_session=${session.value}` };
}

function req(actor, body, headers = {}) {
  return new Request(`${origin}/api/tfex/journal`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      origin,
      ...(actor ? { cookie: actor.cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('TFEX engine calculates 2R sizing, multi-asset stress testing, options payoff and P&L accurately', () => {
  assert.equal(inferTfexProduct('S50Z26'), 'S50');
  assert.equal(inferTfexProduct('S50Z26C900'), 'OPT');
  assert.equal(inferTfexProduct('GOZ26'), 'GO');
  assert.equal(inferTfexProduct('SVFZ26'), 'SVF');
  assert.equal(inferTfexProduct('USDZ26'), 'USD');

  const sizing = calculateTfex2RSizing({ capitalThb: 300000, riskPct: 2, slPoints: 5, product: 'S50', entryPrice: 900, side: 'LONG' });
  assert.equal(sizing.maxRiskThb, 6000);
  assert.equal(sizing.riskPerContractThb, 1000);
  assert.equal(sizing.safeContracts, 6);
  assert.equal(sizing.imRequiredThb, 65100);
  assert.equal(sizing.imSafe, true);
  assert.equal(sizing.stopLossPrice, 895);
  assert.equal(sizing.target2RPrice, 910);

  const pnl = calculateTfexPlanPnl({ product: 'S50', side: 'LONG', contracts: 2, entryPrice: 900, exitPrice: 910, stopLoss: 895, includeFees: true });
  assert.equal(pnl.grossPnlThb, 4000);
  assert.equal(pnl.feesThb, 340);
  assert.equal(pnl.netPnlThb, 3660);
  assert.equal(pnl.rMultiple, 2);

  const stress = evaluateTfexPortfolioStress({
    equityThb: 120000,
    positions: [
      { product: 'S50', symbol: 'S50Z26', side: 'LONG', contracts: 8 },
      { product: 'USD', symbol: 'USDZ26', side: 'SHORT', contracts: 10 },
    ],
    shocks: { S50: -35, USD: 0.5 },
  });
  assert.equal(stress.totalPlThb, -35 * 8 * 200 + (-0.5) * 10 * 1000);
  assert.equal(stress.callTriggered, true);

  const playbook = buildPlaybookLegs('bull-call', [{ strike: 890, callPrice: 14, putPrice: 9, isAtm: true }, { strike: 910, callPrice: 4, putPrice: 20 }], 892);
  const payoff = buildOptionsStrategyPayoff({ spotPrice: 892, legs: playbook.legs });
  assert.equal(payoff.netPremiumPts, -10);
  assert.equal(payoff.maxLossThb, -2000);
  assert.equal(payoff.maxProfitThb, 2000);
  assert.deepEqual(payoff.breakevens, [900]);
});

test('TFEX journal API enforces auth, PRO VIP entitlement, origin checks, and persists CRUD + risk profiles', async () => {
  assert.equal((await handlers.GET(req(null))).status, 401);

  const freeMember = await fixture({ pro: false });
  assert.equal((await handlers.GET(req(freeMember))).status, 403);
  assert.equal((await handlers.POST(req(freeMember, { action: 'create-plan' }))).status, 403);

  const proMember = await fixture({ pro: true });
  const otherPro = await fixture({ pro: true });

  assert.equal((await handlers.POST(req(proMember, { action: 'create-plan' }, { origin: 'https://evil.invalid' }))).status, 403);

  const createdRes = await handlers.POST(req(proMember, {
    action: 'create-plan',
    symbol: 'S50Z26',
    side: 'LONG',
    contracts: 3,
    entryPrice: 895,
    stopLoss: 890,
    targetPrice: 905,
    status: 'open',
    strategyTag: '2R_PLAN',
    notes: 'Test plan',
  }));
  assert.equal(createdRes.status, 200);
  const createdJson = await createdRes.json();
  assert.equal(createdJson.plans.length, 1);
  const planId = createdJson.plans[0].id;

  // Live mark-to-market summary check
  const mtm = summarizeTfexPlans(createdJson.plans, { S50Z26: 900 });
  assert.equal(mtm.openCount, 1);
  assert.equal(mtm.unrealizedPnlThb, 3000);
  assert.equal(mtm.lockedImThb, 32550);

  // Another member cannot modify or delete this plan
  assert.equal((await handlers.POST(req(otherPro, { action: 'delete-plan', id: planId }))).status, 404);

  // Close trade with exit price -> calculates net realized P&L
  const closedRes = await handlers.POST(req(proMember, {
    action: 'update-plan',
    id: planId,
    status: 'closed',
    exitPrice: 905,
  }));
  assert.equal(closedRes.status, 200);
  const closedJson = await closedRes.json();
  assert.equal(closedJson.plans[0].status, 'closed');
  assert.equal(closedJson.plans[0].realizedPnlThb, (905 - 895) * 3 * 200 - 170 * 3);
  assert.equal(closedJson.summary.winRatePct, 100);

  // Save & load risk profile
  const profileRes = await handlers.POST(req(proMember, {
    action: 'save-risk-profile',
    equityThb: 500000,
    riskPct: 1.5,
    defaultProduct: 'GO',
    slPoints: 8,
    whatIf: { equityThb: 500000, s50Contracts: 4, goContracts: 1, s50Shock: -10 },
  }));
  assert.equal(profileRes.status, 200);
  const profileJson = await profileRes.json();
  assert.equal(profileJson.riskProfile.equityThb, 500000);
  assert.equal(profileJson.riskProfile.defaultProduct, 'GO');
  assert.equal(profileJson.riskProfile.whatIf.s50Contracts, 4);

  // Delete plan
  const delRes = await handlers.POST(req(proMember, { action: 'delete-plan', id: planId }));
  assert.equal(delRes.status, 200);
  assert.equal((await delRes.json()).plans.length, 0);
});

test.after(() => {
  sharedDatabase().close();
  rmSync(temporary, { recursive: true, force: true });
});
