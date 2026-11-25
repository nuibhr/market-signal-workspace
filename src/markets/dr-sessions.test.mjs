import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DR_NEW_SCHEDULE_EFFECTIVE_DAY,
  drDaySessionBoundsMinutes,
  drRegionForSymbol,
  drTradingHoursInfo,
  hasDrNightSession,
} from './dr-sessions.mjs';
import { drSession } from '../auto-pick/dr-orb.mjs';
import { scanWindowBounds } from '../auto-pick/coverage-policy.mjs';
import { drScanSymbols } from '../auto-pick/runner.mjs';
import { continuousSessionSlot } from '../signals/model.mjs';

test('SET DR schedule effective 2026-11-16 distinguishes Asia-only day DRs from EU/US Day+Night DRs', () => {
  assert.equal(DR_NEW_SCHEDULE_EFFECTIVE_DAY, '2026-11-16');

  for (const sym of ['TENCENT80', 'BABA80', 'TEL80', 'SONY80', 'CYPC80', 'CAMBRI80']) {
    assert.equal(drRegionForSymbol(sym), 'asia', sym);
    assert.equal(hasDrNightSession(sym), false, `${sym} has no night session`);
  }

  for (const sym of ['NVDA80', 'AAPL80', 'TSEMI80', 'ASML01', 'GRAB80', 'PNG80', 'LVMH01']) {
    assert.equal(hasDrNightSession(sym), true, `${sym} has night session`);
  }

  const nvdaHours = drTradingHoursInfo('NVDA80');
  assert.equal(nvdaHours.hasNightSession, true);
  assert.equal(nvdaHours.daySession, '08:00 - 16:30 น.');
  assert.equal(nvdaHours.nightSession, '19:00 - 02:45 น.');

  const tencentHours = drTradingHoursInfo('TENCENT80');
  assert.equal(tencentHours.hasNightSession, false);
  assert.equal(tencentHours.daySession, '08:00 - 16:30 น.');
  assert.equal(tencentHours.nightSession, null);
});

test('drDaySessionBoundsMinutes and drSession apply 08:00–16:30 & 19:00–02:45 from 2026-11-16 while preserving legacy dates', () => {
  const newBounds = drDaySessionBoundsMinutes('2026-11-24');
  assert.equal(newBounds.startTime, '08:00');
  assert.equal(newBounds.endTime, '16:30');
  assert.equal(newBounds.continuousDay, true);

  const legacyBounds = drDaySessionBoundsMinutes('2026-10-15');
  assert.equal(legacyBounds.startTime, '10:00');
  assert.equal(legacyBounds.endTime, '12:30');

  // 2026-11-24 08:05 BKK (Tuesday) -> opening range builds 08:00–08:30; candidateWindow opens at 08:30
  const morningOpen = drSession(Date.parse('2026-11-24T08:05:00+07:00'));
  assert.equal(morningOpen.key, '2026-11-24:day');
  assert.equal(morningOpen.session, 'day');
  assert.equal(morningOpen.monitorWindow, true);
  assert.equal(morningOpen.candidateWindow, false);
  assert.equal(morningOpen.openingEnd * 1000, Date.parse('2026-11-24T08:30:00+07:00'));

  const morningCandidate = drSession(Date.parse('2026-11-24T08:35:00+07:00'));
  assert.equal(morningCandidate.candidateWindow, true);

  // 2026-11-24 13:15 BKK -> continuous midday Day session (no lunch break)
  const midday = drSession(Date.parse('2026-11-24T13:15:00+07:00'));
  assert.equal(midday.key, '2026-11-24:day');
  assert.equal(midday.monitorWindow, true);

  // 2026-11-24 16:25 BKK -> still open before 16:30 close
  const afternoonClose = drSession(Date.parse('2026-11-24T16:25:00+07:00'));
  assert.equal(afternoonClose.key, '2026-11-24:day');
  assert.equal(afternoonClose.monitorWindow, true);

  // 2026-11-24 Night session (19:00–02:45, opening range 19:00–20:00)
  const nightOpen = drSession(Date.parse('2026-11-24T19:05:00+07:00'));
  assert.equal(nightOpen.key, '2026-11-24:night');
  assert.equal(nightOpen.session, 'night');
  assert.equal(nightOpen.monitorWindow, true);
  assert.equal(nightOpen.candidateWindow, false);

  const nightCandidate = drSession(Date.parse('2026-11-24T20:05:00+07:00'));
  assert.equal(nightCandidate.candidateWindow, true);

  // 2026-11-25 02:30 BKK -> still in 2026-11-24 Night session (closes 02:45)
  const lateNight = drSession(Date.parse('2026-11-25T02:30:00+07:00'));
  assert.equal(lateNight.key, '2026-11-24:night');
  assert.equal(lateNight.session, 'night');
  assert.equal(lateNight.monitorWindow, true);

  // Legacy 2026-10-15 08:30 BKK -> outside pre-Nov-16 10:00 Day open
  const legacyEarly = drSession(Date.parse('2026-10-15T08:30:00+07:00'));
  assert.equal(legacyEarly.monitorWindow, false);
});

test('scanWindowBounds, continuousSessionSlot, and drScanSymbols reflect the new DR schedule', () => {
  const dayBounds = scanWindowBounds('dr', '2026-11-24:day');
  assert.equal(dayBounds.start, Date.parse('2026-11-24T08:30:00+07:00'));
  assert.equal(dayBounds.end, Date.parse('2026-11-24T09:15:00+07:00'));

  assert.equal(continuousSessionSlot(Date.parse('2026-11-24T08:15:00+07:00') / 1000, 'dr'), true);
  assert.equal(continuousSessionSlot(Date.parse('2026-11-24T13:00:00+07:00') / 1000, 'dr'), true);
  assert.equal(continuousSessionSlot(Date.parse('2026-11-25T02:30:00+07:00') / 1000, 'dr'), true);
  assert.equal(continuousSessionSlot(Date.parse('2026-11-25T02:50:00+07:00') / 1000, 'dr'), false);

  const daySymbols = drScanSymbols('day');
  const nightSymbols = drScanSymbols('night');
  assert.ok(daySymbols.includes('TENCENT80'));
  assert.ok(daySymbols.includes('NVDA80'));
  assert.ok(nightSymbols.length < daySymbols.length);
  assert.equal(nightSymbols.includes('TENCENT80'), false);
  assert.equal(nightSymbols.includes('BABA80'), false);
  assert.equal(nightSymbols.includes('TEL80'), false);
  assert.equal(nightSymbols.includes('SONY80'), false);
  assert.ok(nightSymbols.includes('NVDA80'));
  assert.ok(nightSymbols.includes('TSEMI80'));
  assert.ok(nightSymbols.includes('SANOFI80'));
  assert.ok(nightSymbols.includes('HERMES80'));
  assert.ok(nightSymbols.includes('GRAB80'));
  assert.ok(nightSymbols.every((sym) => hasDrNightSession(sym)));
});
