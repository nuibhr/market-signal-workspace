import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';

const temporary = mkdtempSync(join(tmpdir(), 'nugaom-community-ideas-'));
process.env.DATABASE_PATH = join(temporary, 'fixture.sqlite');
process.env.SESSION_SECRET = 'fixture-session-'.repeat(5);
process.env.PORTFOLIO_HASH_SECRET = 'fixture-portfolio-'.repeat(5);
process.env.ADMIN_LINE_IDS = 'U' + 'a'.repeat(32);

const { storage } = await import('../storage/database.mjs');
const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { upsertLineMember, createSession, sessionMember } = await import('../membership/store.mjs');
const { createCommunityIdeasHandlers } = await import('./ideas-handlers.mjs');

const origin = 'https://community.fixture.invalid';
const handlers = createCommunityIdeasHandlers({
  currentMember: request => sessionMember(request.headers.get('cookie')?.match(/(?:^|;\s*)nugaom_session=([^;]+)/)?.[1]),
  sameOrigin: request => request.headers.get('origin') === origin,
});

async function fixture({ pro = false, admin = false } = {}) {
  const member = await upsertLineMember({
    lineId: admin ? process.env.ADMIN_LINE_IDS : 'U' + randomBytes(16).toString('hex'),
    displayName: admin ? 'Admin User' : pro ? 'Pro Trader' : 'Free User',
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

function req(actor, query = '', body, headers = {}) {
  return new Request(`${origin}/api/community/ideas${query}`, {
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

test('Community Trade Ideas supports CRUD, idempotency, privacy masking, reactions, bookmarks, comments and tier gating', async () => {
  assert.equal((await handlers.GET(req(null))).status, 401);

  const admin = await fixture({ admin: true });
  const pro = await fixture({ pro: true });
  const free = await fixture({ pro: false });

  // Free/Trial user cannot post trade ideas or read TFEX room directly
  assert.equal((await handlers.GET(req(free, '?roomId=tfex'))).status, 403);
  assert.equal((await handlers.POST(req(free, '', {
    action: 'create-idea',
    operationId: randomUUID(),
    roomId: 'thai',
    market: 'thai',
    symbol: 'PTT',
    direction: 'LONG',
    title: 'Test free post',
    thesis: 'Should be rejected for non-VIP',
  }))).status, 403);

  // PRO VIP creates a TFEX idea with idempotent operationId and sensitive digits masked
  const opId = randomUUID();
  const createBody = {
    action: 'create-idea',
    operationId: opId,
    roomId: 'tfex',
    market: 'tfex',
    symbol: 's50z26',
    direction: 'LONG',
    timeframe: '4h',
    entryPrice: 895,
    stopLoss: 890,
    targetPrice: 905,
    title: 'S50Z26 Breakout Setup',
    thesis: 'Pullback to EMA20 with account 1234567890 masked',
  };
  const res1 = await handlers.POST(req(pro, '', createBody));
  assert.equal(res1.status, 200);
  const res2 = await handlers.POST(req(pro, '', createBody));
  assert.equal(res2.status, 200);
  assert.equal((await res2.json()).replayed, true);

  // PRO VIP creates a Thai equity idea visible to free users in preview
  await handlers.POST(req(pro, '', {
    action: 'create-idea',
    operationId: randomUUID(),
    roomId: 'thai',
    market: 'thai',
    symbol: 'PTT',
    direction: 'LONG',
    timeframe: '1d',
    entryPrice: 34.5,
    stopLoss: 33.0,
    targetPrice: 37.5,
    title: 'PTT Stage 2 Base',
    thesis: 'Strong institutional accumulation above EMA50',
  }));

  const freeFeed = await (await handlers.GET(req(free, '?roomId=all'))).json();
  assert.equal(freeFeed.ideas.length, 1);
  assert.equal(freeFeed.ideas[0].symbol, 'PTT');

  const proFeed = await (await handlers.GET(req(pro, '?roomId=tfex'))).json();
  assert.equal(proFeed.ideas.length, 1);
  const tfexIdea = proFeed.ideas[0];
  assert.equal(tfexIdea.symbol, 'S50Z26');
  assert.equal(tfexIdea.rrRatio, 2);
  assert.ok(tfexIdea.thesis.includes('••••7890'));
  assert.ok(!tfexIdea.thesis.includes('1234567890'));

  // Reactions, bookmarks, comments
  await handlers.POST(req(pro, '', { action: 'react-idea', ideaId: tfexIdea.id, reaction: 'bullish' }));
  await handlers.POST(req(pro, '', { action: 'bookmark-idea', ideaId: tfexIdea.id }));
  await handlers.POST(req(pro, '', { action: 'comment-idea', operationId: randomUUID(), ideaId: tfexIdea.id, body: 'Waiting for volume confirmation' }));

  const detail = await (await handlers.GET(req(pro, `?id=${tfexIdea.id}`))).json();
  assert.equal(detail.idea.reactions.bullish, 1);
  assert.equal(detail.idea.bookmarked, true);
  assert.equal(detail.comments.length, 1);

  // Admin pins & author marks hit_tp
  assert.equal((await handlers.POST(req(pro, '', { action: 'pin-idea', ideaId: tfexIdea.id, pinned: true }))).status, 403);
  assert.equal((await handlers.POST(req(admin, '', { action: 'pin-idea', ideaId: tfexIdea.id, pinned: true }))).status, 200);
  assert.equal((await handlers.POST(req(pro, '', { action: 'update-idea-status', ideaId: tfexIdea.id, status: 'hit_tp' }))).status, 200);

  const after = await (await handlers.GET(req(pro, `?id=${tfexIdea.id}`))).json();
  assert.equal(after.idea.pinned, true);
  assert.equal(after.idea.status, 'hit_tp');

  // Hot symbols & stats present
  assert.ok(proFeed.stats.hotSymbols.some(s => s.symbol === 'S50Z26'));
});

test.after(() => {
  sharedDatabase().close();
  rmSync(temporary, { recursive: true, force: true });
});
