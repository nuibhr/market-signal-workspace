import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAssistantIntent,
  detectThaiStockAliases,
  fetchGlobalMacroPulse,
  fetchMarketSentiment,
  formatCompactOnlineResearchLines,
  resetAssistantIntelligenceCaches,
} from './assistant-intelligence.mjs';
import { detectSymbols, researchWithGrok } from './grok-client.mjs';

test('detectThaiStockAliases resolves Thai company names and DR disambiguation with 0 AI tokens', () => {
  assert.deepEqual(detectThaiStockAliases('ปตท. กับ แอดวานซ์ ตัวไหนน่าสนใจ'), ['PTT', 'ADVANC']);
  assert.deepEqual(detectThaiStockAliases('ปตท.สผ. งบดีไหม'), ['PTTEP']);
  assert.deepEqual(detectThaiStockAliases('เอ็นวิเดีย ตอนนี้แพงไหม'), ['NVDA']);
  assert.deepEqual(detectThaiStockAliases('เช็ก เอ็นวิเดีย ดีอาร์ กระดานไทย'), ['NVDA80']);
  assert.deepEqual(detectThaiStockAliases('อาลีบาบา และ โซนี่'), ['BABA80', 'SONY80']);

  const merged = detectSymbols('ช่วยดู ปตท กับ แอปเปิล หน่อย', 'SCB');
  assert.deepEqual(merged, { symbols: ['PTT', 'AAPL'], explicitMatched: true });
});

test('classifyAssistantIntent routes stock, macro, and zero-API general questions cleanly', () => {
  const stockRoute = classifyAssistantIntent('วิเคราะห์ NVDA80 ให้หน่อย', { symbols: ['NVDA80'], explicitMatched: true });
  assert.equal(stockRoute.intent, 'stock');
  assert.equal(stockRoute.needsStock, true);
  assert.equal(stockRoute.needsMacro, false);

  const macroRoute = classifyAssistantIntent('วันนี้ตลาดโลก ทองคำ และ Fear & Greed เป็นไงบ้าง', { symbols: ['PTT'], explicitMatched: false });
  assert.equal(macroRoute.intent, 'macro');
  assert.equal(macroRoute.needsStock, false);
  assert.equal(macroRoute.needsMacro, true);
  assert.equal(macroRoute.needsSentiment, true);
  assert.equal(macroRoute.needsMarketNews, true);

  const generalRoute = classifyAssistantIntent('หลักการวางแผน 2R คืออะไร สอนมือใหม่หน่อย', { symbols: ['PTT'], explicitMatched: false });
  assert.equal(generalRoute.intent, 'general');
  assert.equal(generalRoute.needsStock, false);
  assert.equal(generalRoute.needsMacro, false);
  assert.equal(generalRoute.needsSentiment, false);

  const onScreenRoute = classifyAssistantIntent('ตัวนี้แนวรับเท่าไหร่ คัทลอสตรงไหน', { symbols: ['PTT'], explicitMatched: false });
  assert.equal(onScreenRoute.intent, 'stock');
  assert.equal(onScreenRoute.needsStock, true);
  assert.equal(onScreenRoute.referencesOnScreen, true);
});

test('macro pulse, sentiment, and online research format into ultra-compact prompt lines', async () => {
  resetAssistantIntelligenceCaches();
  const macro = await fetchGlobalMacroPulse({
    force: true,
    yfClient: {
      quote: async () => [
        { symbol: '^SET.BK', regularMarketPrice: 1455.2, regularMarketChangePercent: 0.65 },
        { symbol: 'GC=F', regularMarketPrice: 2680.5, regularMarketChangePercent: 1.12 },
        { symbol: 'USDTHB=X', regularMarketPrice: 34.05, regularMarketChangePercent: -0.1 },
      ],
    },
  });
  assert.ok(macro.summary.includes('SET 1,455.2 (+0.65%)'));
  assert.ok(macro.summary.includes('ทองคำ $2,680.5 (+1.12%)'));
  assert.ok(macro.summary.includes('USD/THB 34.05 (-0.1%)'));

  const sentiment = await fetchMarketSentiment({
    force: true,
    fetcher: async (url) => {
      if (url.includes('cnn.io')) {
        return new Response(JSON.stringify({ fear_and_greed: { score: 28.4, rating: 'fear' } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: [{ value: '72', value_classification: 'Greed' }] }), { status: 200 });
    },
  });
  assert.ok(sentiment.summary.includes('28/100 [กลัว (Fear)]'));
  assert.ok(sentiment.summary.includes('72/100 [โลภ (Greed)]'));

  const researchLines = formatCompactOnlineResearchLines({
    status: 'available',
    symbol: 'NVDA',
    currency: 'USD',
    targetMean: 242.4,
    upsidePct: 62.4,
    analystCount: 59,
    counts: { buy: 49, hold: 8, sell: 2 },
    fundamentals: { trailingPE: 16.7, forwardPE: 9.0, roePct: 91.5, revenueGrowthPct: 103.2, fiftyTwoWeekLow: 124, fiftyTwoWeekHigh: 243 },
    news: [{ title: 'NVIDIA launches next-gen AI rack' }, { title: 'Data center demand surges' }],
    sourceLabel: 'Yahoo Finance Online',
  });
  assert.equal(researchLines.length, 2);
  assert.ok(researchLines[0].includes('เป้าวิเคราะห์เฉลี่ย 242.4 USD (+62.4%)'));
  assert.ok(researchLines[0].includes('P/E 16.7x'));
  assert.ok(researchLines[1].includes('NVIDIA launches next-gen AI rack'));
});

test('researchWithGrok routes macro queries to macro+sentiment feeds and skips stock calls for general questions', async () => {
  let stockCalls = 0;
  let capturedPrompt = '';
  const macroRes = await researchWithGrok('วันนี้ตลาดโลก ทองคำ และอารมณ์ตลาดเป็นไงบ้าง', 'PTT', {
    env: { GROK_API_KEY: 'xai-test-key' },
    liveDiagnoser: async () => { stockCalls++; return null; },
    macroLoader: async () => ({ summary: '• ภาพรวมตลาดโลกสด (Yahoo Macro): SET 1,455 (+0.6%) | ทองคำ $2,680 (+1.1%)' }),
    sentimentLoader: async () => ({ summary: '• ดัชนีอารมณ์ตลาดโลก: ตลาดหุ้นสหรัฐฯ (CNN Fear & Greed): 30/100 [กลัว (Fear)]' }),
    headlinesLoader: async () => ({ summary: '• พาดหัวข่าวตลาดล่าสุด: 1) กนง. จับตาเงินเฟ้อ' }),
    fetcher: async (_url, init) => {
      capturedPrompt = JSON.parse(init.body).messages.at(-1).content;
      return new Response(
        JSON.stringify({ model: 'grok-3-mini', choices: [{ message: { content: 'ตลาดโลกวันนี้ทองคำบวกและ SET ฟื้นตัวครับ' } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.equal(stockCalls, 0);
  assert.equal(macroRes.intent, 'macro');
  assert.match(capturedPrompt, /ทองคำ \$2,680/);
  assert.match(capturedPrompt, /CNN Fear & Greed/);
  assert.match(macroRes.sources[0].title, /Global Macro Pulse/);

  // Pure general investing question -> 0 stock calls, 0 macro calls!
  let macroCalls = 0;
  const genRes = await researchWithGrok('สอนหลักการวางแผนความเสี่ยง 2R หน่อย', 'PTT', {
    env: { GROK_API_KEY: 'xai-test-key' },
    liveDiagnoser: async () => { stockCalls++; return null; },
    macroLoader: async () => { macroCalls++; return null; },
    fetcher: async (_url, init) => {
      capturedPrompt = JSON.parse(init.body).messages.at(-1).content;
      return new Response(
        JSON.stringify({ model: 'grok-3-mini', choices: [{ message: { content: 'หลัก 2R คือตั้งเป้ากำไร 2 เท่าของระยะคัทลอสครับ' } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.equal(stockCalls, 0);
  assert.equal(macroCalls, 0);
  assert.equal(genRes.intent, 'general');
  assert.match(capturedPrompt, /คำถามทั่วไป ไม่ต้องดึงราคาตลาด/);
});
