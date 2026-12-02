/**
 * NUGAOM Global Research Studio — Plug-and-Play Market Data Provider Interface
 * Isolates UI and Quant Engines from data sources (Mock vs SET/FMP/TwelveData/SEC EDGAR).
 */

import {
  FX_RATES_TO_THB,
  MOCK_INSTRUMENTS,
  SUPPORTED_TIMEFRAMES,
  generateMockOHLCV,
} from './mock-dataset.mjs';

export class MockResearchProvider {
  constructor() {
    this.id = 'mock-demo';
    this.mode = 'mock';
    this.label = 'Demo Mode · Mock Dataset';
    this._ohlcvCache = new Map();
  }

  listInstruments({ market = 'ALL', sector = 'ALL', query = '' } = {}) {
    const q = String(query || '').trim().toUpperCase();
    return MOCK_INSTRUMENTS.filter((inst) => {
      if (market && market !== 'ALL' && inst.marketGroup !== market) return false;
      if (sector && sector !== 'ALL' && inst.sector !== sector) return false;
      if (q) {
        const hay = `${inst.symbol} ${inst.id} ${inst.name} ${inst.nameTh || ''} ${inst.exchange} ${inst.sector} ${inst.industry}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  resolveInstrument(symbolOrId) {
    const clean = String(symbolOrId || '').trim().toUpperCase().replace(/\.BK$/i, '');
    if (!clean) return MOCK_INSTRUMENTS[0];
    return (
      MOCK_INSTRUMENTS.find((i) => i.id.toUpperCase() === clean) ||
      MOCK_INSTRUMENTS.find((i) => i.symbol.toUpperCase() === clean) ||
      MOCK_INSTRUMENTS.find((i) => i.symbol.toUpperCase().startsWith(clean)) ||
      MOCK_INSTRUMENTS[0]
    );
  }

  getQuote(id) {
    const inst = this.resolveInstrument(id);
    return { ...inst.quote, currency: inst.currency, updatedAt: inst.updatedAt, isMock: true, dataDelayLabel: inst.dataDelayLabel };
  }

  getHistoricalOHLCV(id, timeframe = '1D') {
    const inst = this.resolveInstrument(id);
    const key = `${inst.id}:${timeframe}`;
    if (!this._ohlcvCache.has(key)) {
      this._ohlcvCache.set(key, generateMockOHLCV(inst, timeframe));
    }
    return {
      instrumentId: inst.id,
      timeframe,
      supportedTimeframes: SUPPORTED_TIMEFRAMES,
      bars: this._ohlcvCache.get(key),
      isMock: true,
      source: inst.dataSource,
      updatedAt: inst.updatedAt,
    };
  }

  getCompanyProfile(id) {
    const inst = this.resolveInstrument(id);
    return { ...inst.profile, drInfo: inst.drInfo || null, isMock: true };
  }

  getFinancialStatements(id) {
    const inst = this.resolveInstrument(id);
    return { ...inst.financials, currency: inst.currency, isMock: true };
  }

  getFinancialRatios(id) {
    const inst = this.resolveInstrument(id);
    return { ...inst.metrics, performance: inst.performance, isMock: true };
  }

  getCorporateActions(id) {
    const inst = this.resolveInstrument(id);
    return { items: inst.corporateActions || [], isMock: true };
  }

  getNews(id) {
    const inst = this.resolveInstrument(id);
    return { items: inst.news || [], isMock: true };
  }

  getEarnings(id) {
    const inst = this.resolveInstrument(id);
    return { nextDate: inst.metrics.earningsDate, history: inst.earnings || [], isMock: true };
  }

  getExchangeRate(fromCurrency, toCurrency = 'THB') {
    const fromRate = FX_RATES_TO_THB[fromCurrency] ?? 1;
    const toRate = FX_RATES_TO_THB[toCurrency] ?? 1;
    return { pair: `${fromCurrency}/${toCurrency}`, rate: Number((fromRate / toRate).toFixed(4)), isMock: true };
  }
}

export const defaultResearchProvider = new MockResearchProvider();

/**
 * Planned Phase 6 Production Adapter Registry (server-only keys, zero client secrets).
 */
export const DATA_PROVIDER_ROADMAP = Object.freeze([
  { id: 'nugaom-set', region: 'TH (SET / mai / DR)', status: 'existing_scanner_db', requiredEnv: ['SETTRADE_APP_CODE', 'SETTRADE_DISPLAY_RIGHTS_CONFIRMED'] },
  { id: 'fmp', region: 'US & Global Fundamentals', status: 'pending_api_key', requiredEnv: ['FMP_API_KEY', 'FMP_DISPLAY_RIGHTS_CONFIRMED'] },
  { id: 'twelvedata', region: 'Global Intraday & Multi-Exchange OHLCV', status: 'pending_api_key', requiredEnv: ['TWELVEDATA_API_KEY'] },
  { id: 'sec-edgar', region: 'US 10-K / 10-Q Filings', status: 'planned_phase_6', requiredEnv: ['SEC_EDGAR_USER_AGENT'] },
]);
