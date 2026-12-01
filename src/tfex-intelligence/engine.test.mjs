import assert from 'node:assert/strict';
import test from 'node:test';
import { atr, ema, pivots, vwap } from './indicators.mjs';
import { closedBars, DEFAULT_THRESHOLDS, FRAMES, scanSetup, SCORE_LIMITS } from './engine.mjs';
import { contractSize, tradeEconomics } from './risk.mjs';
import { advanceSignal, expireSignal, START } from './lifecycle.mjs';
import { demoFor } from './demo.mjs';
import { makeReplay, summarizeTrades, walkForward } from './backtest.mjs';

const bar = (time, open, high, low, close, volume = 100) => ({ time, open, high, low, close, volume });
const fees = { tickSize:.1, multiplier:200, feePerSide:30, slippageTicks:1, margin:14000 };
const plan = { side:'LONG', zone:[100,100.4], entry:100.4, trigger:100.1, stop:99, tp1:104, tp2:106, createdAt:900, expiresAt:2100, manageUntil:2700 };

test('Camarilla, Classic Pivot, EMA, ATR and session VWAP are deterministic', () => {
  assert.deepEqual(pivots({high:110,low:90,close:100}), {PP:100,R1:110,S1:90,R2:120,S2:80,H3:105.5,H4:111,L3:94.5,L4:89});
  assert.equal(ema([1,2,3,4], 3), 3);
  assert.equal(ema([1], 3), null);
  assert.equal(atr([bar(0,10,11,9,10),bar(300,11,13,10,12),bar(600,12,15,11,14)], 2), 3.5);
  assert.equal(vwap([bar(0,10,11,9,10,1),bar(300,12,13,11,12,3)]), 11.5);
  assert.equal(vwap([bar(0,10,11,9,10,null)]), null);
});

function inputs(root) {
  const { asOf, contract, frames } = demoFor(root);
  const base = root === 'S50' ? 856 : 4020;
  const width = root === 'S50' ? 2 : 5;
  return { asOf, contract: structuredClone(contract), frames: structuredClone(frames), previous: { high:base+width,low:base-width,close:base },
    session: { start:asOf-3600,end:asOf+6300 }, quality:'DEMO' };
}

test('both demo sides, score parts, raised threshold and closed-only input', () => {
  for (const [root, dir] of [['S50','LONG'],['GO','SHORT']]) {
    const input = inputs(root);
    const decision = scanSetup(input);
    assert.equal(decision.side, dir);
    assert.equal(decision.status, 'CANDIDATE');
    assert.equal(decision.setup.type, 'BREAKOUT');
    assert.equal(decision.score, Object.values(decision.setup.awards).reduce((a,b)=>a+b,0));
    for (const name of Object.keys(SCORE_LIMITS)) assert(decision.setup.awards[name] <= SCORE_LIMITS[name]);
    assert(decision.setup.rr.tp2 > decision.setup.rr.tp1);
    assert.equal(decision.setup.entry, decision.setup.zone[dir==='LONG'?1:0]);
    for (const [frame, interval] of Object.entries(FRAMES)) input.frames[frame].push(bar(input.asOf, 1, 3000, 1, 2900, 500000));
    assert.deepEqual(scanSetup(input), decision);
  }
  assert.deepEqual(closedBars([bar(700,4,8,6,6),bar(900,10,12,9,11),bar(900,10,12,9,11),bar(1200,10,12,9,11)],1200,300).map(x=>x.time),[900]);
  assert.equal(scanSetup(inputs('GO'), {...DEFAULT_THRESHOLDS,candidate:95}).status, 'WAIT_CONFIRMATION');
  assert.equal(scanSetup({...inputs('S50'),quality:'DELAYED'}).reason, 'DELAYED_DATA');
  assert.equal(scanSetup({...inputs('S50'),quality:'STALE'}).side, 'WAIT');
  const withoutCosts = inputs('S50'); delete withoutCosts.contract.feePerSide;
  assert.equal(scanSetup(withoutCosts).reason, 'METADATA_OR_SESSION');
});

test('detects trend pullback and reversal; no-trade when there is no pattern or not enough candles', () => {
  const input = inputs('S50');
  const average = ema(input.frames['15m'].map(b=>b.close),20);
  const prior = input.frames['5m'].at(-2);
  input.frames['5m'].splice(-2,2,bar(prior.time,average-.2,average+.45,average-.3,average+.3),
    bar(prior.time+300,average-.05,average+.66,average-.12,average+.5,180));
  const pullback = scanSetup(input);
  assert.equal(pullback.setup?.type,'PULLBACK');
  const reversal = inputs('S50');
  const l3 = pivots(reversal.previous).L3;
  reversal.frames['5m'].splice(-2,2,bar(prior.time,l3,l3+.1,l3-.2,l3-.05),
    bar(prior.time+300,l3-.12,l3+.6,l3-.25,l3+.5,170));
  assert.equal(scanSetup(reversal).setup?.type,'REVERSAL');
  input.frames['5m'].splice(-2,2,bar(prior.time,850,850.1,849.9,850),
    bar(prior.time+300,850,850.1,849.9,850));
  assert.equal(scanSetup(input).reason,'NO_PATTERN');
  input.frames['60m'] = input.frames['60m'].slice(0, 100);
  assert.equal(scanSetup(input).reason, 'INSUFFICIENT_HISTORY');
});

test('fees and slippage reduce RR and contract count; never exceed risk or margin', () => {
  const numbers = tradeEconomics({side:'LONG',entry:100.4,stop:99,target:104},fees);
  assert.deepEqual(numbers, { risk:380, reward:620, rr:620/380, cost:100, tickValue:20 });
  const size = contractSize({capital:50000,riskPct:4,setup:plan},fees);
  assert.equal(size.contracts,3);
  assert(size.modeledLoss <= size.budget);
  assert(size.margin + size.modeledLoss <= 50000);
  assert.equal(contractSize({capital:50000,riskPct:.5,setup:plan},fees).contracts,0);
  assert.equal(contractSize({capital:50000,riskPct:10,setup:plan},{...fees,margin:null}),null);
  assert.equal(tradeEconomics({side:'SHORT',entry:100,stop:99,target:106},fees),null);
});

test('lifecycle does not activate on touch or confirmation; stop wins ambiguous OHLC', () => {
  const seen = advanceSignal(plan,START,bar(900,99.6,100.5,99.5,100.4));
  assert.deepEqual(seen.events.map(e=>e.status),['ENTRY_TOUCHED']);
  assert.equal(advanceSignal(plan,seen.progress,bar(900,99.6,100.5,99.5,100.4)).events.length,0);
  const confirmed = advanceSignal(plan,seen.progress,bar(1200,100.1,101,99.5,100.5));
  assert.deepEqual(confirmed.events.map(e=>e.status),['CONFIRMED']);
  assert.equal(advanceSignal(plan,confirmed.progress,bar(1500,102,107,101,104)).progress.modeledEntry,null);
  const both = advanceSignal(plan,confirmed.progress,bar(1500,100.2,108,98.9,105));
  assert.deepEqual(both.events.map(e=>e.status),['ACTIVE','STOP_LOSS']);
  assert.match(both.events[1].detail,/ORDER_UNKNOWN/);
  const targets = advanceSignal(plan,confirmed.progress,bar(1500,100.2,107,99.9,106));
  assert.deepEqual(targets.events.map(e=>e.status),['ACTIVE','TP1','TP2']);
  assert.equal(advanceSignal(plan,START,bar(900,100,101,98.5,100)).progress.status,'INVALIDATED');
  assert.equal(expireSignal(plan,START,2100,bar(1500,100,101,99.8,100)).events.length,0);
  assert.equal(expireSignal(plan,START,2100,bar(1800,100,101,99.8,100)).events[0].status,'EXPIRED');
});

test('historical replay evaluates only closed candles and rejects overlapping evaluation folds', () => {
  const input = inputs('S50');
  const startHour = input.asOf - input.asOf % 3600;
  const sessions = [
    {start:startHour-240*3600,end:startHour-3600,tradeDay:'2026-11-30'},
    {start:startHour-3600,end:input.asOf+1800,tradeDay:'2026-12-01'},
  ];
  const setup = scanSetup(input).setup;
  const [a,b]=setup.zone;
  const bounded = bar(input.asOf,a,b+.2,a-.1,b);
  const data = { frames: structuredClone(input.frames), sessions, daily:[{time:'2026-11-30',...input.previous}],
    contract:input.contract, costs:[{from:startHour-10000,to:input.asOf+2000,...fees}] };
  data.frames['5m'].push(bounded, bar(input.asOf+300,a,b+.3,a-.1,b+.1),
    bar(input.asOf+600,a,setup.tp2+.1,a-.1,setup.tp2));
  const range = {from:input.asOf,to:input.asOf+2200};
  const report = makeReplay(data)(range,80);
  assert.equal(report.metrics.sampleSize,1);
  assert.equal(report.trades[0].settledAs,'TP2');
  data.frames['5m'].push(bar(input.asOf+3300,55,66,44,60));
  const month = 30 * 86400;
  const outOfSample = structuredClone(data);
  for (const frame of Object.keys(FRAMES)) {
    outOfSample.frames[frame].push(...data.frames[frame].map(item => ({ ...item, time:item.time+month })));
  }
  outOfSample.sessions.push(...data.sessions.map((row,index)=>({ ...row, start:row.start+month,end:row.end+month,tradeDay:index?'2026-12-31':'2026-12-30' })));
  outOfSample.daily.push({ ...data.daily[0], time:'2026-12-30' });
  outOfSample.costs.push(...data.costs.map(row=>({ ...row,from:row.from+month,to:row.to+month })));
  const trained=walkForward(outOfSample,[{train:range,test:{from:range.from+month,to:range.to+month}}],{minTrainingTrades:1});
  assert.equal(trained.windows[0].status,'TESTED');
  assert.equal(trained.windows[0].threshold,90);
  assert.equal(trained.metrics.sampleSize,1);
  const after = makeReplay(data)(range,80);
  assert.deepEqual(after,report);
  assert.throws(()=>walkForward(data,[{train:{from:1,to:10},test:{from:9,to:12}}]),/INVALID_FOLDS/);
  const insufficient = walkForward(data,[{train:{from:1,to:10},test:range}]);
  assert.equal(insufficient.windows[0].status,'INSUFFICIENT_TRAINING');
  assert.equal(insufficient.metrics.winRate,null);
  assert.deepEqual(summarizeTrades([{net:100},{net:-50},{net:150},{net:-100}]),{
    sampleSize:4, winRate:.5, expectancy:25, profitFactor:250/150, maxDrawdown:100, netPnl:100 });
});
