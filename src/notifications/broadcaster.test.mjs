import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTelegramTradeMessage,
  formatTelegramEaSignalMessage,
  formatTelegramAdminAnnouncement,
  formatTelegramMarketPlaybookMessage,
  resolveTelegramCategoryDestination,
  sendTelegramMessage,
  verifyTelegramBot,
  createTelegramInviteLink,
  kickTelegramChatMember,
  unbanTelegramChatMember,
  sendLineBroadcast,
  resolveTelegramStaffLeadDestination,
  formatTelegramStockOrbSignalMessage,
  broadcastAutoPickEvent
} from './broadcaster.mjs';

test('formatTelegramEaSignalMessage formats Pro Copy EA signal with lock profit and lot size', () => {
  const eaSignal = {
    symbol: 'XAUUSD',
    side: 'BUY',
    stage: 'LOCK_PROFIT',
    strategyName: 'Gold London/NY Trend Pullback',
    entry: 2724.50,
    stopLoss: 2712.00,
    lockBuffer: 2728.50,
    tp1: 2742.00,
    tp2: 2758.00,
    recommendedLot: '0.04 Lot',
  };

  const message = formatTelegramEaSignalMessage(eaSignal, { appOrigin: 'https://nugaom.ai' });
  assert.ok(message.includes('#XAUUSD'));
  assert.ok(message.includes('LOCK PROFIT'));
  assert.ok(message.includes('2,724.5'));
  assert.ok(message.includes('2,728.5'));
  assert.ok(message.includes('0.04 Lot'));
  assert.ok(message.includes('Risk-Free 100%'));
  assert.ok(message.includes('https://nugaom.ai/forex'));
});

test('formatTelegramAdminAnnouncement formats executive announcement with author and link', () => {
  const msg = formatTelegramAdminAnnouncement({
    title: 'ประกาศผลการสแกนปิดสัปดาห์',
    body: 'พอร์ต EA สัปดาห์นี้ Win Rate 72% ปิดกำไรสุทธิ +18.4R ขอบคุณสมาชิก VIP ทุกท่านครับ',
    author: 'แอดมินบอย',
    appOrigin: 'https://nugaom.ai'
  });

  assert.ok(msg.includes('ประกาศสำคัญจากทีมงาน VIP'));
  assert.ok(msg.includes('ประกาศผลการสแกนปิดสัปดาห์'));
  assert.ok(msg.includes('แอดมินบอย'));
  assert.ok(msg.includes('Win Rate 72%'));
  assert.ok(msg.includes('https://nugaom.ai/account'));
});

test('formatTelegramTradeMessage generates correct HTML formatting with Entry, SL, TP 2R', () => {
  const signal = {
    symbol: 'XAUUSD',
    side: 'LONG',
    signalTime: 1729684800,
    atr: 7.5,
    plan: {
      entry: 2720.5,
      stop: 2705.0,
      target: 2751.5,
      risk: 15.5
    }
  };

  const message = formatTelegramTradeMessage(signal, { appOrigin: 'https://example.com' });
  assert.ok(message.includes('#XAUUSD'));
  assert.ok(message.includes('LONG'));
  assert.ok(message.includes('2,720.5'));
  assert.ok(message.includes('2,705'));
  assert.ok(message.includes('2,751.5'));
  assert.ok(message.includes('1 : 2.0'));
  assert.ok(message.includes('https://example.com/forex?symbol=XAUUSD'));
});

test('formatTelegramStockOrbSignalMessage formats ENTRY, TARGET, STOP correctly', () => {
  const entryMsg = formatTelegramStockOrbSignalMessage({
    symbol: 'DELTA',
    market: 'thai',
    eventType: 'ENTRY',
    price: 191.0,
    stopLoss: 180.0,
    targetPrice: 207.0,
    detail: 'แท่ง 15m ปิดเหนือกรอบเปิด 190.0 + ยืนเหนือ VWAP',
  });
  assert.ok(entryMsg.includes('สัญญาณซื้อ 15m ORB คอนเฟิร์ม'));
  assert.ok(entryMsg.includes('#DELTA'));
  assert.ok(entryMsg.includes('191.00'));
  assert.ok(entryMsg.includes('180.00'));
  assert.ok(entryMsg.includes('207.00'));

  const targetMsg = formatTelegramStockOrbSignalMessage({
    symbol: 'DELTA',
    market: 'thai',
    eventType: 'TARGET',
    price: 207.0,
  });
  assert.ok(targetMsg.includes('ปิดทำกำไรตามเป้า WIN +2R'));
  assert.ok(targetMsg.includes('207.00'));
  assert.ok(targetMsg.includes('Trade Ledger'));

  const stopMsg = formatTelegramStockOrbSignalMessage({
    symbol: 'DELTA',
    market: 'thai',
    eventType: 'STOP',
    price: 180.0,
  });
  assert.ok(stopMsg.includes('ตัดขาดทุนตามวินัย STOP LOSS'));
  assert.ok(stopMsg.includes('180.00'));
});

test('broadcastAutoPickEvent sends Telegram message on ENTRY and ignores WAIT events', async () => {
  let sentPayload = null;
  const mockSend = async (payload) => {
    sentPayload = payload;
    return { ok: true, messageId: 888 };
  };

  const pick = {
    symbol: 'ADVANC',
    market: 'thai',
    entryPrice: 342.0,
    plan: { entry: 339.0, stopLoss: 325.0, tp1: 367.0 },
  };

  const ignored = await broadcastAutoPickEvent(pick, { type: 'DATA_GAP' }, { env: { TELEGRAM_BOT_TOKEN: 'tok', TELEGRAM_CHAT_ID: 'chat' } });
  assert.equal(ignored.sent, false);
  assert.equal(ignored.reason, 'IGNORED_EVENT_TYPE');

  const res = await broadcastAutoPickEvent(
    pick,
    { type: 'ENTRY', price: 342.0, detail: '15m ORB VWAP 340.5' },
    {
      env: { TELEGRAM_BOT_TOKEN: 'tok123', TELEGRAM_CHAT_ID: '-1004434206194' },
      send: mockSend,
    }
  );

  assert.equal(res.sent, true);
  assert.equal(res.messageId, 888);
  assert.ok(sentPayload.text.includes('#ADVANC'));
  assert.ok(sentPayload.text.includes('342.00'));
  assert.equal(sentPayload.chatId, '-1004434206194');
});

test('sendTelegramMessage throws on missing credentials', async () => {
  await assert.rejects(sendTelegramMessage({ token: '', chatId: '123' }), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
  await assert.rejects(sendTelegramMessage({ token: 'bot123', chatId: '' }), { code: 'TELEGRAM_CREDENTIALS_REQUIRED' });
});

test('sendTelegramMessage posts correct payload to Telegram API', async () => {
  let calledUrl = '';
  let calledBody = null;
  const mockFetcher = async (url, options) => {
    calledUrl = url;
    calledBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({ ok: true, result: { message_id: 999 } })
    };
  };

  const result = await sendTelegramMessage({
    token: '123456:ABC-DEF',
    chatId: '-100123456789',
    text: '<b>Test Alert</b>',
    fetcher: mockFetcher
  });

  assert.equal(result.success, true);
  assert.equal(result.messageId, 999);
  assert.equal(calledUrl, 'https://api.telegram.org/bot123456:ABC-DEF/sendMessage');
  assert.equal(calledBody.chat_id, '-100123456789');
  assert.equal(calledBody.text, '<b>Test Alert</b>');
  assert.equal(calledBody.parse_mode, 'HTML');
});

test('verifyTelegramBot verifies bot identity with getMe', async () => {
  const mockFetcher = async (url) => {
    if (url.includes('good_token')) {
      return {
        ok: true,
        json: async () => ({ ok: true, result: { first_name: 'NugaomBot', username: 'nugaom_bot' } })
      };
    }
    return {
      ok: false,
      json: async () => ({ ok: false, description: 'Unauthorized' })
    };
  };

  const valid = await verifyTelegramBot({ token: 'good_token', fetcher: mockFetcher });
  assert.equal(valid.valid, true);
  assert.equal(valid.botName, 'NugaomBot');

  const invalid = await verifyTelegramBot({ token: 'bad_token', fetcher: mockFetcher });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.error, 'Unauthorized');
});

test('sendLineBroadcast sends broadcast message to LINE API', async () => {
  let calledHeaders = {};
  const mockFetcher = async (url, options) => {
    calledHeaders = options.headers;
    return {
      ok: true,
      json: async () => ({})
    };
  };

  const res = await sendLineBroadcast({
    channelAccessToken: 'line_token_123',
    text: 'Hello LINE',
    fetcher: mockFetcher
  });

  assert.equal(res.success, true);
  assert.equal(calledHeaders.Authorization, 'Bearer line_token_123');
});

test('createTelegramInviteLink creates a one-time invite link with member_limit 1', async () => {
  let calledUrl = '';
  let calledBody = null;
  const mockFetcher = async (url, options) => {
    calledUrl = url;
    calledBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        ok: true,
        result: {
          invite_link: 'https://t.me/+AbCdEfGh123',
          name: 'VIP - Member 01',
          member_limit: 1,
        }
      })
    };
  };

  const res = await createTelegramInviteLink({
    token: 'test_token',
    chatId: '-100987654',
    name: 'VIP - Member 01',
    memberLimit: 1,
    fetcher: mockFetcher,
  });

  assert.equal(res.success, true);
  assert.equal(res.inviteLink, 'https://t.me/+AbCdEfGh123');
  assert.equal(calledUrl, 'https://api.telegram.org/bottest_token/createChatInviteLink');
  assert.equal(calledBody.chat_id, '-100987654');
  assert.equal(calledBody.name, 'VIP - Member 01');
  assert.equal(calledBody.member_limit, 1);
});

test('createTelegramInviteLink with createsJoinRequest sends creates_join_request and omits member_limit', async () => {
  let calledBody = null;
  const mockFetcher = async (_url, options) => {
    calledBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        ok: true,
        result: {
          invite_link: 'https://t.me/+JoinReqAbC',
          creates_join_request: true,
        },
      }),
    };
  };

  const res = await createTelegramInviteLink({
    token: 'test_token',
    chatId: '-100987654',
    name: 'VIP-mem1',
    memberLimit: 1,
    createsJoinRequest: true,
    fetcher: mockFetcher,
  });

  assert.equal(res.success, true);
  assert.equal(res.createsJoinRequest, true);
  assert.equal(calledBody.creates_join_request, true);
  assert.equal('member_limit' in calledBody, false);
});

test('kickTelegramChatMember bans and unbans to kick user out without permanent ban', async () => {
  const calls = [];
  const mockFetcher = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return {
      ok: true,
      json: async () => ({ ok: true, result: true })
    };
  };

  const res = await kickTelegramChatMember({
    token: 'test_token',
    chatId: '-100987654',
    userId: '123456789',
    fetcher: mockFetcher,
  });

  assert.equal(res.success, true);
  assert.equal(res.kicked, true);
  assert.equal(calls.length, 2);
  // Call 1: banChatMember
  assert.equal(calls[0].url, 'https://api.telegram.org/bottest_token/banChatMember');
  assert.equal(calls[0].body.chat_id, '-100987654');
  assert.equal(calls[0].body.user_id, '123456789');
  // Call 2: unbanChatMember with only_if_banned: true
  assert.equal(calls[1].url, 'https://api.telegram.org/bottest_token/unbanChatMember');
  assert.equal(calls[1].body.chat_id, '-100987654');
  assert.equal(calls[1].body.user_id, '123456789');
  assert.equal(calls[1].body.only_if_banned, true);
});

test('unbanTelegramChatMember unbans user', async () => {
  let calledUrl = '';
  let calledBody = null;
  const mockFetcher = async (url, options) => {
    calledUrl = url;
    calledBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({ ok: true, result: true })
    };
  };

  const res = await unbanTelegramChatMember({
    token: 'test_token',
    chatId: '-100987654',
    userId: '123456789',
    fetcher: mockFetcher,
  });

  assert.equal(res.success, true);
  assert.equal(res.unbanned, true);
  assert.equal(calledUrl, 'https://api.telegram.org/bottest_token/unbanChatMember');
  assert.equal(calledBody.user_id, '123456789');
  assert.equal(calledBody.only_if_banned, true);
});

test('formatTelegramMarketPlaybookMessage separates Thai, DR, and TFEX categories with clear headers and hashtags', () => {
  const thaiMsg = formatTelegramMarketPlaybookMessage({
    category: 'thai',
    round: 'morning_0930',
    regime: 'ตลาดเอื้อ (Stage 2 Bullish)',
    picks: [
      { symbol: 'DELTA', name: 'Delta Electronics', entry: 118.5, target: 127.0, stop: 114.0, note: 'Stage 2 Leader' },
      { symbol: 'CPALL', name: 'CP ALL', entry: 61.5, target: 65.5, stop: 59.0, note: 'Pullback แนวรับ' },
    ],
    appOrigin: 'https://nugaom.ai',
  });
  assert.ok(thaiMsg.includes('[🇹🇭 โพยหุ้นไทย SET100]'));
  assert.ok(thaiMsg.includes('09:30 น.'));
  assert.ok(thaiMsg.includes('#หุ้นไทย'));
  assert.ok(thaiMsg.includes('DELTA'));
  assert.ok(thaiMsg.includes('https://nugaom.ai/thai'));

  const drMsg = formatTelegramMarketPlaybookMessage({
    category: 'dr',
    round: 'evening_1730',
    regime: 'Global Tech',
    picks: [
      { symbol: 'NVDA80', name: 'NVIDIA DR', entry: 23.8, target: 26.2, stop: 22.9, note: 'Premium +0.4%' },
    ],
    appOrigin: 'https://nugaom.ai',
  });
  assert.ok(drMsg.includes('[🌐 โพย DR80 หุ้นโลก]'));
  assert.ok(drMsg.includes('17:30 น.'));
  assert.ok(drMsg.includes('#DR80'));
  assert.ok(drMsg.includes('NVDA80'));
  assert.ok(drMsg.includes('https://nugaom.ai/dr'));

  const tfexMsg = formatTelegramMarketPlaybookMessage({
    category: 'tfex',
    round: 'evening_1730',
    regime: 'SET50 Index Futures',
    picks: [
      { symbol: 'S50M26', name: 'SET50 Futures', entry: 912.5, target: 924.0, stop: 906.0, note: 'Long ตามเทรนด์' },
    ],
    appOrigin: 'https://nugaom.ai',
  });
  assert.ok(tfexMsg.includes('[⚡ โพย TFEX &amp; SET50 Futures]'));
  assert.ok(tfexMsg.includes('17:30 น.'));
  assert.ok(tfexMsg.includes('#TFEX'));
  assert.ok(tfexMsg.includes('S50M26'));
});

test('resolveTelegramCategoryDestination supports dedicated category chatId and topic threadId', () => {
  const dest = resolveTelegramCategoryDestination('dr', {
    TELEGRAM_CHAT_ID: '-100111',
    TELEGRAM_CHAT_ID_DR: '-100222',
    TELEGRAM_THREAD_ID_DR: '42',
  });
  assert.equal(dest.chatId, '-100222');
  assert.equal(dest.messageThreadId, 42);
});

test('resolveTelegramStaffLeadDestination isolates broker staff channels and falls back to staff channel, never customer channel', () => {
  // Pi specific
  const piDest = resolveTelegramStaffLeadDestination('003', {
    TELEGRAM_CHAT_ID: '-100_CUSTOMER',
    TELEGRAM_CHAT_ID_LEADS_PI: '-100_PI_STAFF',
    TELEGRAM_CHAT_ID_STAFF: '-100_ALL_STAFF',
  });
  assert.equal(piDest.chatId, '-100_PI_STAFF');

  // ASL falls back to central staff channel
  const aslDest = resolveTelegramStaffLeadDestination('050', {
    TELEGRAM_CHAT_ID: '-100_CUSTOMER',
    TELEGRAM_CHAT_ID_STAFF: '-100_ALL_STAFF',
  });
  assert.equal(aslDest.chatId, '-100_ALL_STAFF');

  // If no staff channel configured, it returns null and NEVER leaks to customer channel
  const leakProtected = resolveTelegramStaffLeadDestination('022', {
    TELEGRAM_CHAT_ID: '-100_CUSTOMER',
  });
  assert.equal(leakProtected.chatId, null);

  // ASL sub-teams route to dedicated team chat/thread or fall back to ASL/staff channel
  const kaijaDest = resolveTelegramStaffLeadDestination('050', {
    TELEGRAM_CHAT_ID_LEADS_ASL: '-100_ASL_MAIN',
    TELEGRAM_CHAT_ID_LEADS_ASL_KAIJA: '-100_ASL_KAIJA',
    TELEGRAM_THREAD_ID_LEADS_ASL_KAIJA: '77',
  }, 'kaija');
  assert.equal(kaijaDest.chatId, '-100_ASL_KAIJA');
  assert.equal(kaijaDest.messageThreadId, 77);

  const miraFallback = resolveTelegramStaffLeadDestination('050', {
    TELEGRAM_CHAT_ID_LEADS_ASL: '-100_ASL_MAIN',
  }, 'mira');
  assert.equal(miraFallback.chatId, '-100_ASL_MAIN');
});

test('TELEGRAM_STAFF_ROUTES_JSON routes ASLKK Topics (Kaija/Mira) and Trinity cleanly without leaking other brokers or payments', async () => {
  const { resolveTelegramStaffPaymentDestination } = await import('./broadcaster.mjs');
  const env = {
    TELEGRAM_CHAT_ID_STAFF: '-1004383494844',
    TELEGRAM_STAFF_ROUTES_JSON: JSON.stringify({
      leads: {
        '050': { chatId: '-1004383494844', teams: { kaija: { threadId: 8 }, mira: { threadId: 10 } } },
        '022': { chatId: '-1003721825491' },
      },
    }),
  };

  assert.deepEqual(resolveTelegramStaffLeadDestination('050', env, 'kaija'), { chatId: '-1004383494844', messageThreadId: 8 });
  assert.deepEqual(resolveTelegramStaffLeadDestination('050', env, 'mira'), { chatId: '-1004383494844', messageThreadId: 10 });
  assert.deepEqual(resolveTelegramStaffLeadDestination('050', env, 'toke'), { chatId: '-1004383494844', messageThreadId: null });
  assert.deepEqual(resolveTelegramStaffLeadDestination('050', env, null), { chatId: '-1004383494844', messageThreadId: null });
  assert.deepEqual(resolveTelegramStaffLeadDestination('022', env, null), { chatId: '-1003721825491', messageThreadId: null });
  // Pi (003) and Stripe payments must NOT leak into ASLKK (-1004383494844) just because TELEGRAM_CHAT_ID_STAFF previously pointed there
  assert.deepEqual(resolveTelegramStaffLeadDestination('003', env, null), { chatId: null, messageThreadId: null });
  assert.deepEqual(resolveTelegramStaffPaymentDestination(env), { chatId: null, messageThreadId: null });
});
