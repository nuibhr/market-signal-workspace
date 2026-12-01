import { gearSlots } from './gear.mjs';
import { ownedPlazaItems } from './gear-store.mjs';
import { storage } from '../storage/database.mjs';
import { withBilling } from '../billing/store.mjs';
import { membershipFor } from '../membership/rights.mjs';
import { isDemoIdentity } from '../membership/demo-policy.mjs';
import { isAdmin } from '../membership/store.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { COMMUNITY_ROOM_SEEDS } from './rooms.mjs';
import {
  computePrestigeRank,
  defaultAppearance,
  canWearGear,
  isCostumeUnlocked,
  isJobUnlocked,
  isPetUnlocked,
  isTitleUnlocked,
  normalizeAppearance,
  plazaGmName,
  petSpritePath,
  readAppearance,
  spritePath,
  validAppearance,
} from './appearance.mjs';
import { bangkokDayKey, levelFromDays } from './scan-level.mjs';
import { listWalkers } from './presence.mjs';
import { plazaGmKind, isPlazaGm, plazaRoleColumns, resolveGmIdentity } from './gm.mjs';
import { listRoRooms } from './ro-rooms.mjs';
import { getMemberEconomyState, getWeekly2RLeaderboard, SHOP_PERKS } from './economy.mjs';
import { getPetCompanionState, getTopPetCompanions } from './pets.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

// Coordinates on the expanded 3200x2100 Grand Trader Plaza v2 world map (aligned with physical stalls!)
export const STALL_LAYOUT = [
  { id: 'thai', kind: 'room', label: 'ซุ้มหุ้นไทย', short: 'SET / mai', accent: '#34d399', x: 11, y: 31, href: '/thai' },
  { id: 'lounge', kind: 'room', label: 'ศาลาหนุ่มนักออม', short: 'คุยชิล / ถามโค้ช', accent: '#c084fc', x: 24, y: 21, href: '/account' },
  { id: 'dr', kind: 'room', label: 'ซุ้ม DR โลก', short: 'DR80 / DR23', accent: '#f5c26b', x: 38, y: 15, href: '/dr' },
  { id: 'tfex', kind: 'room', label: 'ลาน TFEX', short: 'S50 / GO / SVF', accent: '#fb923c', x: 62, y: 16, href: '/tfex' },
  { id: 'us', kind: 'room', label: 'ซุ้ม Wall Street', short: 'US & ETF', accent: '#38bdf8', x: 89, y: 34, href: '/us' },
  { id: 'news_event', kind: 'news_event', label: '📻 ซุ้มข่าวเสียงสด', short: 'ข่าวหุ้น + เสียง AI', accent: '#f472b6', x: 74, y: 49, href: '/calendar' },
];

const DEFAULT_EVENTS = [
  {
    id: 'ev-pet-care',
    title: '🐾 กิจกรรมเลี้ยงสัตว์คู่ใจประจำลาน',
    summary: 'ลูบหัว ให้อาหาร และฝึกสกิลให้น้องเหมียว/นกฮูก/ลูกกระทิง สะสม EXP อัปเลเวล & รับโบนัส 10 เหรียญต่อวัน',
    category: 'challenge',
    coinReward: 10,
  },
  {
    id: 'ev-vip-broker',
    title: '👑 กิจกรรมเปิดพอร์ต 3 โบรกเกอร์พันธมิตร VIP ฟรี',
    summary: 'เปิดพอร์ตหรือแจ้งเลขพอร์ตกับ บล.เอเอสแอล (050), ทรีนีตี้ (022) หรือ พาย (003) รับชุดแม่ทัพทองคำ + กระทิงทอง Stage 2 + ห้อง Telegram VIP ฟรี',
    category: 'partner',
    badgeReward: '👑 ชุดแม่ทัพทองคำ + กระทิงทอง',
    coinReward: 0,
  },
  {
    id: 'ev-7day-streak',
    title: '🔥 เช็กอินสะสมวันใช้งาน',
    summary: 'รับ 10 เหรียญจากการเช็กอินประจำวัน เมื่อยอดวันใช้งานครบทุก 7 วัน รับโบนัสเพิ่ม 50 เหรียญ',
    category: 'streak',
    coinReward: 10,
  },
];

const RESIDENT_SLOTS = [
  { x: 25, y: 35 },
  { x: 75, y: 35 },
  { x: 31, y: 69 },
  { x: 69, y: 69 },
  { x: 37, y: 78 },
  { x: 63, y: 78 },
  { x: 37, y: 29 },
  { x: 63, y: 29 },
];

const GUIDE_RESIDENTS = [
  {
    id: 'guide-thai',
    isGuide: true,
    alias: 'ขุนแผนสแกนหุ้น',
    badge: 'ไกด์หุ้นไทย',
    level: 8,
    isVip: true,
    rank: { tier: 'diamond', emblem: '💎', label: 'ระดับเพชร', color: '#38bdf8' },
    appearance: { character: 'veteran', job: 'portfolio_commander', costume: 'commander', pose: 'standing', pet: 'bull', title: 'เจ้าแห่งกระทิง Stage 2', alias: 'ขุนแผนสแกนหุ้น', bubble: 'เช็กหุ้น Stage 2 วันนี้กันยังครับ?' },
  },
  {
    id: 'guide-dr',
    isGuide: true,
    alias: 'มะลิถือ DR',
    badge: 'ไกด์ DR โลก',
    level: 5,
    isVip: false,
    rank: { tier: 'gold', emblem: '🥇', label: 'ระดับทอง', color: '#f5c26b' },
    appearance: { character: 'lady', job: 'dr_ranger', costume: 'knight', pose: 'standing', pet: 'owl', title: 'นักแม่นเป้า 2R', alias: 'มะลิถือ DR', bubble: 'เทียบ Fair Value DR80 ก่อนเข้า!' },
  },
  {
    id: 'guide-tfex',
    isGuide: true,
    alias: 'ต้นกล้าควอนต์',
    badge: 'ไกด์ TFEX',
    level: 4,
    isVip: false,
    rank: { tier: 'silver', emblem: '🥈', label: 'ระดับเงิน', color: '#cbd5e1' },
    appearance: { character: 'alchemist', job: 'quant_alchemist', costume: 'scholar', pose: 'standing', pet: 'cat', title: 'เซียนวิเคราะห์ประจำลาน', alias: 'ต้นกล้าควอนต์', bubble: 'ตั้ง SL คุมความเสี่ยงทุกไม้ก่อนเสมอ' },
  },
  {
    id: 'guide-saver',
    isGuide: true,
    alias: 'ลมเหนือสายออม',
    badge: 'ไกด์นักออม',
    level: 2,
    isVip: false,
    rank: { tier: 'bronze', emblem: '🥉', label: 'ระดับทองแดง', color: '#fb923c' },
    appearance: { character: 'glasses', job: 'dividend_sage', costume: 'traveler', pose: 'standing', pet: 'none', title: 'นักเดินทางมือใหม่', alias: 'ลมเหนือสายออม', bubble: 'มือใหม่เดินมาคุยที่ศาลาได้เลยนะ' },
  },
];

async function resolveMemberContext(actor) {
  if (!actor) return null;
  const raw = await storage.first('SELECT * FROM members WHERE id=?', actor.id);
  if (!raw) return null;
  const member = await withBilling(raw);
  const rights = membershipFor(member);
  const admin = isAdmin(member);
  const roles = (await storage.all('SELECT role FROM community_staff WHERE member_id=?', member.id)).map(r => r.role);
  const gm = await resolveGmIdentity(member);
  const team = admin || roles.length > 0;
  const isVip = admin || team || gm.isGm || (rights.tier === 'subscriber' && (rights.planId === 'pro' || !rights.planId));
  const canInteract = admin || team || gm.isGm || Boolean(rights.capabilities.communityPosting);
  const canPost = canInteract && !member.demo;
  return { member, rights, admin, roles, team, gm, isVip, canInteract, canPost };
}

export async function getMemberAvatarsMap(memberIds = []) {
  const unique = [...new Set(memberIds.filter(Boolean))];
  if (!unique.length) return new Map();
  const placeholders = unique.map(() => '?').join(',');
  const [avatarRows, dayRows] = await Promise.all([
    storage.all(`SELECT a.member_id, a.appearance, a.seen, ${plazaRoleColumns} FROM community_avatars a JOIN members m ON m.id=a.member_id WHERE a.member_id IN (${placeholders})`, ...unique),
    storage.all(`SELECT member_id, COUNT(*) AS days FROM community_scan_days WHERE member_id IN (${placeholders}) GROUP BY member_id`, ...unique),
  ]);
  const daysMap = new Map(dayRows.map(r => [r.member_id, Number(r.days || 0)]));
  const map = new Map();
  for (const id of unique) {
    const row = avatarRows.find(a => a.member_id === id);
    const appearance = readAppearance(row?.appearance, plazaGmKind(id, row));
    const lvl = levelFromDays(daysMap.get(id) || 0);
    map.set(id, {
      appearance,
      sprite: spritePath(appearance),
      petSprite: petSpritePath(appearance.pet),
      alias: appearance.alias || null,
      title: appearance.title,
      level: lvl.level,
      days: lvl.days,
      seen: row?.seen ? Number(row.seen) : null,
    });
  }
  return map;
}

export async function creditActivePlazaDay(memberId, now = Date.now()) {
  if (!memberId) return { newlyCredited: false };
  const today = bangkokDayKey(now);
  const res = await storage.run(
    'INSERT OR IGNORE INTO community_scan_days(member_id, scan_day) VALUES (?, ?)',
    memberId,
    today
  );
  const existingAvatar = await storage.first('SELECT member_id FROM community_avatars WHERE member_id=?', memberId);
  if (existingAvatar) {
    await storage.run('UPDATE community_avatars SET seen=? WHERE member_id=?', now, memberId);
  }
  return { newlyCredited: Number(res?.changes || 0) > 0, today };
}

function marketHref(market, symbol) {
  const m = String(market || 'thai').toLowerCase();
  const q = symbol ? `?symbol=${encodeURIComponent(symbol)}` : '';
  if (m === 'dr') return `/dr${q}`;
  if (m === 'us') return `/us${q}`;
  if (m === 'tfex') return `/tfex${q}`;
  return `/thai${q}`;
}

async function loadRealScannerBillboard() {
  const items = [];
  const seen = new Set();

  // 1. Real AutoPick scanner signals
  try {
    const autoPicks = await storage.all(
      `SELECT symbol, market, status, entry_price, published_at
       FROM auto_pick_signals
       ORDER BY published_at DESC
       LIMIT 6`
    );
    for (const row of autoPicks) {
      const key = `${row.market}:${row.symbol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        source: 'AutoPick',
        symbol: row.symbol,
        market: row.market,
        label: row.status === 'entered' ? 'เข้าแผนแล้ว' : 'สัญญาณสแกนล่าสุด',
        metric: row.entry_price ? `Entry ${Number(row.entry_price).toFixed(2)}` : row.status,
        href: marketHref(row.market, row.symbol),
        asOf: row.published_at,
      });
    }
  } catch {}

  // 2. Real Signal Desk signals
  try {
    const deskRows = await storage.all(
      `SELECT symbol, market, mode, status, updated_at
       FROM signal_desk_signals
       ORDER BY updated_at DESC
       LIMIT 6`
    );
    for (const row of deskRows) {
      const key = `${row.market}:${row.symbol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        source: 'Signal Desk',
        symbol: row.symbol,
        market: row.market,
        label: `${row.mode || 'swing'} · ${row.status}`,
        metric: row.status,
        href: marketHref(row.market, row.symbol),
        asOf: row.updated_at,
      });
    }
  } catch {}

  // 3. Real Analyst Research Consensus records
  try {
    const consensusRows = await storage.all(
      `SELECT symbol, market, target_price, currency, recommendation_norm, recommendation_raw, analyst_count, retrieved_at
       FROM research_consensus_records
       ORDER BY retrieved_at DESC
       LIMIT 8`
    );
    for (const row of consensusRows) {
      const key = `${row.market}:${row.symbol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rec = String(row.recommendation_norm || row.recommendation_raw || 'consensus').replace(/_/g, ' ').toUpperCase();
      items.push({
        source: 'Research Consensus',
        symbol: row.symbol,
        market: row.market,
        label: rec,
        metric: row.target_price ? `เป้า ${Number(row.target_price).toFixed(2)} ${row.currency || ''}`.trim() : rec,
        href: marketHref(row.market, row.symbol),
        asOf: row.retrieved_at,
      });
    }
  } catch {}

  return items.slice(0, 8);
}

async function loadDailyPoll(dayKey, memberId = null) {
  try {
    const rows = await storage.all(
      'SELECT vote, COUNT(*) AS n FROM community_daily_polls WHERE day_key=? GROUP BY vote',
      dayKey
    );
    const tally = { bull: 0, bear: 0, sideway: 0 };
    for (const r of rows) {
      if (r.vote in tally) tally[r.vote] = Number(r.n || 0);
    }
    const mine = memberId
      ? await storage.first('SELECT vote FROM community_daily_polls WHERE day_key=? AND member_id=?', dayKey, memberId)
      : null;
    const total = tally.bull + tally.bear + tally.sideway;
    return {
      dayKey,
      ...tally,
      total,
      myVote: mine?.vote || null,
    };
  } catch {
    return { dayKey, bull: 0, bear: 0, sideway: 0, total: 0, myVote: null };
  }
}

export async function getPlazaSnapshot(actor = null) {
  const ctx = await resolveMemberContext(actor);
  const today = bangkokDayKey();

  const [
    roomRows,
    recentAvatarRows,
    recentIdeas,
    hotSymbols,
    statsRow,
    viewerProfile,
    scannerFeed,
    dailyPoll,
    roRooms,
    viewerMetricsRow,
    walletRow,
    ownedRows,
    eventRows,
    economy,
    weekly2R,
    petCompanion,
    topPets,
  ] = await Promise.all([
    storage.all('SELECT id, name, description, locked FROM community_rooms'),
    storage.all(
      `SELECT a.member_id, a.appearance, a.seen, m.display_name, m.subscription_ends_at, ${plazaRoleColumns},
         (SELECT COUNT(*) FROM community_scan_days d WHERE d.member_id = a.member_id) AS days,
         (SELECT i.title FROM community_trade_ideas i WHERE i.author_id = a.member_id AND i.hidden = 0 ORDER BY i.created_at DESC LIMIT 1) AS latest_idea
       FROM community_avatars a
       JOIN members m ON m.id = a.member_id
       ORDER BY a.seen DESC
       LIMIT 12`
    ),
    storage.all(
      `SELECT i.id, i.room_id, i.market, i.symbol, i.direction, i.timeframe,
         i.entry_price, i.stop_loss, i.target_price, i.title, i.thesis, i.status, i.pinned, i.created_at,
         i.author_id, m.display_name AS author_name, m.subscription_ends_at,
         (SELECT COUNT(*) FROM community_idea_comments c WHERE c.idea_id = i.id AND c.hidden = 0) AS comment_count,
         (SELECT COUNT(*) FROM community_idea_reactions r WHERE r.idea_id = i.id) AS reaction_count
       FROM community_trade_ideas i
       JOIN members m ON m.id = i.author_id
       WHERE i.hidden = 0
       ORDER BY i.pinned DESC, i.created_at DESC
       LIMIT 6`
    ),
    storage.all(
      `SELECT symbol, market, COUNT(*) AS count
       FROM community_trade_ideas
       WHERE hidden = 0
       GROUP BY symbol, market
       ORDER BY count DESC, MAX(created_at) DESC
       LIMIT 8`
    ),
    storage.first(
      `SELECT
         (SELECT COUNT(*) FROM members) AS totalMembers,
         (SELECT COUNT(*) FROM community_avatars) AS totalAvatars,
         (SELECT COUNT(*) FROM community_trade_ideas WHERE hidden = 0) AS totalIdeas,
         (SELECT COUNT(*) FROM community_idea_comments WHERE hidden = 0) AS totalComments`
    ),
    ctx
      ? storage.first(
          `SELECT
             (SELECT appearance FROM community_avatars WHERE member_id=?) AS appearance,
             (SELECT COUNT(*) FROM community_scan_days WHERE member_id=?) AS days,
             EXISTS(SELECT 1 FROM community_scan_days WHERE member_id=? AND scan_day=?) AS checked_today`,
          ctx.member.id,
          ctx.member.id,
          ctx.member.id,
          today
        )
      : Promise.resolve(null),
    loadRealScannerBillboard(),
    loadDailyPoll(today, ctx?.member?.id || null),
    listRoRooms(actor).catch(() => []),
    ctx
      ? storage.first(
          `SELECT
             (SELECT COUNT(*) FROM community_trade_ideas WHERE author_id=? AND hidden=0) AS ideasCount,
             (SELECT COUNT(*) FROM community_trade_ideas WHERE author_id=? AND hidden=0 AND status='hit_tp') AS tpHits,
             (SELECT COUNT(*) FROM community_idea_reactions r JOIN community_trade_ideas i ON i.id=r.idea_id WHERE i.author_id=? AND i.hidden=0) AS reactionsCount`,
          ctx.member.id,
          ctx.member.id,
          ctx.member.id
        ).catch(() => null)
      : Promise.resolve(null),
    ctx
      ? storage.first('SELECT balance, lifetime_earned FROM community_coin_wallets WHERE member_id=?', ctx.member.id).catch(() => null)
      : Promise.resolve(null),
    ctx
      ? ownedPlazaItems(ctx.member.id).catch(() => [])
      : Promise.resolve([]),
    storage.all('SELECT id, title, summary, category, badge_reward, coin_reward FROM community_events WHERE active=1 ORDER BY created_at DESC LIMIT 5').catch(() => []),
    getMemberEconomyState(ctx?.member?.id || null).catch(() => ({ balance: 0, lifetimeEarned: 0, priorityPasses: 0, claimables: [], readyCount: 0 })),
    getWeekly2RLeaderboard().catch(() => []),
    getPetCompanionState(ctx?.member?.id || null).catch(() => null),
    getTopPetCompanions(8).catch(() => []),
  ]);

  const unreadByRoom = new Map();
  if (ctx?.canInteract) {
    const unreadRows = await storage.all(
      `SELECT r.id,
         (SELECT COUNT(*) FROM community_messages m
          WHERE m.room_id = r.id AND m.hidden = 0 AND m.sender_id <> ?
            AND m.seq > COALESCE((SELECT last_seq FROM community_reads WHERE member_id = ? AND channel = 'room:' || r.id), 0)
         ) AS unread,
         (SELECT COUNT(*) FROM community_messages m WHERE m.room_id = r.id AND m.hidden = 0) AS msg_count
       FROM community_rooms r`,
      ctx.member.id,
      ctx.member.id
    );
    for (const r of unreadRows) {
      unreadByRoom.set(r.id, { unread: Number(r.unread || 0), msgCount: Number(r.msg_count || 0) });
    }
  } else {
    const countRows = await storage.all(
      `SELECT r.id,
         (SELECT COUNT(*) FROM community_messages m WHERE m.room_id = r.id AND m.hidden = 0) AS msg_count
       FROM community_rooms r`
    );
    for (const r of countRows) {
      unreadByRoom.set(r.id, { unread: 0, msgCount: Number(r.msg_count || 0) });
    }
  }

  const roomMap = new Map(
    (roomRows.length ? roomRows : COMMUNITY_ROOM_SEEDS).map(r => [r.id, r])
  );
  const stalls = STALL_LAYOUT.map(slot => {
    const dbRoom = roomMap.get(slot.id);
    const counts = unreadByRoom.get(slot.id) || { unread: 0, msgCount: 0 };
    return {
      ...slot,
      name: dbRoom?.name || slot.label,
      description: dbRoom?.description || slot.short,
      locked: Boolean(dbRoom?.locked),
      unread: counts.unread,
      messageCount: counts.msgCount,
    };
  });

  const viewerLevel = levelFromDays(viewerProfile?.days || 0);
  const viewerAppearance = readAppearance(viewerProfile?.appearance, ctx?.gm.kind);
  const ownedItems = (ownedRows || []).map(r => `${r.item_type}:${r.item_id}`);
  const eventBadges = (ownedRows || []).filter(r => r.item_type === 'badge').map(r => r.item_id);
  const viewerMetrics = {
    days: viewerLevel.days,
    level: viewerLevel.level,
    ideasCount: Number(viewerMetricsRow?.ideasCount || 0),
    tpHits: Number(viewerMetricsRow?.tpHits || 0),
    reactionsCount: Number(viewerMetricsRow?.reactionsCount || 0),
  };
  const viewerRank = ctx
    ? computePrestigeRank({ ...viewerMetrics, isVip: ctx.isVip, isGm: Boolean(ctx.gm?.isGm), eventBadges })
    : computePrestigeRank({});

  const viewer = ctx
    ? {
        authenticated: true,
        memberId: ctx.member.id,
        displayName: ctx.member.display_name,
        tier: ctx.rights.tier,
        planId: ctx.rights.planId,
        planName: ctx.rights.planName || ctx.rights.label,
        isVip: ctx.isVip,
        canInteract: ctx.canInteract,
        canPost: ctx.canPost,
        canContactCoach: !actor.demo && !isDemoIdentity(ctx.member),
        scannerBriefAccess: ctx.rights.capabilities.voiceAlerts && ctx.rights.capabilities.autoPickFeed,
        isTeam: ctx.team,
        isAdmin: ctx.admin,
        isGm: Boolean(ctx.gm?.isGm),
        gmKind: ctx.gm?.kind || null,
        gmBadge: ctx.gm?.badge || null,
        gmLabel: ctx.gm?.isGm ? plazaGmName(viewerAppearance.alias || ctx.member.display_name || 'ทีมงาน') : null,
        rank: viewerRank,
        coins: Number(walletRow?.balance || 0),
        ownedItems,
        metrics: viewerMetrics,
        appearance: {
          ...viewerAppearance,
          alias: viewerAppearance.alias || ctx.member.display_name.slice(0, 24),
        },
        hasSavedAvatar: Boolean(viewerProfile?.appearance),
        ...viewerLevel,
        checkedInToday: Boolean(viewerProfile?.checked_today),
      }
    : {
        authenticated: false,
        memberId: null,
        displayName: null,
        tier: 'guest',
        planId: null,
        planName: 'ผู้เยี่ยมชม',
        isVip: false,
        canInteract: false,
        canPost: false,
        isTeam: false,
        isAdmin: false,
        isGm: false,
        gmKind: null,
        gmBadge: null,
        gmLabel: null,
        rank: viewerRank,
        coins: 0,
        ownedItems: [],
        metrics: { days: 0, level: 1, ideasCount: 0, tpHits: 0, reactionsCount: 0 },
        appearance: { ...defaultAppearance },
        hasSavedAvatar: false,
        days: 0,
        level: 1,
        progress: 0,
        remaining: 3,
        checkedInToday: false,
      };

  const realResidents = recentAvatarRows
    .filter(r => !ctx || r.member_id !== ctx.member.id)
    .slice(0, 8)
    .map(r => {
      const appearance = readAppearance(r.appearance, plazaGmKind(r.member_id, r));
      const lvl = levelFromDays(r.days);
      const isVip = Boolean(r.subscription_ends_at && Date.parse(r.subscription_ends_at) > Date.now());
      return {
        id: r.member_id,
        isGuide: false,
        isGm: isPlazaGm(r.member_id, r),
        alias: appearance.alias || r.display_name,
        badge: isVip ? 'PRO VIP' : 'สมาชิก',
        level: lvl.level,
        isVip,
        rank: computePrestigeRank({ days: lvl.days, level: lvl.level, isVip }),
        appearance,
        sprite: spritePath(appearance),
        petSprite: petSpritePath(appearance.pet),
        bubble: appearance.bubble || (r.latest_idea ? r.latest_idea.slice(0, 46) : ''),
        seen: Number(r.seen || 0),
      };
    });

  const combined = [...realResidents];
  for (const guide of GUIDE_RESIDENTS) {
    if (combined.length >= 6) break;
    combined.push({
      ...guide,
      sprite: spritePath(guide.appearance),
      petSprite: petSpritePath(guide.appearance.pet),
      bubble: guide.appearance.bubble,
      seen: Date.now(),
    });
  }

  const residents = combined.slice(0, RESIDENT_SLOTS.length).map((person, idx) => ({
    ...person,
    x: RESIDENT_SLOTS[idx].x,
    y: RESIDENT_SLOTS[idx].y,
  }));

  const ideaAvatars = await getMemberAvatarsMap(recentIdeas.map(i => i.author_id));
  const ideasPreview = recentIdeas.map(row => {
    const av = ideaAvatars.get(row.author_id);
    const hideNumbers = !viewer.canInteract;
    return {
      id: row.id,
      roomId: row.room_id,
      market: row.market,
      symbol: row.symbol,
      direction: row.direction,
      timeframe: row.timeframe,
      entryPrice: hideNumbers ? null : row.entry_price,
      stopLoss: hideNumbers ? null : row.stop_loss,
      targetPrice: hideNumbers ? null : row.target_price,
      hasLevels: Boolean(row.entry_price || row.stop_loss || row.target_price),
      lockedLevels: hideNumbers && Boolean(row.entry_price || row.stop_loss || row.target_price),
      title: row.title,
      thesis: hideNumbers ? row.thesis.slice(0, 120) + (row.thesis.length > 120 ? '…' : '') : row.thesis,
      status: row.status,
      pinned: Boolean(row.pinned),
      createdAt: row.created_at,
      authorName: av?.alias || row.author_name,
      authorLevel: av?.level || 1,
      authorSprite: av?.sprite || spritePath(defaultAppearance),
      authorIsVip: Boolean(row.subscription_ends_at && Date.parse(row.subscription_ends_at) > Date.now()),
      commentCount: Number(row.comment_count || 0),
      reactionCount: Number(row.reaction_count || 0),
    };
  });

  const bkkHour = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bangkok', hour: '2-digit', hour12: false }).format(new Date())
  );
  const timeOfDay = bkkHour >= 7 && bkkHour < 17 ? 'day' : 'night';
  const livePresence = listWalkers({ excludeId: ctx ? `m:${ctx.member.id}` : null });

  const dailyQuests = [
    { id: 'checkin', label: 'เช็กอินเข้าลานวันนี้ (+1 วัน EXP)', done: Boolean(viewer.checkedInToday) },
    { id: 'poll', label: 'โหวตทิศทางตลาดวันนี้ (Bull / Bear)', done: Boolean(dailyPoll.myVote) },
    { id: 'social', label: 'ทักทายในซุ้มหรือแชร์แผนเทรด 1 ครั้ง', done: Boolean(economy.claimables?.some(q => q.id === 'daily_social' && (q.ready || q.claimed))) },
  ];

  const events = eventRows?.length
    ? eventRows.map(e => ({
        id: e.id,
        title: e.title,
        summary: e.summary,
        category: e.category,
        badgeReward: e.badge_reward || '',
        coinReward: Number(e.coin_reward || 0),
      }))
    : DEFAULT_EVENTS;

  return {
    timeOfDay,
    viewer,
    stalls,
    residents,
    liveWalkers: livePresence.walkers,
    liveShouts: livePresence.shouts || [],
    presenceCapacity: livePresence.capacity,
    scannerFeed,
    dailyPoll,
    dailyQuests,
    roRooms,
    events,
    economy,
    weekly2R,
    petCompanion,
    topPets,
    shopPerks: SHOP_PERKS,
    ideasPreview,
    hotSymbols: hotSymbols.map(s => ({ symbol: s.symbol, market: s.market, count: Number(s.count || 0) })),
    stats: {
      totalMembers: Number(statsRow?.totalMembers || 0),
      activeResidents: Math.max(
        livePresence.onlineCount + (viewer.authenticated ? 0 : 1),
        residents.length + 1
      ),
      totalIdeas: Number(statsRow?.totalIdeas || 0),
      totalComments: Number(statsRow?.totalComments || 0),
    },
  };
}

export async function savePlazaAppearance(actor, input) {
  const ctx = await resolveMemberContext(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);
  if (!validAppearance(input)) fail('INVALID_APPEARANCE', 400);

  const [dayRow, metricsRow, ownedRows] = await Promise.all([
    storage.first('SELECT COUNT(*) AS days FROM community_scan_days WHERE member_id=?', ctx.member.id),
    storage.first(
      `SELECT
         (SELECT COUNT(*) FROM community_trade_ideas WHERE author_id=? AND hidden=0) AS ideasCount,
         (SELECT COUNT(*) FROM community_trade_ideas WHERE author_id=? AND hidden=0 AND status='hit_tp') AS tpHits,
         (SELECT COUNT(*) FROM community_idea_reactions r JOIN community_trade_ideas i ON i.id=r.idea_id WHERE i.author_id=? AND i.hidden=0) AS reactionsCount`,
      ctx.member.id,
      ctx.member.id,
      ctx.member.id
    ).catch(() => null),
    ownedPlazaItems(ctx.member.id).catch(() => []),
  ]);
  const lvl = levelFromDays(dayRow?.days || 0);
  const ownedItems = (ownedRows || []).map(r => `${r.item_type}:${r.item_id}`);
  const normalized = normalizeAppearance(input);

  if (gearSlots.some(slot => !canWearGear(slot, normalized[slot], { gmKind: ctx.gm.kind, ownedItems }))) {
    fail('GEAR_LOCKED', 403);
  }
  if (!isJobUnlocked(normalized.job, {
    level: lvl.level,
    tpHits: Number(metricsRow?.tpHits || 0),
    isVip: ctx.isVip,
    isGm: Boolean(ctx.gm?.isGm),
  })) {
    fail('CLASS_LOCKED', 403);
  }
  if (!isCostumeUnlocked(normalized.costume, { gmKind: ctx.gm.kind, level: lvl.level, isVip: ctx.isVip, ownedItems })) {
    fail(normalized.costume === 'commander' ? 'VIP_ITEM_LOCKED' : 'LEVEL_ITEM_LOCKED', 403);
  }
  if (!isPetUnlocked(normalized.pet, { gmKind: ctx.gm.kind, level: lvl.level, isVip: ctx.isVip, authenticated: true, ownedItems })) {
    fail(normalized.pet === 'bull' ? 'VIP_ITEM_LOCKED' : 'LEVEL_ITEM_LOCKED', 403);
  }
  const titleUnlocked = isTitleUnlocked(normalized.title, {
    days: lvl.days,
    ideasCount: Number(metricsRow?.ideasCount || 0),
    tpHits: Number(metricsRow?.tpHits || 0),
    reactionsCount: Number(metricsRow?.reactionsCount || 0),
    isVip: ctx.isVip,
    isGm: Boolean(ctx.gm?.isGm),
    ownedItems,
  });
  if (!titleUnlocked) {
    fail('TITLE_LOCKED', 403);
  }

  const gmLoanedSlots = ctx.gm.isGm
    ? gearSlots.filter(slot => !canWearGear(slot, normalized[slot], { ownedItems }))
    : [];
  const stored = gmLoanedSlots.length ? { ...normalized, gmLoanedSlots } : normalized;
  await storage.run(
    'INSERT INTO community_avatars(member_id, appearance, seen) VALUES(?,?,?) ON CONFLICT(member_id) DO UPDATE SET appearance=excluded.appearance, seen=excluded.seen',
    ctx.member.id,
    JSON.stringify(stored),
    Date.now()
  );
  return {
    ok: true,
    appearance: normalized,
    sprite: spritePath(normalized),
    petSprite: petSpritePath(normalized.pet),
  };
}

export async function dailyPlazaCheckin(actor) {
  const ctx = await resolveMemberContext(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);

  const credit = await creditActivePlazaDay(ctx.member.id);
  const dayRow = await storage.first('SELECT COUNT(*) AS days FROM community_scan_days WHERE member_id=?', ctx.member.id);
  const lvl = levelFromDays(dayRow?.days || 0);
  return {
    ok: true,
    checkedInToday: true,
    newlyCredited: credit.newlyCredited,
    ...lvl,
  };
}

export async function voteMarketPoll(actor, vote) {
  const ctx = await resolveMemberContext(actor);
  if (!ctx) fail('LOGIN_REQUIRED', 401);
  if (ctx.member.demo) fail('DEMO_READ_ONLY', 403);
  if (!['bull', 'bear', 'sideway'].includes(vote)) fail('INVALID_POLL_VOTE', 400);

  const today = bangkokDayKey();
  await storage.run(
    `INSERT INTO community_daily_polls(day_key, member_id, vote, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(day_key, member_id) DO UPDATE SET vote = excluded.vote, created_at = excluded.created_at`,
    today,
    ctx.member.id,
    vote,
    new Date().toISOString()
  );
  await creditActivePlazaDay(ctx.member.id);
  return {
    ok: true,
    poll: await loadDailyPoll(today, ctx.member.id),
  };
}
