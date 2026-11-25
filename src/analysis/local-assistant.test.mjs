import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'local-ai-'));
process.env.DATABASE_PATH = join(dir, 'fixture.sqlite');
process.env.SESSION_SECRET = 'fixture-session-secret-at-least-32-characters';

const { sharedDatabase } = await import('../storage/sqlite.mjs');
const { storage } = await import('../storage/database.mjs');
const { researchWithLocalOllama } = await import('./local-assistant.mjs');
const { generateChartAnalysis } = await import('./chart-ai.mjs');

test.after(() => {
  sharedDatabase().close();
  rmSync(dir, { recursive: true, force: true });
});

test('researchWithLocalOllama injects SQLite EOD context and cites local provider source', async () => {
  await storage.run(
    'INSERT INTO scanner_candles(symbol, timeframe, time, bar_json, source) VALUES(?, ?, ?, ?, ?)',
    'PTT',
    '1d',
    '2026-11-13',
    JSON.stringify({ time: '2026-11-13', open: 38.25, high: 38.75, low: 38, close: 38, volume: 122488400 }),
    'SET EOD Historical'
  );

  let sentBody = null;
  const result = await researchWithLocalOllama('ช่วยดูหุ้น PTT ล่าสุดให้หน่อย', 'PTT', {
    env: { OLLAMA_MODEL: 'qwen3:4b' },
    fetcher: async (_url, opts) => {
      sentBody = JSON.parse(opts.body);
      return new Response(JSON.stringify({ response: JSON.stringify({ answer: 'PTT ปิดล่าสุดที่ 38 บาท อ้างอิง SET EOD Historical (โหมดพัฒนา)' }) }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  assert.match(sentBody.prompt, /PTT: ราคาล่าสุด=38/);
  assert.match(result.answer, /38/);
  assert.equal(result.provider, 'Ollama Local Dev (qwen3:4b)');
  assert.equal(result.sources.length, 1);
  assert.match(result.sources[0].title, /Nugaom EOD SQLite/);
});

test('chart-ai keeps blocking production while permitting local loopback dev preview', async () => {
  const snapshot = {
    symbol: 'PTT',
    timeframe: '1d',
    latestDay: '2026-11-13',
    latestTime: null,
    barCount: 100,
    price: 38,
    support: 36,
    resistance: 40,
    ema20: 37.5,
    ema50: 37,
    rsi14: 54,
    macdHistogram: 0.12,
    trend: 'up',
  };

  await assert.rejects(
    generateChartAnalysis(snapshot, { env: { NODE_ENV: 'production' } }),
    /CLOUD_AI_NOT_CONFIGURED/
  );

  const res = await generateChartAnalysis(snapshot, {
    env: { NODE_ENV: 'production', LOCAL_DEV_MODE: 'true', APP_ORIGIN: 'http://localhost:3000' },
    fetcher: async () =>
      new Response(
        JSON.stringify({
          response: JSON.stringify({
            summary: 'แท่ง D1 ยืนเหนือ EMA20/EMA50 แนวโน้มขาขึ้นระยะสั้น',
            risk: 'ข้อมูล EOD ปิดตลาด อาจเกิดแก๊ปเปิดตลาดในวันถัดไป',
          }),
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(res.status, 'available');
  assert.equal(res.provider, 'Ollama local');
});
