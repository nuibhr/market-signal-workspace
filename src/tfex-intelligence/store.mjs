import { createHash, randomUUID } from 'node:crypto';
import { storage, operation } from '../storage/database.mjs';
import { advanceSignal, expireSignal, START, TERMINAL } from './lifecycle.mjs';
import { FRAMES } from './engine.mjs';

const decoded = row => row && ({ ...row, setup: JSON.parse(row.snapshot), progress: JSON.parse(row.progress) });
const OPEN = "('WAITING','ENTRY_TOUCHED','CONFIRMED','ACTIVE','TP1')";

export async function claimScan(now) {
  const owner = randomUUID();
  const claim = await storage.run(`INSERT INTO tfex_intel_leases VALUES('scanner',?,?)
    ON CONFLICT(name) DO UPDATE SET owner=excluded.owner,until_at=excluded.until_at
    WHERE tfex_intel_leases.until_at<=?`, owner, now + 120, now);
  return claim.changes ? owner : null;
}

export function releaseScan(owner, nextAt) {
  return storage.run("UPDATE tfex_intel_leases SET until_at=? WHERE name='scanner' AND owner=?", nextAt, owner);
}

export async function ingestCandles(symbol, frame, bars) {
  const seconds = FRAMES[frame];
  // Stay below D1's 100 bound parameters per statement.
  const statements = [];
  for (let offset = 0; offset < bars.length; offset += 10) {
    const part = bars.slice(offset, offset + 10);
    statements.push(operation(`INSERT OR IGNORE INTO tfex_intel_candles VALUES ${part.map(() => '(?,?,?,?,?,?,?,?,?)').join(',')}`,
      ...part.flatMap(b => [symbol, frame, b.time, b.closedAt ?? b.time + seconds, b.open, b.high, b.low, b.close, b.volume ?? null])));
  }
  for (let offset = 0; offset < statements.length; offset += 25) await storage.batch(statements.slice(offset, offset + 25));
}

export async function candlesFromStore(symbol, frame, maximum = 280) {
  const rows = await storage.all(`SELECT opened_at AS time,closed_at AS closedAt,open,high,low,close,volume
    FROM tfex_intel_candles WHERE symbol=? AND frame=? ORDER BY opened_at DESC LIMIT ?`, symbol, frame, maximum);
  return rows.reverse();
}

export function pruneCandles(before) {
  return storage.run('DELETE FROM tfex_intel_candles WHERE opened_at<?', before);
}

export async function saveSnapshot(root, value) {
  return storage.run(`INSERT INTO tfex_intel_snapshots VALUES(?,?,?)
    ON CONFLICT(root) DO UPDATE SET scanned_at=excluded.scanned_at,payload=excluded.payload
    WHERE excluded.scanned_at>=tfex_intel_snapshots.scanned_at`, root, value.asOf, JSON.stringify(value));
}

export async function loadSnapshot(root) {
  const row = await storage.first('SELECT payload FROM tfex_intel_snapshots WHERE root=?', root);
  return row ? JSON.parse(row.payload) : null;
}

export async function publishSignal({ root, symbol, setup, tradeDay, engineVersion, contract }) {
  const key = createHash('sha256').update(JSON.stringify([symbol, tradeDay, engineVersion, setup.type, setup.side, setup.trigger])).digest('hex').slice(0, 32);
  await storage.batch([
    operation(`INSERT OR IGNORE INTO tfex_intel_signals(id,root,symbol,created_at,snapshot,status,progress)
      SELECT ?,?,?,?,?,'WAITING',?
      WHERE NOT EXISTS(SELECT 1 FROM tfex_intel_signals WHERE symbol=? AND status IN ${OPEN})`,
      key, root, symbol, setup.createdAt, JSON.stringify({ ...setup, engineVersion, contract }), JSON.stringify(START), symbol),
    operation(`INSERT OR IGNORE INTO tfex_intel_events
      SELECT id||':0',id,0,'WAITING',created_at,'{"detail":"SETUP_PUBLISHED"}' FROM tfex_intel_signals WHERE id=?`, key),
  ]);
  return decoded(await storage.first('SELECT * FROM tfex_intel_signals WHERE id=?', key));
}

export async function openSignals(root) {
  return (await storage.all(`SELECT * FROM tfex_intel_signals WHERE root=? AND status IN ${OPEN} ORDER BY created_at`, root)).map(decoded);
}

export async function latestSignal(symbol, asOf) {
  const row = await storage.first(`SELECT * FROM tfex_intel_signals WHERE symbol=? AND created_at<=?
    ORDER BY CASE WHEN status IN ${OPEN} THEN 0 ELSE 1 END,created_at DESC LIMIT 1`, symbol, asOf);
  if (!row) return null;
  const events = await storage.all('SELECT status,occurred_at AS at,evidence FROM tfex_intel_events WHERE signal_id=? ORDER BY ordinal LIMIT 12', row.id);
  return { id: row.id, status: row.status, setup: JSON.parse(row.snapshot), events: events.map(({ evidence, ...event }) => ({ ...event, ...JSON.parse(evidence) })) };
}

export async function trackSignal(row, series, horizon) {
  let progress = row.progress;
  const events = [];
  for (const candle of series) {
    const update = advanceSignal(row.setup, progress, candle);
    progress = update.progress;
    events.push(...update.events);
    if (TERMINAL.has(progress.status)) break;
  }
  const ended = expireSignal(row.setup, progress, horizon, series.at(-1));
  progress = ended.progress;
  events.push(...ended.events);
  if (progress.lastBar === row.progress.lastBar && !events.length) return false;
  const stored = JSON.stringify({ ...progress, writeId: randomUUID() });
  const revision = row.revision + 1;
  const audit = await storage.first('SELECT COALESCE(MAX(ordinal),0) AS ordinal FROM tfex_intel_events WHERE signal_id=?', row.id);
  const result = await storage.batch([
    operation('UPDATE tfex_intel_signals SET status=?,progress=?,revision=? WHERE id=? AND revision=?', progress.status, stored, revision, row.id, row.revision),
    ...events.map((event, index) => {
      const ordinal = audit.ordinal + index + 1;
      return operation(`INSERT OR IGNORE INTO tfex_intel_events(id,signal_id,ordinal,status,occurred_at,evidence)
        SELECT ?,id,?,?,?,? FROM tfex_intel_signals WHERE id=? AND revision=? AND progress=?`,
        `${row.id}:${ordinal}`, ordinal, event.status, event.at, JSON.stringify({ detail: event.detail, price: event.price, barTime: event.barTime }), row.id, revision, stored);
    }),
  ]);
  return result[0].changes === 1;
}
