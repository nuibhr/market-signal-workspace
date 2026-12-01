import { allowedTfexData, continuousHistory, createTfexAdapter, loadMetadata, publicContract,
  ROOTS, selectActiveContract, sessionSlots } from './adapter.mjs';
import { ENGINE_VERSION, FRAMES, scanSetup } from './engine.mjs';
import { candlesFromStore, claimScan, ingestCandles, latestSignal, openSignals, pruneCandles, publishSignal,
  releaseScan, saveSnapshot, trackSignal } from './store.mjs';
import { deliverTfexAlerts } from './alerts.mjs';

const systemTime = () => Math.floor(Date.now() / 1000);
const minimum = { '5m': 21, '15m': 53, '60m': 200 };
const frameNames = Object.keys(FRAMES);
const MAX_HISTORY = 260;

async function synchronize(adapter, contract, frame, through) {
  const interval = FRAMES[frame];
  const cached = await candlesFromStore(contract.symbol, frame, MAX_HISTORY);
  const expected = sessionSlots(contract.sessions, interval, through, 0, MAX_HISTORY);
  if (!expected.length) return [];
  if (cached.at(-1)?.time === expected.at(-1) &&
      continuousHistory(cached, contract.sessions, interval, through, MAX_HISTORY, minimum[frame]).length) return cached;
  const incoming = await adapter.candles(contract, frame, through, cached.length >= minimum[frame] ? 36 : 320);
  if (incoming.length) await ingestCandles(contract.symbol, frame, incoming);
  let rows = await candlesFromStore(contract.symbol, frame, MAX_HISTORY);
  if (cached.length >= minimum[frame] &&
      !continuousHistory(rows, contract.sessions, interval, through, MAX_HISTORY, minimum[frame]).length) {
    const recovered = await adapter.candles(contract, frame, through, 320);
    if (recovered.length) await ingestCandles(contract.symbol, frame, recovered);
    rows = await candlesFromStore(contract.symbol, frame, MAX_HISTORY);
  }
  return rows;
}

async function updateSignals(root, metadata, through, loadBars) {
  for (const signal of await openSignals(root)) {
    const contract = metadata.contracts.find(item => item.symbol === signal.symbol);
    if (!contract) continue;
    const limit = Math.min(through, signal.setup.manageUntil);
    const series = await loadBars(contract, '5m');
    const first = signal.progress.lastBar === null ? signal.setup.createdAt : signal.progress.lastBar + FRAMES['5m'];
    const byTime = new Map(series.map(bar => [bar.time, bar]));
    const ordered = [];
    for (const time of sessionSlots(contract.sessions, FRAMES['5m'], limit, first)) {
      if (!byTime.has(time)) break;
      ordered.push(byTime.get(time));
    }
    if (ordered.length) await trackSignal(signal, ordered, limit);
  }
}

async function delayedSelection(root, metadata, through, now, loadBars) {
  const candidates = metadata.contracts.filter(contract => contract.root === root && contract.lastTradingAt > now &&
    contract.costValidUntil > now && contract.sessions.some(session => session.start <= through && through < session.end));
  const scored = [];
  // Display only closed delayed candles when the contract license is delayed.
  for (let index = 0; index < candidates.length; index += 4) {
    const group = await Promise.allSettled(candidates.slice(index, index + 4).map(async contract => {
      const bars = await loadBars(contract, '5m');
      const [latest] = sessionSlots(contract.sessions, FRAMES['5m'], through, 0, 1);
      const bar = bars.find(item => item.time === latest);
      const session = contract.sessions.find(item => item.start <= through && through < item.end);
      if (!bar || !session || bar.time < session.start) return null;
      const volume = bars.reduce((sum, value) => sum + (value.time >= session.start && value.time <= latest ? value.volume ?? 0 : 0), 0);
      if (volume <= 0) return null;
      return { contract, volume, quote: { price: bar.close, bid: null, ask: null,
        observedAt: new Date((latest + FRAMES['5m']) * 1000).toISOString(), source: 'TFEX Open API · แท่งปิด 5 นาที' } };
    }));
    scored.push(...group.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []));
  }
  return scored.sort((a, b) => b.volume - a.volume || a.contract.lastTradingAt - b.contract.lastTradingAt ||
    a.contract.symbol.localeCompare(b.contract.symbol))[0] ?? null;
}

async function evaluateRoot(root, metadata, quotes, adapter, now, loadBars) {
  const through = now - metadata.delaySeconds;
  await updateSignals(root, metadata, through, loadBars);
  const selection = metadata.delaySeconds ? await delayedSelection(root, metadata, through, now, loadBars)
    : selectActiveContract(metadata.contracts, quotes, root, now);
  if (!selection) return;
  const { contract, quote } = selection;
  const dataSession = contract.sessions.find(item => item.start <= through && through < item.end);
  const marketSession = contract.sessions.find(item => item.start <= now && now < item.end) ?? dataSession;
  const previousDay = contract.sessions.findLast(item => item.tradeDay < marketSession.tradeDay)?.tradeDay;
  const [series, daily] = await Promise.all([
    Promise.all(frameNames.map(frame => loadBars(contract, frame))),
    !metadata.delaySeconds ? adapter.candles(contract, '1d', through, 8) : [],
  ]);
  const history = Object.fromEntries(frameNames.map((frame, index) => [frame,
    continuousHistory(series[index], contract.sessions, FRAMES[frame], through, MAX_HISTORY, minimum[frame])]));
  const previous = daily.find(bar => bar.time === previousDay);
  const full = frameNames.every(frame => history[frame].length >= minimum[frame]);
  const observedAt = Date.parse(quote.observedAt) / 1000;
  const quality = metadata.delaySeconds ? 'DELAYED' : !full || !dataSession ? 'STALE' : 'LIVE';
  const spread = (quote.ask - quote.bid) / contract.tickSize;
  const scan = scanSetup({ asOf: through, contract, previous, session: dataSession, frames: history, quality }, metadata.thresholds);
  if (quality === 'LIVE' && spread > contract.maxSpreadTicks + 1e-6) {
    Object.assign(scan, { side: 'WAIT', status: 'NO_TRADE', reason: 'SPREAD_TOO_WIDE', setup: null });
  }
  const viewContract = publicContract(contract);
  let signal = quality === 'LIVE' ? await latestSignal(contract.symbol, now) : null;
  const open = signal && ['WAITING', 'ENTRY_TOUCHED', 'CONFIRMED', 'ACTIVE', 'TP1'].includes(signal.status);
  if (!open && scan.status === 'CANDIDATE' && marketSession.end - now >= 600) {
    await publishSignal({ root, symbol: contract.symbol, setup: { ...scan.setup, thresholds: metadata.thresholds ?? null }, contract: viewContract, tradeDay: marketSession.tradeDay, engineVersion: ENGINE_VERSION });
    signal = await latestSignal(contract.symbol, now);
  }
  await saveSnapshot(root, { schema: 1, mode: 'market', engineVersion: ENGINE_VERSION, quality, asOf: now, observedAt,
    expiresAt: Math.min(observedAt + (metadata.delaySeconds ? metadata.delaySeconds + 346 : 46), contract.costValidUntil, metadata.validUntil),
    source: quote.source, contract: viewContract, quote: quality === 'STALE' ? null : { price: quote.price, bid: quote.bid, ask: quote.ask },
    frames: Object.fromEntries(frameNames.map((frame, index) => [frame, series[index].slice(-225)])),
    scan, signal });
}

export async function runTfexScan({ env = process.env, now = systemTime(), load = loadMetadata, adapter,
  deliver = deliverTfexAlerts, evidence } = {}) {
  if (!allowedTfexData(env, now, evidence)) return { status: 'DISABLED' };
  const metadata = await load(env);
  if (!metadata || metadata.validUntil <= now) return { status: 'METADATA_REQUIRED' };
  const lease = await claimScan(now);
  if (!lease) return { status: 'BUSY' };
  try {
    adapter ??= createTfexAdapter({ env });
    const active = metadata.delaySeconds ? [] : metadata.contracts.filter(contract => contract.lastTradingAt > now && contract.costValidUntil > now &&
      contract.sessions.some(session => session.start <= now && now < session.end));
    const quotes = {};
    for (let index = 0; index < active.length; index += 4) {
      await Promise.allSettled(active.slice(index, index + 4).map(async contract => {
        quotes[contract.symbol] = await adapter.quote(contract, now, metadata.delaySeconds);
      }));
    }
    const loads = new Map();
    function loadBars(contract, frame) {
      const key = contract.symbol + ':' + frame;
      if (!loads.has(key)) loads.set(key, synchronize(adapter, contract, frame, now - metadata.delaySeconds));
      return loads.get(key);
    }
    const results = await Promise.allSettled(ROOTS.map(root => evaluateRoot(root, metadata, quotes, adapter, now, loadBars)));
    if (metadata.delaySeconds === 0) await deliver({ env, now });
    if (now % 3600 < 30) await pruneCandles(now - 150 * 86400);
    return { status: results.some(result => result.status === 'rejected') ? 'PARTIAL' : 'OK' };
  } finally {
    await releaseScan(lease, now + 25);
  }
}

export function startTfexIntelligence({ env = process.env, onError = () => {} } = {}) {
  let stopped = false;
  let timer;
  const adapter = env.TFEX_INTELLIGENCE_ENABLED === 'true' ? createTfexAdapter({ env }) : null;
  async function loop() {
    try {
      const result = await runTfexScan({ env, adapter });
      if (result.status === 'PARTIAL') onError();
    } catch { onError(); }
    if (!stopped) timer = setTimeout(loop, 25_000).unref();
  }
  if (env.TFEX_INTELLIGENCE_ENABLED === 'true') timer = setTimeout(loop, 3000).unref();
  return () => { stopped = true; clearTimeout(timer); };
}
