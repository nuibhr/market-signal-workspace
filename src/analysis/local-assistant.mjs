import { buildConversationMessages, cleanNaturalChatText, collectRealtimeContextForSymbols, detectSymbolsWithHistory } from './grok-client.mjs';

const OLLAMA_URL = 'http://127.0.0.1:11434';

export async function isLocalOllamaAvailable({ fetcher = fetch, timeoutMs = 800 } = {}) {
  try {
    const res = await fetcher(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    answer: { type: 'string' },
  },
  required: ['answer'],
};

export async function researchWithLocalOllama(
  question,
  selectedSymbol,
  { env = process.env, fetcher = fetch, timeoutMs = 45000, history = [], liveDiagnoser = null } = {}
) {
  const model = env.OLLAMA_MODEL || 'qwen3:4b';
  const detected = detectSymbolsWithHistory(question, selectedSymbol, history);

  const allowNetwork = fetcher === fetch;
  const { lines: contextLines, hasLive } = await collectRealtimeContextForSymbols(detected.symbols, {
    includeLocalDev: true,
    allowNetwork,
    env,
    liveDiagnoser,
    includeLegacyLine: true,
  });

  const system =
    'คุณคือน้องนักออม AI ผู้ช่วยวิเคราะห์และวิจัยหุ้นเรียลไทม์ของ Nugaom AI Pick (โหมดพัฒนา Ollama)\n' +
    'กติกา:\n' +
    '1. คุยเป็นภาษาไทยที่เป็นธรรมชาติ ไหลลื่น อ่านง่าย ห้ามแสดงขั้นตอนความคิด ห้ามใช้สัญลักษณ์ Markdown เช่น ** หรือ # คืน JSON {"answer": "คำตอบภาษาไทยธรรมชาติ 3-5 ย่อหน้าสั้น ไม่เกิน 900 ตัวอักษร"}\n' +
    '2. ใช้ตัวเลขเรียลไทม์ล่าสุด (%เปลี่ยนแปลง, แนวรับ/จุดเข้า, Stop Loss, เป้า 2R, Fair Value DR, เวลาเทรด DR) และบทวิเคราะห์จาก "ข้อมูลตลาดล่าสุดจากระบบ Nugaom" ที่แนบให้เป็นหลัก ห้ามแต่งตัวเลขราคาหรืองบที่ไม่มี\n' +
    '3. นิยามของ Nugaom: 1R คือระยะความเสี่ยงจากจุดเข้าถึง Stop Loss (ต้องกว้างไม่เกิน 8%) และ 2R คือเป้าหมายทำกำไร ≥ 2 เท่าของความเสี่ยง R (Reward:Risk ≥ 2:1)\n' +
    '4. ปิดท้ายสั้นๆ อย่างเป็นธรรมชาติว่าไม่ใช่คำแนะนำการลงทุน';

  const historyBlock = buildConversationMessages(history, 4)
    .map((m) => `${m.role === 'user' ? 'สมาชิก' : 'น้องนักออม'}: ${m.content}`)
    .join('\n');

  const contextBlock = contextLines.length
    ? `\n\nข้อมูลตลาดล่าสุดจากระบบ Nugaom (เรียลไทม์ + SQLite scanner_candles):\n${contextLines.join('\n')}`
    : '\n\n(ไม่มีข้อมูลแท่งราคาของหุ้นเฉพาะเจาะจงที่แนบมา — ตอบตามหลักการวิเคราะห์และการคุมความเสี่ยง)';

  const prompt =
    `${historyBlock ? `บทสนทนาก่อนหน้า:\n${historyBlock}\n\n` : ''}` +
    `หุ้นที่เปิดดูบนจอ: ${detected.symbols[0] || selectedSymbol || 'ไม่ระบุ'}\nคำถามจากสมาชิก: ${question}${contextBlock}`;

  let res;
  try {
    res = await fetcher(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        format: ANSWER_SCHEMA,
        options: { temperature: 0.2, num_predict: 900 },
        system,
        prompt,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') throw new Error('BIGDATA_TIMEOUT');
    throw new Error('OLLAMA_NOT_RUNNING');
  }

  if (!res.ok) throw new Error('BIGDATA_UNAVAILABLE');
  const data = await res.json();
  const raw = String(data?.response || '').trim();
  let answer = raw;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.answer === 'string' && parsed.answer.trim()) {
      answer = parsed.answer.trim();
    }
  } catch {
    const partial = raw.replace(/^\{\s*"answer"\s*:\s*"/, '').replace(/"\s*\}?\s*$/, '');
    answer = partial.replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
  }
  if (!answer) throw new Error('BIGDATA_EMPTY_RESPONSE');

  const nowIso = new Date().toISOString();
  const sources = [
    {
      title: `Ollama Local Dev (${model})${contextLines.length ? (hasLive ? ' + Nugaom Live Quotes & Nugaom EOD SQLite' : ' + Nugaom EOD SQLite') : ''}`,
      url: null,
      publishedAt: nowIso,
    },
  ];

  return {
    answer: cleanNaturalChatText(answer).slice(0, 8000),
    sources,
    provider: `Ollama Local Dev (${model})`,
    generatedAt: nowIso,
    chatId: null,
    checkpointId: null,
  };
}
