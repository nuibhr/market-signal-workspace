/**
 * SET Depositary Receipt (DR) Trading Session Schedule
 * Effective 16 November 2026 (2569 B.E.):
 *   - Asia-linked DRs:
 *       Day Session: 08:00 - 16:30 THB (continuous, no lunch break; Pre-open 07:50-08:00)
 *       Night Session: None
 *   - EU / US-linked DRs:
 *       Day Session: 08:00 - 16:30 THB (continuous, no lunch break; Pre-open 07:50-08:00)
 *       Night Session: 19:00 - 02:45 THB (next day; Pre-open 18:45-19:00)
 */

export const DR_NEW_SCHEDULE_EFFECTIVE_DAY = '2026-11-16';

export const ASIA_ONLY_DR_SYMBOLS = new Set([
  // Hong Kong & Mainland China underlying
  'BABA80', 'BIDU80', 'BYDCOM80', 'CAMBRI80', 'CATL80', 'CNRE80', 'CYPC80',
  'GANFENG80', 'GEELY80', 'GIGA80', 'HYGON80', 'IFLYTEK80', 'JD80', 'JLMAG80',
  'KUAISH80', 'MAOGEP80', 'MEITUAN80', 'MIDEA80', 'MIXUE80', 'MNSO80', 'MONTAGE80',
  'MOUTAI80', 'NAURA80', 'NETEASE80', 'NONGFU80', 'PETROCN80', 'PINGAN80', 'POPMART80',
  'SUNNY80', 'TENCENT80', 'TRIPCOM80', 'WUXIAT80', 'XIAOMI80', 'ZIJIN80', 'ZJINNO80',
  'AMEC80', 'CH30080', 'CHAI80', 'CHNEXT80', 'CHSTAR5080', 'DEYE80', 'HUAHONG80',
  'LUXSHARE80', 'SUNGROW80',
  // Japan underlying
  'ADVANT80', 'AJINO80', 'DISCO80', 'IBIDEN80', 'KIOXIA80', 'NIKKEI80',
  'SANRIO80', 'SHINCHEM80', 'SOFTBANK80', 'SONY80', 'TEL80', 'TOYOTA80', 'UNIQLO80',
  // Singapore underlying
  'SINGTEL80',
]);

export function drRegionForSymbol(symbol) {
  const clean = String(symbol || '').trim().toUpperCase().replace(/\.BK$/i, '');
  if (ASIA_ONLY_DR_SYMBOLS.has(clean)) return 'asia';
  if (['FERRARI80', 'HERMES80', 'LOREAL80', 'NOVOB80', 'SANOFI80', 'SCHDER80', 'AIRBUS80', 'ASML01', 'LVMH01'].includes(clean)) {
    return 'eu';
  }
  return 'us';
}

export function hasDrNightSession(symbol) {
  return drRegionForSymbol(symbol) !== 'asia';
}

export function drTradingHoursInfo(symbol) {
  const nightAllowed = hasDrNightSession(symbol);
  return {
    region: drRegionForSymbol(symbol),
    hasNightSession: nightAllowed,
    daySession: '08:00 - 16:30 น.',
    dayPreOpen: '07:50 - 08:00 น.',
    nightSession: nightAllowed ? '19:00 - 02:45 น.' : null,
    nightPreOpen: nightAllowed ? '18:45 - 19:00 น.' : null,
    label: nightAllowed
      ? '🌞 รอบกลางวัน 08:00–16:30 น. · 🌙 รอบกลางคืน 19:00–02:45 น.'
      : '🌞 รอบกลางวัน 08:00–16:30 น. (DR เอเชียไม่มีรอบกลางคืน)',
    shortLabel: nightAllowed ? '🌞 08:00-16:30 · 🌙 19:00-02:45' : '🌞 08:00-16:30 (Asia)',
    effectiveFrom: DR_NEW_SCHEDULE_EFFECTIVE_DAY,
  };
}

export function drDaySessionBoundsMinutes(day) {
  // Effective 2026-11-16: SET moved DR Day Session earlier to 08:00-16:30 with no lunch intermission.
  if (String(day || '') >= DR_NEW_SCHEDULE_EFFECTIVE_DAY) {
    return { startTime: '08:00', endTime: '16:30', startMinute: 480, endMinute: 990, continuousDay: true };
  }
  return { startTime: '10:00', endTime: '12:30', startMinute: 600, endMinute: 990, continuousDay: false };
}
