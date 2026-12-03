import { WEEKLY_2R_TITLE_PREFIX } from './weekly-2r-rules.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { storage, operation as op } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { plazaGmKind, plazaRoleColumns } from './gm.mjs';
import { communityAccess } from './store.mjs';
import { readAppearance, spritePath, petSpritePath } from './appearance.mjs';
import { bangkokDayKey, levelFromDays } from './scan-level.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

const VALID_ID = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const VALID_ROOMS = new Set(['lounge', 'thai', 'dr', 'us', 'tfex', 'forex']);
const PUBLIC_PREVIEW_ROOMS = ['lounge', 'thai', 'dr'];
const VALID_MARKETS = new Set(['thai', 'dr', 'us', 'tfex', 'forex', 'general']);
const VALID_DIRECTIONS = new Set(['LONG', 'SHORT', 'NEUTRAL']);
const VALID_TIMEFRAMES = new Set(['15m', '1h', '4h', '1d', '1w']);
const VALID_STATUSES = new Set(['active', 'hit_tp', 'hit_sl', 'closed']);
const VALID_REACTIONS = new Set(['like', 'bullish', 'bearish', 'helpful']);

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pageNumber = value => Math.max(1, Math.min(100000, Math.floor(Number(value) || 1)));

function cleanText(value, max, min = 1) {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) {
    fail('INVALID_COMMUNITY_INPUT');
  }
  const masked = value.trim().replace(/\b\d(?:[ -]?\d){4,23}\b/g, digits => '••••' + digits.replace(/[ -]/g, '').slice(-4));
  if (masked.length < min) fail('INVALID_COMMUNITY_INPUT');
  return masked;
}

function optionalPrice(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 10_000_000) fail('INVALID_COMMUNITY_INPUT');
  return Number(num.toFixed(4));
}

function normalizeSymbol(value, market) {
  const raw = String(value || '').trim().toUpperCase();
  if (!raw && market === 'general') return 'MARKET';
  if (!/^[A-Z0-9./_-]{1,20}$/.test(raw)) fail('INVALID_COMMUNITY_INPUT');
  return raw;
}

function badgeForAuthor(row, staffMap) {
  if (row.authorRoles) return row.authorRoles;
  const roles = staffMap?.get(row.author_id) || [];
  if (roles.length) return 'TEAM';
  if (row.subscription_ends_at && Date.parse(row.subscription_ends_at) > Date.now()) return 'PRO VIP';
  return 'MEMBER';
}

function computeRiskReward(direction, entry, stopLoss, target) {
  if (!Number.isFinite(entry) || !Number.isFinite(stopLoss) || !Number.isFinite(target)) return null;
  if (direction === 'SHORT') {
    const risk = stopLoss - entry;
    const reward = entry - target;
    return risk > 0 && reward > 0 ? Number((reward / risk).toFixed(2)) : null;
  }
  const risk = entry - stopLoss;
  const reward = target - entry;
  return risk > 0 && reward > 0 ? Number((reward / risk).toFixed(2)) : null;
}

async function replayOp(actorId, operationId, payloadHash) {
  const previous = await storage.first(
    'SELECT actor_id, payload_hash, result_json FROM community_operations WHERE id=?',
    operationId
  );
  if (!previous) return null;
  if (previous.actor_id !== actorId || previous.payload_hash !== payloadHash) {
    fail('OPERATION_CONFLICT', 409);
  }
  return { ...JSON.parse(previous.result_json), replayed: true };
}

export async function listTradeIdeas(actor, filters = {}) {
  const access = await communityAccess(actor);
  const roomId = filters.roomId && filters.roomId !== 'all' ? String(filters.roomId) : null;
  if (roomId && !VALID_ROOMS.has(roomId)) fail('CHANNEL_NOT_FOUND', 404);
  if (roomId && !access.rooms && !PUBLIC_PREVIEW_ROOMS.includes(roomId)) {
    fail('MEMBERSHIP_REQUIRED', 403);
  }

  const market = filters.market && filters.market !== 'all' ? String(filters.market) : null;
  if (market && !VALID_MARKETS.has(market)) fail('INVALID_COMMUNITY_INPUT');

  const symbol = filters.symbol ? String(filters.symbol).trim().toUpperCase() : null;
  const q = filters.q ? String(filters.q).trim().toLowerCase().slice(0, 60) : null;
  const sort = ['latest', 'top', 'pinned'].includes(filters.sort) ? filters.sort : 'pinned';
  const bookmarkedOnly = filters.bookmarked === true || filters.bookmarked === '1';
  const mineOnly = filters.mine === true || filters.mine === '1';

  const clauses = ['i.hidden = 0'];
  const args = [];

  if (!access.rooms) {
    clauses.push(`i.room_id IN (${PUBLIC_PREVIEW_ROOMS.map(() => '?').join(',')})`);
    args.push(...PUBLIC_PREVIEW_ROOMS);
  }
  if (roomId) {
    clauses.push('i.room_id = ?');
    args.push(roomId);
  }
  if (market) {
    clauses.push('i.market = ?');
    args.push(market);
  }
  if (symbol) {
    clauses.push('i.symbol = ?');
    args.push(symbol);
  }
  if (mineOnly) {
    clauses.push('i.author_id = ?');
    args.push(access.member.id);
  }
  if (bookmarkedOnly) {
    clauses.push('EXISTS(SELECT 1 FROM community_idea_bookmarks b WHERE b.idea_id = i.id AND b.member_id = ?)');
    args.push(access.member.id);
  }
  if (q) {
    clauses.push('(LOWER(i.symbol) LIKE ? OR LOWER(i.title) LIKE ? OR LOWER(i.thesis) LIKE ?)');
    const like = `%${q}%`;
    args.push(like, like, like);
  }

  const where = clauses.join(' AND ');
  const pageSize = 10;
  const totalRow = await storage.first(`SELECT COUNT(*) AS n FROM community_trade_ideas i WHERE ${where}`, ...args);
  const total = Number(totalRow?.n || 0);
  const page = Math.min(pageNumber(filters.page), Math.ceil(total / pageSize) || 1);
  const offset = (page - 1) * pageSize;

  const orderBy = sort === 'top'
    ? '(SELECT COUNT(*) FROM community_idea_reactions r WHERE r.idea_id = i.id) DESC, i.created_at DESC'
    : sort === 'latest'
      ? 'i.created_at DESC'
      : 'i.pinned DESC, i.created_at DESC';

  const rows = await storage.all(
    `SELECT i.*, EXISTS(SELECT 1 FROM community_weekly_2r_plans p WHERE p.idea_id=i.id) AS auto_settlement, m.display_name AS author_name, m.picture_url AS author_picture, m.subscription_ends_at, ${plazaRoleColumns},
       (SELECT a.appearance FROM community_avatars a WHERE a.member_id = i.author_id) AS author_appearance,
       (SELECT COUNT(*) FROM community_scan_days d WHERE d.member_id = i.author_id) AS author_days,
       (SELECT COUNT(*) FROM community_idea_comments c WHERE c.idea_id = i.id AND c.hidden = 0) AS comment_count,
       EXISTS(SELECT 1 FROM community_idea_bookmarks b WHERE b.idea_id = i.id AND b.member_id = ?) AS bookmarked
     FROM community_trade_ideas i
     JOIN members m ON m.id = i.author_id
     WHERE ${where}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    access.member.id, ...args, pageSize, offset
  );

  const staffRows = await storage.all('SELECT member_id, role FROM community_staff');
  const staffMap = new Map();
  for (const s of staffRows) {
    if (!staffMap.has(s.member_id)) staffMap.set(s.member_id, []);
    staffMap.get(s.member_id).push(s.role);
  }

  const ideaIds = rows.map(r => r.id);
  const reactionCounts = new Map();
  const ownReactions = new Map();

  if (ideaIds.length) {
    const placeholders = ideaIds.map(() => '?').join(',');
    const reactionRows = await storage.all(
      `SELECT idea_id, reaction, COUNT(*) AS n FROM community_idea_reactions WHERE idea_id IN (${placeholders}) GROUP BY idea_id, reaction`,
      ...ideaIds
    );
    for (const r of reactionRows) {
      if (!reactionCounts.has(r.idea_id)) reactionCounts.set(r.idea_id, { like: 0, bullish: 0, bearish: 0, helpful: 0 });
      reactionCounts.get(r.idea_id)[r.reaction] = Number(r.n || 0);
    }
    const mineReactionRows = await storage.all(
      `SELECT idea_id, reaction FROM community_idea_reactions WHERE member_id = ? AND idea_id IN (${placeholders})`,
      access.member.id, ...ideaIds
    );
    for (const r of mineReactionRows) {
      if (!ownReactions.has(r.idea_id)) ownReactions.set(r.idea_id, []);
      ownReactions.get(r.idea_id).push(r.reaction);
    }
  }

  const ideas = rows.map(row => {
    const av = readAppearance(row.author_appearance, plazaGmKind(row.author_id, row));
    const lvl = levelFromDays(row.author_days);
    return {
      id: row.id,
      roomId: row.room_id,
      market: row.market,
      symbol: row.symbol,
      direction: row.direction,
      timeframe: row.timeframe,
      entryPrice: row.entry_price,
      stopLoss: row.stop_loss,
      targetPrice: row.target_price,
      rrRatio: computeRiskReward(row.direction, row.entry_price, row.stop_loss, row.target_price),
      title: row.title,
      thesis: row.thesis,
      status: row.status,
      pinned: Boolean(row.pinned),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      own: row.author_id === access.member.id,
      autoSettlement: Boolean(row.auto_settlement),
      authorName: av.alias || row.author_name,
      authorPicture: row.author_picture || null,
      authorSprite: spritePath(av),
      authorPetSprite: petSpritePath(av.pet),
      authorLevel: lvl.level,
      authorCostume: av.costume,
      authorBadge: badgeForAuthor(row, staffMap),
      commentCount: Number(row.comment_count || 0),
      bookmarked: Boolean(row.bookmarked),
      reactions: reactionCounts.get(row.id) || { like: 0, bullish: 0, bearish: 0, helpful: 0 },
      ownReactions: ownReactions.get(row.id) || [],
    };
  });

  const [hotSymbols, topContributors, totalStats] = await Promise.all([
    storage.all(
      `SELECT symbol, market, COUNT(*) AS count
       FROM community_trade_ideas
       WHERE hidden = 0
       GROUP BY symbol, market
       ORDER BY count DESC, MAX(created_at) DESC
       LIMIT 8`
    ),
    storage.all(
      `SELECT m.display_name AS name, m.picture_url AS picture,
         COUNT(DISTINCT i.id) AS ideas,
         COUNT(r.idea_id) AS reactions
       FROM community_trade_ideas i
       JOIN members m ON m.id = i.author_id
       LEFT JOIN community_idea_reactions r ON r.idea_id = i.id
       WHERE i.hidden = 0
       GROUP BY i.author_id
       ORDER BY ideas DESC, reactions DESC
       LIMIT 5`
    ),
    storage.first(
      `SELECT COUNT(*) AS totalIdeas,
         (SELECT COUNT(*) FROM community_idea_comments WHERE hidden = 0) AS totalComments
       FROM community_trade_ideas WHERE hidden = 0`
    ),
  ]);

  return {
    access: {
      rooms: access.rooms,
      admin: access.admin,
      roles: access.roles,
      team: access.admin || access.roles.length > 0,
    },
    ideas,
    total,
    page,
    pageSize,
    stats: {
      totalIdeas: Number(totalStats?.totalIdeas || 0),
      totalComments: Number(totalStats?.totalComments || 0),
      hotSymbols: hotSymbols.map(s => ({ symbol: s.symbol, market: s.market, count: Number(s.count || 0) })),
      topContributors: topContributors.map(c => ({
        name: c.name,
        picture: c.picture || null,
        ideas: Number(c.ideas || 0),
        reactions: Number(c.reactions || 0),
      })),
    },
  };
}

export async function getTradeIdeaDetail(actor, ideaId) {
  const access = await communityAccess(actor);
  if (!VALID_ID(ideaId)) fail('IDEA_NOT_FOUND', 404);
  const row = await storage.first(
    `SELECT i.*, EXISTS(SELECT 1 FROM community_weekly_2r_plans p WHERE p.idea_id=i.id) AS auto_settlement, m.display_name AS author_name, m.picture_url AS author_picture, m.subscription_ends_at
     FROM community_trade_ideas i
     JOIN members m ON m.id = i.author_id
     WHERE i.id = ? AND i.hidden = 0`,
    ideaId
  );
  if (!row) fail('IDEA_NOT_FOUND', 404);
  if (!access.rooms && !PUBLIC_PREVIEW_ROOMS.includes(row.room_id)) {
    fail('MEMBERSHIP_REQUIRED', 403);
  }

  const [commentRows, staffRows, reactionRows, mineRows, bookmarkRow] = await Promise.all([
    storage.all(
      `SELECT c.id, c.author_id, c.body, c.created_at, m.display_name AS author_name, m.picture_url AS author_picture, m.subscription_ends_at
       FROM community_idea_comments c
       JOIN members m ON m.id = c.author_id
       WHERE c.idea_id = ? AND c.hidden = 0
       ORDER BY c.created_at ASC
       LIMIT 100`,
      ideaId
    ),
    storage.all('SELECT member_id, role FROM community_staff'),
    storage.all('SELECT reaction, COUNT(*) AS n FROM community_idea_reactions WHERE idea_id = ? GROUP BY reaction', ideaId),
    storage.all('SELECT reaction FROM community_idea_reactions WHERE idea_id = ? AND member_id = ?', ideaId, access.member.id),
    storage.first('SELECT 1 AS ok FROM community_idea_bookmarks WHERE idea_id = ? AND member_id = ?', ideaId, access.member.id),
  ]);

  const staffMap = new Map();
  for (const s of staffRows) {
    if (!staffMap.has(s.member_id)) staffMap.set(s.member_id, []);
    staffMap.get(s.member_id).push(s.role);
  }

  const reactions = { like: 0, bullish: 0, bearish: 0, helpful: 0 };
  for (const r of reactionRows) reactions[r.reaction] = Number(r.n || 0);

  return {
    idea: {
      id: row.id,
      roomId: row.room_id,
      market: row.market,
      symbol: row.symbol,
      direction: row.direction,
      timeframe: row.timeframe,
      entryPrice: row.entry_price,
      stopLoss: row.stop_loss,
      targetPrice: row.target_price,
      rrRatio: computeRiskReward(row.direction, row.entry_price, row.stop_loss, row.target_price),
      title: row.title,
      thesis: row.thesis,
      status: row.status,
      pinned: Boolean(row.pinned),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      own: row.author_id === access.member.id,
      autoSettlement: Boolean(row.auto_settlement),
      authorName: row.author_name,
      authorPicture: row.author_picture || null,
      authorBadge: badgeForAuthor(row, staffMap),
      bookmarked: Boolean(bookmarkRow),
      reactions,
      ownReactions: mineRows.map(r => r.reaction),
    },
    comments: commentRows.map(c => ({
      id: c.id,
      body: c.body,
      createdAt: c.created_at,
      own: c.author_id === access.member.id,
      authorName: c.author_name,
      authorPicture: c.author_picture || null,
      authorBadge: badgeForAuthor(c, staffMap),
    })),
  };
}

export async function mutateTradeIdeas(actor, body = {}) {
  const access = await communityAccess(actor);
  const actorId = access.member.id;
  const now = new Date().toISOString();
  const action = body?.action;

  if (action === 'create-idea') {
    if (!access.rooms) fail('MEMBERSHIP_REQUIRED', 403);
    if (!VALID_ID(body.operationId)) fail('INVALID_REQUEST_ID');
    const roomId = String(body.roomId || 'tfex');
    if (!VALID_ROOMS.has(roomId)) fail('CHANNEL_NOT_FOUND', 404);
    const room = await storage.first('SELECT * FROM community_rooms WHERE id=?', roomId);
    if (!room) fail('CHANNEL_NOT_FOUND', 404);
    if (room.locked && !access.admin) fail('ROOM_LOCKED', 409);

    const market = VALID_MARKETS.has(body.market) ? body.market : (roomId === 'lounge' ? 'general' : roomId);
    const symbol = normalizeSymbol(body.symbol, market);
    const direction = String(body.direction || 'LONG').toUpperCase();
    if (!VALID_DIRECTIONS.has(direction)) fail('INVALID_COMMUNITY_INPUT');
    const timeframe = VALID_TIMEFRAMES.has(body.timeframe) ? body.timeframe : '1d';
    const entryPrice = optionalPrice(body.entryPrice);
    const stopLoss = optionalPrice(body.stopLoss);
    const targetPrice = optionalPrice(body.targetPrice);
    const title = cleanText(body.title, 120, 3);
    if (title.startsWith(WEEKLY_2R_TITLE_PREFIX)) fail('RESERVED_2R_TITLE');
    const thesis = cleanText(body.thesis, 2000, 5);

    const fundamental = body.rpgReview === 'fundamental';
    if (fundamental && (roomId !== 'thai' || market !== 'thai' || !['1d', '1w'].includes(timeframe) || thesis.length < 20)) {
      fail('INVALID_COMMUNITY_INPUT');
    }
    const normalized = { action, roomId, market, symbol, direction, timeframe, entryPrice, stopLoss, targetPrice, title, thesis,
      ...(fundamental ? { rpgReview: 'fundamental' } : {}) };
    const digest = hash(normalized);
    const prev = await replayOp(actorId, body.operationId, digest);
    if (prev) return prev;

    const result = { ok: true, ideaId: body.operationId };
    await storage.batch([
      op(
        `INSERT INTO community_trade_ideas(
          id, room_id, author_id, market, symbol, direction, timeframe,
          entry_price, stop_loss, target_price, title, thesis, status, pinned, hidden, created_at, updated_at${fundamental ? ', rpg_review' : ''}
        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'active',0,0,?,?${fundamental ? ", 'fundamental'" : ''}) ON CONFLICT(id) DO NOTHING`,
        body.operationId, roomId, actorId, market, symbol, direction, timeframe,
        entryPrice, stopLoss, targetPrice, title, thesis, now, now
      ),
      op(
        `INSERT INTO community_operations(id, actor_id, action, payload_hash, result_json, details_json, created_at)
         VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
        body.operationId, actorId, action, digest, JSON.stringify(result), JSON.stringify({ roomId, symbol, market }), now
      ),
    ]);
    return result;
  }

  if (action === 'comment-idea') {
    if (!access.rooms) fail('MEMBERSHIP_REQUIRED', 403);
    if (!VALID_ID(body.operationId)) fail('INVALID_REQUEST_ID');
    if (!VALID_ID(body.ideaId)) fail('IDEA_NOT_FOUND', 404);
    const idea = await storage.first('SELECT * FROM community_trade_ideas WHERE id=? AND hidden=0', body.ideaId);
    if (!idea) fail('IDEA_NOT_FOUND', 404);
    const commentBody = cleanText(body.body, 1000, 1);

    const normalized = { action, ideaId: body.ideaId, body: commentBody };
    const digest = hash(normalized);
    const prev = await replayOp(actorId, body.operationId, digest);
    if (prev) return prev;

    const result = { ok: true, commentId: body.operationId };
    await storage.batch([
      op(
        `INSERT INTO community_idea_comments(id, idea_id, author_id, body, hidden, created_at)
         VALUES(?,?,?,?,0,?) ON CONFLICT(id) DO NOTHING`,
        body.operationId, body.ideaId, actorId, commentBody, now
      ),
      op('UPDATE community_trade_ideas SET updated_at=? WHERE id=?', now, body.ideaId),
      op(
        `INSERT INTO community_operations(id, actor_id, action, payload_hash, result_json, details_json, created_at)
         VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
        body.operationId, actorId, action, digest, JSON.stringify(result), JSON.stringify({ ideaId: body.ideaId }), now
      ),
    ]);
    return result;
  }

  if (action === 'react-idea') {
    if (!VALID_ID(body.ideaId)) fail('IDEA_NOT_FOUND', 404);
    const reaction = String(body.reaction || 'like');
    if (!VALID_REACTIONS.has(reaction)) fail('INVALID_COMMUNITY_INPUT');
    const idea = await storage.first('SELECT id, room_id FROM community_trade_ideas WHERE id=? AND hidden=0', body.ideaId);
    if (!idea) fail('IDEA_NOT_FOUND', 404);
    if (!access.rooms && !PUBLIC_PREVIEW_ROOMS.includes(idea.room_id)) fail('MEMBERSHIP_REQUIRED', 403);

    const existing = await storage.first(
      'SELECT 1 AS ok FROM community_idea_reactions WHERE idea_id=? AND member_id=? AND reaction=?',
      body.ideaId, actorId, reaction
    );
    if (existing) {
      await storage.run(
        'DELETE FROM community_idea_reactions WHERE idea_id=? AND member_id=? AND reaction=?',
        body.ideaId, actorId, reaction
      );
      return { ok: true, active: false, reaction };
    }
    await storage.run(
      'INSERT INTO community_idea_reactions(idea_id, member_id, reaction, created_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING',
      body.ideaId, actorId, reaction, now
    );
    return { ok: true, active: true, reaction };
  }

  if (action === 'bookmark-idea') {
    if (!VALID_ID(body.ideaId)) fail('IDEA_NOT_FOUND', 404);
    const idea = await storage.first('SELECT id, room_id FROM community_trade_ideas WHERE id=? AND hidden=0', body.ideaId);
    if (!idea) fail('IDEA_NOT_FOUND', 404);
    if (!access.rooms && !PUBLIC_PREVIEW_ROOMS.includes(idea.room_id)) fail('MEMBERSHIP_REQUIRED', 403);

    const existing = await storage.first(
      'SELECT 1 AS ok FROM community_idea_bookmarks WHERE member_id=? AND idea_id=?',
      actorId, body.ideaId
    );
    if (existing) {
      await storage.run('DELETE FROM community_idea_bookmarks WHERE member_id=? AND idea_id=?', actorId, body.ideaId);
      return { ok: true, bookmarked: false };
    }
    await storage.run(
      'INSERT INTO community_idea_bookmarks(member_id, idea_id, created_at) VALUES(?,?,?) ON CONFLICT DO NOTHING',
      actorId, body.ideaId, now
    );
    return { ok: true, bookmarked: true };
  }

  if (action === 'update-idea-status') {
    if (!VALID_ID(body.ideaId)) fail('IDEA_NOT_FOUND', 404);
    if (!VALID_STATUSES.has(body.status)) fail('INVALID_STATUS');
    const idea = await storage.first('SELECT * FROM community_trade_ideas WHERE id=?', body.ideaId);
    if (!idea) fail('IDEA_NOT_FOUND', 404);
    if (idea.author_id !== actorId && !access.admin) fail('FORBIDDEN', 403);
    if (await storage.first('SELECT 1 FROM community_weekly_2r_plans WHERE idea_id=?', idea.id)) {
      fail('WEEKLY_2R_STATUS_AUTOMATIC', 409);
    }
    await storage.run('UPDATE community_trade_ideas SET status=?, updated_at=? WHERE id=?', body.status, now, body.ideaId);
    return { ok: true, status: body.status };
  }

  if (action === 'pin-idea' || action === 'moderate-idea') {
    if (!access.admin && !access.roles.length) fail('FORBIDDEN', 403);
    if (!VALID_ID(body.ideaId)) fail('IDEA_NOT_FOUND', 404);
    const idea = await storage.first('SELECT id FROM community_trade_ideas WHERE id=?', body.ideaId);
    if (!idea) fail('IDEA_NOT_FOUND', 404);
    if (action === 'pin-idea') {
      const pinned = body.pinned ? 1 : 0;
      await storage.run('UPDATE community_trade_ideas SET pinned=?, updated_at=? WHERE id=?', pinned, now, body.ideaId);
      return { ok: true, pinned: Boolean(pinned) };
    }
    const hidden = body.hidden ? 1 : 0;
    await storage.run('UPDATE community_trade_ideas SET hidden=?, updated_at=? WHERE id=?', hidden, now, body.ideaId);
    return { ok: true, hidden: Boolean(hidden) };
  }

  if (action === 'delete-idea') {
    if (!VALID_ID(body.ideaId)) fail('IDEA_NOT_FOUND', 404);
    const idea = await storage.first('SELECT id, author_id FROM community_trade_ideas WHERE id=?', body.ideaId);
    if (!idea) fail('IDEA_NOT_FOUND', 404);
    if (idea.author_id !== actorId && !access.admin) fail('FORBIDDEN', 403);
    await storage.run('DELETE FROM community_trade_ideas WHERE id=?', body.ideaId);
    return { ok: true, deleted: true, id: body.ideaId };
  }

  fail('INVALID_ACTION');
}
