// Curated US sector taxonomy and heatmap weights for leading liquid S&P 500 / NASDAQ equities & ETFs.
export const US_SECTOR_GROUPS = [
  {
    id: 'semiconductors',
    label: 'Semiconductors & AI Chips',
    shortLabel: 'ชิป & AI',
    symbols: ['NVDA', 'AVGO', 'AMD', 'TSM', 'MU', 'QCOM', 'INTC', 'ASML', 'AMAT', 'LRCX', 'MRVL', 'ARM'],
  },
  {
    id: 'software',
    label: 'Cloud & Software',
    shortLabel: 'คลาวด์ & ซอฟต์แวร์',
    symbols: ['MSFT', 'ORCL', 'PLTR', 'CRM', 'CRWD', 'PANW', 'SNOW', 'NOW', 'ADBE', 'INTU', 'DDOG', 'NET'],
  },
  {
    id: 'megacap',
    label: 'Mega-Cap Tech & Platforms',
    shortLabel: 'บิ๊กเทค & แพลตฟอร์ม',
    symbols: ['AAPL', 'GOOGL', 'GOOG', 'META', 'AMZN', 'NFLX', 'TSLA', 'UBER', 'APP', 'SPOT'],
  },
  {
    id: 'consumer',
    label: 'Consumer & Retail',
    shortLabel: 'ค้าปลีก & อุปโภคบริโภค',
    symbols: ['COST', 'WMT', 'HD', 'NKE', 'SBUX', 'MCD', 'KO', 'PEP', 'PG', 'BKNG', 'ABNB'],
  },
  {
    id: 'healthcare',
    label: 'Healthcare & Pharma',
    shortLabel: 'ยา & สุขภาพ',
    symbols: ['LLY', 'UNH', 'JNJ', 'ABBV', 'MRK', 'ISRG', 'TMO', 'NVO', 'PFE', 'AMGN'],
  },
  {
    id: 'financials',
    label: 'Financials & Fintech',
    shortLabel: 'การเงิน & ฟินเทค',
    symbols: ['JPM', 'V', 'MA', 'GS', 'BAC', 'AXP', 'COIN', 'HOOD', 'PYPL', 'BLK'],
  },
  {
    id: 'energy',
    label: 'Energy, Power & Aerospace',
    shortLabel: 'พลังงาน & อุตสาหกรรม',
    symbols: ['XOM', 'CVX', 'GEV', 'CEG', 'VST', 'NEE', 'CAT', 'BA', 'RKLB', 'LMT'],
  },
];

const SYMBOL_TO_SECTOR = new Map();
for (const group of US_SECTOR_GROUPS) {
  for (const sym of group.symbols) {
    SYMBOL_TO_SECTOR.set(sym, group);
  }
}

export function resolveUsSector(symbol, fallbackKind = 'stock') {
  const clean = String(symbol || '').trim().toUpperCase();
  const group = SYMBOL_TO_SECTOR.get(clean);
  if (group) return { id: group.id, label: group.label, shortLabel: group.shortLabel };
  if (fallbackKind === 'etf') return { id: 'etf', label: 'Thematic & Index ETFs', shortLabel: 'ETF' };
  return { id: 'other', label: 'US Equities', shortLabel: 'หุ้นสหรัฐฯ' };
}
