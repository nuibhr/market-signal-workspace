import { advanceSignal, expireSignal, START, TERMINAL } from './lifecycle.mjs';
import { closedBars, ENGINE_VERSION, FRAMES, scanSetup } from './engine.mjs';
import { costReady } from './risk.mjs';
import { continuousHistory } from './adapter.mjs';

export function summarizeTrades(trades) {
  let equity = 0, peak = 0, drawdown = 0, grossProfit = 0, grossLoss = 0, wins = 0;
  for (const trade of trades) {
    equity += trade.net;
    peak = Math.max(peak, equity);
    drawdown = Math.max(drawdown, peak - equity);
    if (trade.net > 0) { grossProfit += trade.net; wins++; }
    if (trade.net < 0) grossLoss -= trade.net;
  }
  return { sampleSize: trades.length, winRate: trades.length ? wins / trades.length : null,
    expectancy: trades.length ? equity / trades.length : null, profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
    maxDrawdown: drawdown, netPnl: equity };
}

function upperBound(rows, time, span) {
  let low = 0, high = rows.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if ((rows[mid].closedAt ?? rows[mid].time + span) <= time) low = mid + 1;
    else high = mid;
  }
  return low;
}

function sliceClosed(rows, time, span, count) {
  const end = upperBound(rows, time, span);
  return rows.slice(Math.max(0, end - count), end);
}

function tradeFromExit(position, event) {
  const { contract, setup, progress } = position;
  if (!progress.modeledEntry || event.price === null) return null;
  const slippage = contract.tickSize * contract.slippageTicks;
  const direction = setup.side === 'LONG' ? 1 : -1;
  const net = Math.round(((event.price - progress.modeledEntry) * direction * contract.multiplier -
    2 * (contract.feePerSide + slippage * contract.multiplier)) * 100) / 100;
  return { side: setup.side, entry: progress.modeledEntry, exit: event.price, at: event.at, settledAs: event.status, detail: event.detail, net };
}

export function makeReplay(input) {
  const frames = Object.fromEntries(Object.entries(FRAMES).map(([frame, span]) => [frame, closedBars(input.frames[frame], Number.MAX_SAFE_INTEGER, span)]));
  const sessions = input.sessions.toSorted((a, b) => a.start - b.start);
  const days = [...new Map(sessions.map(row => [row.tradeDay, row.end])).entries()];
  const daily = new Map(input.daily.map(item => [item.time, item]));
  const costs = input.costs.toSorted((a, b) => a.from - b.from);
  return (window, candidate) => {
    const trades = [];
    let position = null, excluded = 0, candidates = 0, sessionIndex = 0;
    const keys = new Set();
    const five = frames['5m'];
    for (const bar of five) {
      const at = bar.closedAt ?? bar.time + FRAMES['5m'];
      if (at < window.from) continue;
      if (at >= window.to) break;
      while (sessions[sessionIndex]?.end < at) sessionIndex++;
      const session = sessions[sessionIndex];
      if (!session || session.start > bar.time || session.end < at) {
        if (position) { position = null; excluded++; }
        continue;
      }
      if (position) {
        const expected = position.progress.lastBar === null ? position.setup.createdAt : position.progress.lastBar + FRAMES['5m'];
        if (bar.time !== expected) { position = null; excluded++; }
        else {
          const result = advanceSignal(position.setup, position.progress, bar);
          position.progress = result.progress;
          const expired = expireSignal(position.setup, position.progress, at, bar);
          position.progress = expired.progress;
          if (TERMINAL.has(position.progress.status)) {
            const recorded = tradeFromExit(position, [...result.events, ...expired.events].at(-1));
            if (recorded) trades.push(recorded);
            position = null;
          }
        }
      }
      if (position || at >= session.end || session.end >= window.to) continue;
      const prevDay = days.findLast(([date, end]) => date < session.tradeDay && end <= at)?.[0];
      const prev = daily.get(prevDay);
      const cost = costs.findLast(row => row.from <= at && row.to >= session.end);
      const contract = { ...input.contract, ...cost };
      if (!cost || !costReady(contract)) continue;
      const data = Object.fromEntries(Object.entries(FRAMES).map(([frame, span]) => [
        frame, continuousHistory(sliceClosed(frames[frame], at, span, 260), sessions.slice(0, sessionIndex + 1), span, at, 260, { '5m': 21, '15m': 53, '60m': 200 }[frame]),
      ]));
      const scan = scanSetup({ asOf: at, frames: data, previous: prev, contract, session, quality: 'REPLAY' }, { candidate, confirmation: 65 });
      if (scan.status !== 'CANDIDATE') continue;
      const setup = scan.setup;
      const key = [session.tradeDay, setup.type, setup.side, setup.trigger].join('/');
      if (!keys.has(key)) { keys.add(key); candidates++; position = { setup, contract, progress: { ...START } }; }
    }
    if (position) excluded++;
    return { trades, candidates, excluded, metrics: summarizeTrades(trades) };
  };
}

export function walkForward(input, folds, { candidates = [80, 85, 90], minTrainingTrades = 10 } = {}) {
  if (!folds.length || folds.some(({ train, test }, index) => ![train?.from, train?.to, test?.from, test?.to].every(Number.isSafeInteger) ||
      !(train.from < train.to && train.to <= test.from && test.from < test.to) ||
      (index > 0 && folds[index - 1].test.to > test.from))) throw Error('TFEX_INVALID_FOLDS');
  if (!candidates.length || candidates.some(score => !Number.isInteger(score) || score < 65 || score > 100) ||
      !Number.isInteger(minTrainingTrades) || minTrainingTrades < 1) throw Error('TFEX_INVALID_TUNING');
  const replay = makeReplay(input);
  const trades = [];
  const windows = folds.map(({ train, test }) => {
    const trained = candidates.map(threshold => ({ threshold, ...replay(train, threshold).metrics }))
      .filter(item => item.sampleSize >= minTrainingTrades).sort((a, b) => b.expectancy - a.expectancy || b.threshold - a.threshold)[0];
    if (!trained) return { train, test, threshold: null, status: 'INSUFFICIENT_TRAINING' };
    const report = replay(test, trained.threshold);
    trades.push(...report.trades);
    return { train, test, threshold: trained.threshold, status: 'TESTED', candidates: report.candidates,
      excluded: report.excluded, metrics: report.metrics };
  });
  return { engineVersion: ENGINE_VERSION, metrics: summarizeTrades(trades), windows,
    from: folds[0].test.from, to: folds.at(-1).test.to };
}
