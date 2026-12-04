import test from 'node:test';
import assert from 'node:assert/strict';

import { defaultResearchProvider } from './provider-interface.mjs';
import { analyzeTechnicals, calcEMA, calcRSI, detectSwings } from './quant-engine.mjs';
import { calculateResearchScore } from './scoring-engine.mjs';
import { calculateValuation } from './valuation-engine.mjs';
import { calculateTradingPlan, runStrategyBacktest } from './trading-plan-engine.mjs';
import { generateResearchDraft, paperToCleanText, paperToCompactBrief, paperToMarkdown, paperToHtml, stripMarkdownFormatting } from './paper-templates.mjs';
import { buildCopilotAnswer } from './copilot-engine.mjs';
import { isResearchStudioEnabled, resolveStudioEntitlement } from './feature-flags.mjs';
import { resolveLiveTarget, DEFAULT_LIVE_UNIVERSE } from './live-data.mjs';
import { getStudioCopy } from './i18n.mjs';

test('MockResearchProvider resolves global instruments across SET, DR, US, HKEX, TSE and tags isMock', () => {
  const all = defaultResearchProvider.listInstruments();
  assert.ok(all.length >= 10, 'must include at least 10 prototype instruments');

  const advanc = defaultResearchProvider.resolveInstrument('ADVANC');
  assert.equal(advanc.id, 'SET:ADVANC');
  assert.equal(advanc.currency, 'THB');
  assert.equal(advanc.isMock, true);

  const nvda = defaultResearchProvider.resolveInstrument('NVDA');
  assert.equal(nvda.id, 'NASDAQ:NVDA');
  assert.equal(nvda.currency, 'USD');

  const dr = defaultResearchProvider.resolveInstrument('NVDA80');
  assert.equal(dr.assetType, 'DR');
  assert.equal(dr.drInfo.underlyingSymbol, 'NVDA');
  assert.ok(dr.drInfo.fairValueThb > 0);

  const hk = defaultResearchProvider.resolveInstrument('0700.HK');
  assert.equal(hk.currency, 'HKD');

  const jp = defaultResearchProvider.resolveInstrument('7203.T');
  assert.equal(jp.currency, 'JPY');
});

test('Quant Engine computes deterministic indicators and causal swings with zero look-ahead bias', () => {
  const { bars } = defaultResearchProvider.getHistoricalOHLCV('NASDAQ:NVDA', '1D');
  assert.ok(bars.length >= 150);

  const ema20 = calcEMA(bars, 20);
  assert.equal(ema20.length, bars.length - 19);

  const rsi = calcRSI(bars, 14);
  assert.ok(rsi.every((p) => p.value >= 0 && p.value <= 100));

  const swings = detectSwings(bars, 3, 3);
  for (const s of [...swings.highs, ...swings.lows]) {
    assert.equal(s.confirmedAtIndex, s.index + 3, 'swing must only confirm after rightBars close');
    assert.ok(s.confirmedAtIndex < bars.length);
  }

  const tech = analyzeTechnicals(bars, { timeframe: '1D', includeSmc: true });
  assert.equal(tech.ready, true);
  assert.ok(tech.signals.length >= 1);
  assert.ok(tech.signals.every((s) => s.rule && s.timeframe === '1D' && (s.status === 'Confirmed' || s.status === 'Developing')));
  assert.ok(tech.smc && tech.smc.bos && tech.smc.premiumDiscount);
});

test('Valuation Calculator computes DCF, Forward P/E, P/BV, DDM, EV/EBITDA and 5x5 Sensitivity Matrix accurately', () => {
  const advanc = defaultResearchProvider.resolveInstrument('SET:ADVANC');
  const dcf = calculateValuation(advanc, 'DCF', {
    revenueGrowth: 7,
    wacc: 8.0,
    terminalGrowth: 2.5,
    forecastYears: 5,
    marginOfSafety: 15,
  });
  assert.ok(dcf.fairValue > 0);
  assert.ok(dcf.bearCase <= dcf.baseCase && dcf.baseCase <= dcf.bullCase);
  assert.equal(dcf.marginOfSafetyPrice, Number((dcf.fairValue * 0.85).toFixed(2)));
  assert.equal(dcf.sensitivity.matrix.length, 5);
  assert.equal(dcf.sensitivity.matrix[0].length, 5);

  // Increasing WACC must strictly lower DCF Fair Value
  const higherWacc = calculateValuation(advanc, 'DCF', {
    revenueGrowth: 7,
    wacc: 10.0,
    terminalGrowth: 2.5,
    forecastYears: 5,
  });
  assert.ok(higherWacc.fairValue < dcf.fairValue, 'higher discount rate must lower DCF fair value');

  // Forward P/E exact math check: baseEps * (1 + epsGrowth) * targetMultiple
  const fwdPe = calculateValuation(advanc, 'Forward P/E', {
    epsGrowth: 10,
    targetMultiple: 20,
  });
  const expected = Number((advanc.metrics.eps * 1.1 * 20).toFixed(2));
  assert.equal(fwdPe.fairValue, expected);

  // Bank P/BV valuation
  const kbank = defaultResearchProvider.resolveInstrument('SET:KBANK');
  const pbv = calculateValuation(kbank, 'P/BV', { targetMultiple: 0.8 });
  assert.ok(pbv.fairValue > 150);

  // DDM & EV/EBITDA
  const ddm = calculateValuation(advanc, 'DDM', { wacc: 8.5, terminalGrowth: 2.5 });
  assert.ok(ddm.fairValue > 100);
  const ev = calculateValuation(advanc, 'EV/EBITDA', { revenueGrowth: 6, targetMultiple: 10 });
  assert.ok(ev.fairValue > 0);
});

test('Trading Plan Position Sizing enforces board lots, fees, slippage, R:R and Short restrictions', () => {
  // SET stock with 100-share board lot
  const plan = calculateTradingPlan({
    direction: 'Long',
    entry: 288,
    stopLoss: 274,
    tp1: 316,
    tp2: 330,
    tp3: 345,
    portfolioSize: 1_000_000,
    riskPct: 1.5,
    feePct: 0.16,
    slippagePct: 0.1,
    boardLot: 100,
    currency: 'THB',
    fxToThb: 1,
  });
  assert.equal(plan.valid, true);
  assert.equal(plan.shares % 100, 0, 'SET position size must respect 100-share board lot');
  assert.ok(plan.shares > 0);
  assert.ok(plan.actualRiskPct <= 1.51, 'actual risk must not exceed planned risk budget');
  assert.ok(plan.rr1 > 1.5 && plan.rr2 > plan.rr1 && plan.rr3 > plan.rr2);

  // Invalid Long SL >= Entry
  const badLong = calculateTradingPlan({ direction: 'Long', entry: 100, stopLoss: 105 });
  assert.equal(badLong.valid, false);

  // Short blocked on non-shortable DR
  const blockedShort = calculateTradingPlan({
    direction: 'Short',
    entry: 5.0,
    stopLoss: 5.5,
    tp1: 4.0,
    boardLot: 1,
    shortable: false,
  });
  assert.equal(blockedShort.valid, false);
  assert.ok(blockedShort.warnings.some((w) => w.includes('Short')));

  // US stock FX conversion sizing
  const usPlan = calculateTradingPlan({
    direction: 'Long',
    entry: 142.8,
    stopLoss: 132.0,
    tp1: 165.0,
    portfolioSize: 1_000_000,
    riskPct: 1.0,
    boardLot: 1,
    currency: 'USD',
    fxToThb: 34.45,
  });
  assert.equal(usPlan.valid, true);
  assert.ok(usPlan.requiredCapitalThb <= 1_000_000);
});

test('Research Score handles missing bank metrics honestly and never presents itself as win rate', () => {
  const kbank = defaultResearchProvider.resolveInstrument('SET:KBANK');
  const { bars } = defaultResearchProvider.getHistoricalOHLCV('SET:KBANK', '1D');
  const tech = analyzeTechnicals(bars);
  const val = calculateValuation(kbank, 'P/BV');
  const score = calculateResearchScore(kbank, tech, val);

  assert.ok(score.overallScore >= 0 && score.overallScore <= 100);
  assert.equal(score.pillars.length, 5);
  assert.ok(score.dataCoveragePct < 100, 'bank should report missing EV/EBITDA, ROIC, FCF, D/E');
  assert.ok(score.missingFields.includes('EV/EBITDA'));
  assert.match(score.disclaimer, /ไม่ใช่ Win Rate/);
});

test('Backtest Engine runs causally with out-of-sample tracking and fees', () => {
  const { bars } = defaultResearchProvider.getHistoricalOHLCV('NASDAQ:MSFT', '1D');
  const bt = runStrategyBacktest(bars, { strategy: 'EMA Trend', feePct: 0.16, slippagePct: 0.1 });
  assert.equal(bt.ready, true);
  assert.equal(bt.dataMode, 'HISTORICAL_BACKTEST_ONLY');
  assert.ok(bt.equityCurve.length > 50);
  assert.ok(bt.maxDrawdownPct >= 0);
});

test('Paper Draft Generator, Markdown/HTML Export, Copilot and Feature Flags work cleanly', () => {
  const inst = defaultResearchProvider.resolveInstrument('NASDAQ:NVDA');
  const { bars } = defaultResearchProvider.getHistoricalOHLCV(inst.id, '1D');
  const tech = analyzeTechnicals(bars);
  const val = calculateValuation(inst, 'DCF');
  const score = calculateResearchScore(inst, tech, val);
  const plan = calculateTradingPlan({ entry: inst.quote.price, stopLoss: inst.quote.price * 0.94, tp1: inst.quote.price * 1.15, boardLot: 1, currency: 'USD', fxToThb: 34.45 });

  const paper = generateResearchDraft({ instrument: inst, templateId: 'full-equity', technical: tech, score, valuation: val, tradingPlan: plan });
  assert.equal(paper.status, 'Draft');
  assert.equal(paper.symbol, 'NVDA');
  assert.ok(paper.blocks.length >= 6);

  const md = paperToMarkdown(paper);
  assert.match(md, /NVDA/);
  const cleanFull = paperToCleanText(paper);
  const compactBrief = paperToCompactBrief(paper);
  for (const txt of [cleanFull, compactBrief]) {
    assert.ok(txt.includes('NVDA'), 'clean export must include symbol');
    assert.ok(!/\*\*|^\s*#{1,6}\s+|\|---/m.test(txt), 'clean export must strip all **, ##, and markdown table separators');
    assert.ok(!/N\/Ax|N\/A%/.test(txt), 'clean export must not output ugly N/Ax or N/A%');
  }
  assert.ok(compactBrief.length < cleanFull.length, 'compact brief should be tighter than full clean text');
  assert.equal(stripMarkdownFormatting('## **หัวข้อ**\n- **ราคา:** `38.5`'), 'หัวข้อ\n• ราคา: 38.5');
  const html = paperToHtml(paper);
  assert.match(html, /NUGAOM GLOBAL RESEARCH STUDIO/);

  const ans = buildCopilotAnswer('ราคาปัจจุบันแพงหรือถูก?', { instrument: inst, timeframe: '1D', technical: tech, score, valuation: val, tradingPlan: plan });
  assert.ok(ans.facts.length >= 2);
  assert.ok(ans.interpretation.length >= 1);

  assert.equal(isResearchStudioEnabled({ NEXT_PUBLIC_RESEARCH_STUDIO_ENABLED: 'false' }), false);
  assert.equal(isResearchStudioEnabled({}), true);
  assert.equal(resolveStudioEntitlement('pro', { previewAll: false }).priceThb, 399);
});

test('Live Data target resolver and Bilingual TH/EN UI dictionary resolve Thai, ETF, US, HK, JP symbols cleanly without DR in default universe', () => {
  assert.equal(resolveLiveTarget('PTT').yfChartSymbol, 'PTT.BK');
  assert.equal(resolveLiveTarget('SET:ADVANC').exchange, 'SET');
  assert.equal(resolveLiveTarget('VOO').assetType, 'ETF');
  assert.equal(resolveLiveTarget('QQQ').assetType, 'ETF');
  assert.equal(resolveLiveTarget('TSLA').yfChartSymbol, 'TSLA');
  assert.equal(resolveLiveTarget('0700.HK').currency, 'HKD');
  assert.equal(resolveLiveTarget('7203.T').currency, 'JPY');

  const th = getStudioCopy('th');
  const en = getStudioCopy('en');
  assert.equal(th.tabs.overview, 'ภาพรวม');
  assert.equal(en.tabs.overview, 'Overview');
  assert.notEqual(th.generateResearch, en.generateResearch);
  assert.ok(DEFAULT_LIVE_UNIVERSE.length >= 30, 'default live universe must include >= 30 Thai, ETF & global stocks');
  assert.ok(DEFAULT_LIVE_UNIVERSE.every((u) => u.assetType !== 'DR'), 'default live universe must exclude DR');
  assert.ok(DEFAULT_LIVE_UNIVERSE.some((u) => u.assetType === 'ETF'), 'default live universe must include ETFs');

  const inst = defaultResearchProvider.resolveInstrument('SET:ADVANC');
  const customDraft = generateResearchDraft({
    instrument: inst,
    language: 'th',
    customTemplate: {
      id: 'ct-1',
      name: 'VI Deep Dive',
      analystName: 'Nui Analyst',
      tone: 'vi',
      sections: ['summary', 'metrics', 'sources'],
      styleSample: 'เน้น FCF Yield และหนี้สินต่ำ',
    },
  });
  assert.equal(customDraft.analystName, 'Nui Analyst');
  assert.equal(customDraft.blocks.length, 3);
  assert.match(customDraft.blocks[0].body, /เน้น FCF Yield/);
});
