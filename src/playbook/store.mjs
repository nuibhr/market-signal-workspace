import { operation, storage } from '../storage/database.mjs';
import { PLAN_MS } from '../community/weekly-2r-calendar.mjs';

// Reserve the delivery and freeze exactly the payload that will be rendered for Telegram.
export async function reservePlaybook({ id, actor, summary, market, round, now, picks }) {
  const [claim, post] = await storage.batch([
    operation(`INSERT OR IGNORE INTO telegram_delivery_log(id,actor_id,summary,created_at,status)
      SELECT ?,?,?,?,'SENDING' WHERE NOT EXISTS(
        SELECT 1 FROM market_playbook_posts p JOIN telegram_delivery_log d ON d.id=p.id
        WHERE p.market=? AND p.published_ms IS NULL AND p.reserved_ms>? AND d.status='SENDING'
      )`, id, actor, summary.slice(0, 200), new Date(now).toISOString(), market, now - 120_000),
    operation(`INSERT INTO market_playbook_posts(id,market,round,reserved_ms,picks_json)
      SELECT ?,?,?,?, (
        SELECT json_group_array(json_set(pick, '$.trackingId', COALESCE(previous_id, new_id),
          '$.kind', CASE WHEN previous_id IS NULL THEN 'new' ELSE 'continued' END))
        FROM (
          SELECT j.value AS pick, ? || ':' || j.key AS new_id, (
            SELECT p.id FROM market_playbook_plans p
            WHERE p.market=? AND p.symbol=json_extract(j.value,'$.symbol')
              AND p.instrument_id IS json_extract(j.value,'$.instrumentId')
              AND p.entry=json_extract(j.value,'$.entry') AND p.tp1=json_extract(j.value,'$.tp1')
              AND p.sl=json_extract(j.value,'$.sl')
              AND p.status IN ('WAITING','ENTERED') AND p.expires_ms>?
            ORDER BY p.expires_ms DESC,p.id DESC LIMIT 1
          ) AS previous_id
          FROM json_each(?) j ORDER BY CAST(j.key AS INTEGER)
        )
      ) WHERE changes()=1
      RETURNING picks_json`, id, market, round, now, id, market, now, JSON.stringify(picks)),
  ]);
  if (!claim.changes) return null;
  return JSON.parse(post.results[0].picks_json);
}

// Telegram acknowledgements are committed with the public view and new monitor rows.
export async function publishPlaybook(id, messageId, publishedMs) {
  await storage.batch([
    operation(`UPDATE market_playbook_posts SET published_ms=COALESCE(published_ms,?)
      WHERE id=? AND EXISTS (SELECT 1 FROM telegram_delivery_log WHERE id=? AND status IN ('SENDING','SENT'))`, publishedMs, id, id),
    operation(`INSERT OR IGNORE INTO market_playbook_plans(id,post_id,market,symbol,instrument_id,entry,tp1,sl,expires_ms)
      SELECT json_extract(j.value,'$.trackingId'),p.id,p.market,json_extract(j.value,'$.symbol'),
        json_extract(j.value,'$.instrumentId'),json_extract(j.value,'$.entry'),
        json_extract(j.value,'$.tp1'),json_extract(j.value,'$.sl'),p.published_ms+?
      FROM market_playbook_posts p, json_each(p.picks_json) j
      WHERE p.id=? AND p.published_ms IS NOT NULL AND json_extract(j.value,'$.kind')='new'`, PLAN_MS, id),
    operation(`UPDATE telegram_delivery_log SET status='SENT',message_id=COALESCE(message_id,?)
      WHERE id=? AND status='SENDING'`, messageId == null ? null : String(messageId), id),
  ]);
}

export async function playbookFeed({ market, post, limit }) {
  const posts = await storage.all(`SELECT p.id,p.round,p.published_ms,p.picks_json
    FROM market_playbook_posts p JOIN telegram_delivery_log d ON d.id=p.id
    WHERE p.market=? AND d.status='SENT' AND p.published_ms IS NOT NULL ${post ? 'AND p.id=?' : ''}
    ORDER BY p.published_ms DESC,p.id DESC LIMIT ?`, market, ...(post ? [post, 1] : [12]));
  const selected = posts.map(row => ({ ...row, picks: JSON.parse(row.picks_json).slice(0, limit) }));
  const ids = [...new Set(selected.flatMap(row => row.picks.map(pick => pick.trackingId)))];
  const states = ids.length ? await storage.all(`SELECT state.id,state.status,state.tracking_json,state.expires_ms,root.published_ms
      FROM market_playbook_plans state JOIN market_playbook_posts root ON root.id=state.post_id
      WHERE state.market=? AND state.id IN (SELECT value FROM json_each(?))`, market, JSON.stringify(ids)) : [];
  const byId = new Map(states.map(state => [state.id, state]));
  return selected.map(row => ({
    id: row.id,
    round: row.round,
    publishedAt: row.published_ms,
    picks: row.picks.map(({ trackingId, instrumentId, ...pick }) => {
      const state = byId.get(trackingId);
      const progress = JSON.parse(state?.tracking_json || '{}');
      const latestPrice = progress.latestAt >= row.published_ms ? progress.latestPrice : null;
      return {
        ...pick,
        status: state?.status ?? 'WAITING',
        dataState: progress.dataState ?? 'PENDING',
        startedAt: state?.published_ms ?? row.published_ms,
        enteredAt: progress.enteredAt ?? null,
        outcomeAt: progress.outcomeAt ?? null,
        expiresAt: state?.expires_ms ?? null,
        latestAt: latestPrice ? progress.latestAt : null,
        latestPrice,
        changePct: latestPrice && pick.referencePrice > 0 ? (latestPrice / pick.referencePrice - 1) * 100 : null,
      };
    }),
  }));
}

export async function playbookScorecard({ market }) {
  const [postRows, planRows] = await Promise.all([
    storage.all(
      `SELECT p.id, p.round, p.published_ms
       FROM market_playbook_posts p JOIN telegram_delivery_log d ON d.id=p.id
       WHERE p.market=? AND d.status='SENT' AND p.published_ms IS NOT NULL
       ORDER BY p.published_ms DESC`,
      market,
    ),
    storage.all(
      `SELECT pl.id, pl.post_id, pl.symbol, pl.entry, pl.tp1, pl.sl, pl.status, pl.tracking_json, p.published_ms
       FROM market_playbook_plans pl
       JOIN market_playbook_posts p ON p.id=pl.post_id
       JOIN telegram_delivery_log d ON d.id=p.id
       WHERE pl.market=? AND d.status='SENT' AND p.published_ms IS NOT NULL
       ORDER BY p.published_ms DESC`,
      market,
    ),
  ]);

  const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const monthKeyOf = (ms) => {
    const bkk = new Date(Number(ms) + 7 * 3600_000);
    const y = bkk.getUTCFullYear();
    const m = bkk.getUTCMonth();
    return {
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      label: `${TH_MONTHS[m]} ${y + 543}`,
    };
  };

  const monthMap = new Map();
  const getBucket = (ms) => {
    const { key, label } = monthKeyOf(ms);
    if (!monthMap.has(key)) {
      monthMap.set(key, { key, label, posts: 0, plans: 0, waiting: 0, entered: 0, target: 0, stop: 0, expired: 0, ended: 0 });
    }
    return monthMap.get(key);
  };

  for (const post of postRows) {
    if (Number.isFinite(Number(post.published_ms))) {
      getBucket(post.published_ms).posts += 1;
    }
  }

  let waiting = 0, entered = 0, target = 0, stop = 0, expired = 0, ended = 0;
  let pctSum = 0, pctCount = 0;

  for (const row of planRows) {
    const bucket = Number.isFinite(Number(row.published_ms)) ? getBucket(row.published_ms) : null;
    if (bucket) bucket.plans += 1;
    if (row.status === 'WAITING') { waiting += 1; if (bucket) bucket.waiting += 1; }
    else if (row.status === 'ENTERED') { entered += 1; if (bucket) bucket.entered += 1; }
    else if (row.status === 'TARGET') { target += 1; if (bucket) bucket.target += 1; }
    else if (row.status === 'STOP') { stop += 1; if (bucket) bucket.stop += 1; }
    else if (row.status === 'EXPIRED') { expired += 1; if (bucket) bucket.expired += 1; }
    else { ended += 1; if (bucket) bucket.ended += 1; }

    try {
      const progress = JSON.parse(row.tracking_json || '{}');
      const latest = Number(progress?.latestPrice);
      const entry = Number(row.entry);
      if (['ENTERED', 'TARGET', 'STOP', 'ENDED'].includes(row.status) && Number.isFinite(latest) && latest > 0 && Number.isFinite(entry) && entry > 0) {
        pctSum += ((latest / entry) - 1) * 100;
        pctCount += 1;
      }
    } catch {}
  }

  const resolved = target + stop;
  const winRatePct = resolved > 0 ? Number(((target / resolved) * 100).toFixed(1)) : null;
  const avgReturnPct = pctCount > 0 ? Number((pctSum / pctCount).toFixed(2)) : null;

  const monthly = [...monthMap.values()]
    .sort((a, b) => b.key.localeCompare(a.key))
    .slice(0, 6)
    .map((m) => {
      const res = m.target + m.stop;
      return { ...m, winRatePct: res > 0 ? Number(((m.target / res) * 100).toFixed(1)) : null };
    });

  return {
    totalPosts: postRows.length,
    totalPlans: planRows.length,
    waiting,
    entered,
    target,
    stop,
    expired,
    ended,
    resolved,
    winRatePct,
    avgReturnPct,
    monthly,
  };
}

export async function duePlaybookPlans(now) {
  return storage.all(`SELECT p.*,s.published_ms
    FROM market_playbook_plans p JOIN market_playbook_posts s ON s.id=p.post_id
    WHERE p.status IN ('WAITING','ENTERED') AND p.expires_ms>?
      AND p.checked_ms<=?
    ORDER BY p.checked_ms,p.id LIMIT 30`, now - 2 * 86_400_000, now - 5 * 60_000);
}

export async function savePlaybookProgress(row, status, progress, now) {
  return storage.run(`UPDATE market_playbook_plans SET status=?,tracking_json=?,checked_ms=?,revision=revision+1
    WHERE id=? AND revision=?`, status, JSON.stringify(progress), now, row.id, row.revision);
}
