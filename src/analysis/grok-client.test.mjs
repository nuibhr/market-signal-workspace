import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server.js';

const dir = mkdtempSync(join(tmpdir(), 'grok-test-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');
process.env.SESSION_SECRET = 'fixture-session-secret-at-least-32-characters';

const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { storage } = await import('../storage/database.mjs');
const { importIaaRecords } = await import('../research/consensus-store.mjs');
const { upsertLineMember, createSession } = await import('../membership/store.mjs');
const { SESSION_COOKIE } = await import('../membership/server.mjs');
const { analyzeStockWithGrok, callGrokChat, cleanNaturalChatText, detectSymbols, researchWithGrok, resolveDrUnderlying, resolveGrokProvider } = await import('./grok-client.mjs');
const { POST: researchPost } = await import('../app/api/research/route.js');

test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

test('resolveGrokProvider auto-detects xAI Grok vs Groq keys cleanly', () => {
  assert.equal(resolveGrokProvider({}), null);

  const xai = resolveGrokProvider({ GROK_API_KEY: 'xai-fixture-token' });
  assert.equal(xai.id, 'xai');
  assert.equal(xai.endpoint, 'https://api.x.ai/v1/chat/completions');
  assert.equal(xai.label, 'xAI Grok');

  const groqFromGrokVar = resolveGrokProvider({ GROK_API_KEY: 'gsk_fixture-token' });
  assert.equal(groqFromGrokVar.id, 'groq');
  assert.equal(groqFromGrokVar.endpoint, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(groqFromGrokVar.label, 'Groq AI');

  const groqDedicated = resolveGrokProvider({ GROQ_API_KEY: 'gsk_another-token' });
  assert.equal(groqDedicated.id, 'groq');
});

test('callGrokChat maps 401/403 and 429 cleanly', async () => {
  await assert.rejects(
    callGrokChat({
      messages: [{ role: 'user', content: 'hi' }],
      env: { GROK_API_KEY: 'xai-bad' },
      fetcher: async () => new Response('unauthorized', { status: 401 }),
    }),
    /GROK_AUTH_FAILED/
  );
  await assert.rejects(
    callGrokChat({
      messages: [{ role: 'user', content: 'hi' }],
      env: { GROQ_API_KEY: 'gsk_rate' },
      fetcher: async () => new Response('rate limit', { status: 429 }),
    }),
    /GROK_RATE_LIMIT/
  );
});

test('analyzeStockWithGrok and researchWithGrok ground answers with SQLite price & consensus', async () => {
  await storage.run(
    'INSERT INTO scanner_candles(symbol, timeframe, time, bar_json, source) VALUES(?, ?, ?, ?, ?)',
    'PTT',
    '1d',
    '2026-11-18',
    JSON.stringify({ time: '2026-11-18', open: 37.5, high: 38.5, low: 37.25, close: 38.25, volume: 90000000 }),
    'SET EOD'
  );
  await importIaaRecords([
    { symbol: 'PTT', broker_name: 'PI', fiscal_period: 'FY2026', target_price: 44, recommendation: 'Buy', source_as_of: '2026-11-15' },
  ]);

  let capturedAnalyzePrompt = '';
  const analysis = await analyzeStockWithGrok('PTT', {
    env: { GROK_API_KEY: 'xai-test-key' },
    fetcher: async (url, init) => {
      assert.equal(url, 'https://api.x.ai/v1/chat/completions');
      const body = JSON.parse(init.body);
      capturedAnalyzePrompt = body.messages[1].content;
      return new Response(
        JSON.stringify({
          model: 'grok-3-mini',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  headline: 'PTT ทรงตัวเหนือแนวรับระยะสั้น',
                  technicalView: 'ราคาปิดที่ 38.25 บาท ยืนในกรอบ 37.25–38.50',
                  fundamentalView: 'IAA Consensus เป้าหมาย 44 บาท',
                  riskPlan: 'ตั้งจุด Stop Loss ไม่เกิน 8% และวางเป้าหมาย 2R',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  assert.match(capturedAnalyzePrompt, /38\.25/);
  assert.match(capturedAnalyzePrompt, /44 THB/);
  assert.equal(analysis.status, 'available');
  assert.equal(analysis.provider, 'xAI Grok');
  assert.equal(analysis.analysis.headline, 'PTT ทรงตัวเหนือแนวรับระยะสั้น');

  const qa = await researchWithGrok('PTT เป้าหมายนักวิเคราะห์เท่าไหร่', 'PTT', {
    env: { GROQ_API_KEY: 'gsk_test-key' },
    fetcher: async (url) => {
      assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
      return new Response(
        JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          choices: [{ message: { content: 'PTT ปิดล่าสุด 38.25 บาท เป้าหมาย Consensus 44 บาท' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.match(qa.answer, /38\.25/);
  assert.match(qa.provider, /Groq AI/);
});

test('detectSymbols and researchWithGrok prioritize question symbol (nvda80) over unrelated selectedSymbol (PTT) and resolve DR underlying', async () => {
  const detected = detectSymbols('วิเคราะห์ nvda80 ให้หน่อย', 'PTT');
  assert.deepEqual(detected, { symbols: ['NVDA80'], explicitMatched: true });

  const dr = resolveDrUnderlying('nvda80');
  assert.equal(dr.underlying, 'NVDA');
  assert.equal(dr.ratio, 200);

  await storage.run(
    'INSERT INTO scanner_candles(symbol, timeframe, time, bar_json, source) VALUES(?, ?, ?, ?, ?)',
    'NVDA',
    '1d',
    '2026-11-18',
    JSON.stringify({ time: '2026-11-18', open: 145, high: 148, low: 144, close: 147.2, volume: 50000000 }),
    'US EOD'
  );
  await importIaaRecords([
    { symbol: 'NVDA', market: 'us', broker_name: 'FMP Analyst Consensus', fiscal_period: '12M_FWD', target_price: 165, recommendation: 'Buy', currency: 'USD', source_as_of: '2026-11-15' },
  ]);

  let sentUserPrompt = '';
  const qa = await researchWithGrok('วิเคราะห์ nvda80 ให้หน่อย', 'PTT', {
    env: { GROK_API_KEY: 'xai-test-key' },
    fetcher: async (_url, init) => {
      const body = JSON.parse(init.body);
      sentUserPrompt = body.messages[1].content;
      return new Response(
        JSON.stringify({
          model: 'grok-3-mini',
          choices: [{ message: { content: 'NVDA80 อ้างอิง NVDA ราคา 147.2 USD เป้าหมาย 165 USD' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  assert.match(sentUserPrompt, /หุ้นที่ผู้ใช้ถามถึง: NVDA80/);
  assert.match(sentUserPrompt, /อ้างอิงหุ้นแม่ NVDA/);
  assert.match(sentUserPrompt, /147\.2 USD/);
  assert.match(sentUserPrompt, /165 USD/);
  assert.doesNotMatch(sentUserPrompt, /PTT/);
  assert.match(qa.answer, /NVDA80/);
});

test('POST /api/research enforces login and returns 503 GROK_NOT_CONFIGURED when no key in prod', async () => {
  const prevOrigin = process.env.APP_ORIGIN;
  const prevDev = process.env.LOCAL_DEV_MODE;
  const prevGrok = process.env.GROK_API_KEY;
  const prevGroq = process.env.GROQ_API_KEY;
  process.env.APP_ORIGIN = 'http://localhost:3000';
  delete process.env.LOCAL_DEV_MODE;
  delete process.env.GROK_API_KEY;
  delete process.env.GROQ_API_KEY;

  try {
    const guestRes = await researchPost(
      new NextRequest('http://localhost:3000/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
        body: JSON.stringify({ symbol: 'PTT' }),
      })
    );
    assert.equal(guestRes.status, 401);

    const member = await upsertLineMember({ lineId: 'U_GROK_USER_00000000000000000001', displayName: 'Grok Tester' });
    await storage.run('UPDATE members SET subscription_ends_at = ? WHERE id = ?', new Date(Date.now() + 86400000).toISOString(), member.id);
    const sess = await createSession(member.id);

    const noKeyRes = await researchPost(
      new NextRequest('http://localhost:3000/api/research', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:3000',
          cookie: `${SESSION_COOKIE}=${sess.value}`,
        },
        body: JSON.stringify({ symbol: 'PTT' }),
      })
    );
    assert.equal(noKeyRes.status, 503);
    const body = await noKeyRes.json();
    assert.equal(body.error, 'GROK_NOT_CONFIGURED');
  } finally {
    if (prevOrigin === undefined) delete process.env.APP_ORIGIN; else process.env.APP_ORIGIN = prevOrigin;
    if (prevDev === undefined) delete process.env.LOCAL_DEV_MODE; else process.env.LOCAL_DEV_MODE = prevDev;
    if (prevGrok === undefined) delete process.env.GROK_API_KEY; else process.env.GROK_API_KEY = prevGrok;
    if (prevGroq === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = prevGroq;
  }
});

test('researchWithGrok and analyzeStockWithGrok inject real-time quotes, technicals, DR Fair Value, and multi-turn history', async () => {
  const dynamic = detectSymbols('ช่วยดู GOOG80 กับ SCC.BK หน่อย', null);
  assert.deepEqual(dynamic, { symbols: ['GOOG80', 'SCC'], explicitMatched: true });

  const mockDiagnoser = async (sym) => {
    if (sym === 'NVDA80') {
      return {
        status: 'available',
        symbol: 'NVDA80',
        row: {
          symbol: 'NVDA80',
          market: 'dr',
          price: 27.75,
          changePercent: 1.83,
          dataAsOf: '2026-11-24T09:10:00.000Z',
          source: 'Yahoo Finance · Live Market',
          rsi: 56.4,
          rvol: 1.9,
          ema20: 26.8,
          ema50: 25.4,
          buyZone: '26.50 - 27.00 ฿',
          sl: '25.25',
          tp1: '30.50',
          tp2: '32.00',
          underlying: 'NVDA',
          underlyingUsd: 165.4,
          currency: 'USD',
          fxRate: 33.9,
          fairPrice: 28.04,
          diffPct: -1.03,
          spreadStatus: 'DISCOUNT',
          tradingHours: { label: '🌞 รอบกลางวัน 08:00–16:30 น. · 🌙 รอบกลางคืน 19:00–02:45 น.' },
        },
      };
    }
    if (sym === 'NVDA') {
      return {
        status: 'available',
        symbol: 'NVDA',
        row: {
          symbol: 'NVDA',
          market: 'us',
          price: 165.4,
          changePercent: 2.15,
          dataAsOf: '2026-11-24T09:10:00.000Z',
          source: 'Yahoo Finance · Live Market',
          stageLabel: 'Stage 2 ขาขึ้น',
          entry: 162,
          stopLoss: 152,
          tp1: 182,
        },
      };
    }
    return { status: 'not_found', symbol: sym, row: null };
  };

  let sentMessages = [];
  const qa = await researchWithGrok('ตัวนี้แนวรับเท่าไหร่ และแพงกว่าหุ้นแม่ไหม', null, {
    env: { GROK_API_KEY: 'xai-test-key' },
    history: [
      { role: 'user', text: 'ช่วยเช็ก NVDA80 ตอนนี้หน่อย' },
      { role: 'assistant', text: 'NVDA80 เคลื่อนไหวตาม NVDA ครับ' },
    ],
    liveDiagnoser: mockDiagnoser,
    fetcher: async (_url, init) => {
      sentMessages = JSON.parse(init.body).messages;
      return new Response(
        JSON.stringify({
          model: 'grok-3-mini',
          choices: [{ message: { content: 'NVDA80 เรียลไทม์ 27.75 บาท (Discount -1.03% เทียบ Fair Value 28.04 บาท) โซนรับ 26.50-27.00 SL 25.25 TP1 30.50' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  // 1) System + 2 history turns + 1 current user message
  assert.equal(sentMessages.length, 4);
  assert.equal(sentMessages[1].role, 'user');
  assert.match(sentMessages[1].content, /NVDA80/);
  const currentPrompt = sentMessages[3].content;
  assert.match(currentPrompt, /ราคาเรียลไทม์ NVDA80/);
  assert.match(currentPrompt, /27\.75 บาท \(\+1\.83%\)/);
  assert.match(currentPrompt, /FairValue=28\.04 บาท/);
  assert.match(currentPrompt, /19:00–02:45/);
  assert.match(currentPrompt, /ราคาเรียลไทม์หุ้นแม่ NVDA/);
  assert.match(currentPrompt, /165\.4 USD/);
  assert.match(qa.sources[0].title, /Real-Time Quotes/);

  const stockAnalysis = await analyzeStockWithGrok('NVDA80', {
    env: { GROK_API_KEY: 'xai-test-key' },
    liveDiagnoser: mockDiagnoser,
    fetcher: async (_url, init) => {
      const prompt = JSON.parse(init.body).messages[1].content;
      assert.match(prompt, /27\.75 บาท/);
      return new Response(
        JSON.stringify({
          model: 'grok-3-mini',
          choices: [{
            message: {
              content: JSON.stringify({
                headline: 'NVDA80 ราคาเรียลไทม์ 27.75 บาท Discount -1.03%',
                technicalView: 'โซนรับ 26.50-27.00 StopLoss 25.25',
                fundamentalView: 'หุ้นแม่ NVDA 165.40 USD',
                riskPlan: 'คุมเสี่ยงตามหลัก 2R ไม่ใช่คำแนะนำซื้อขาย',
              }),
            },
          }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.equal(stockAnalysis.hasPriceData, true);
  assert.match(stockAnalysis.analysis.headline, /27\.75/);

  const cleaned = cleanNaturalChatText('### **NVDA80** สรุปวันนี้\n* **ราคา:** 27.75 บาท\n- แนวรับ **26.50**');
  assert.equal(cleaned.includes('**'), false);
  assert.equal(cleaned.includes('###'), false);
  assert.match(cleaned, /NVDA80 สรุปวันนี้/);
  assert.match(cleaned, /• ราคา: 27\.75 บาท/);
});
