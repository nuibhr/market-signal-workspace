// Shared mapping between US stocks and Thai SET DR80 instruments (ratios verified against KTB/SET specs).
export const US_TO_THAI_DR = {
  AAPL: { drSymbol: 'AAPL80', ratio: 1000, label: 'AAPL80 (1,000:1)' },
  NVDA: { drSymbol: 'NVDA80', ratio: 200, label: 'NVDA80 (200:1)' },
  MSFT: { drSymbol: 'MSFT80', ratio: 2000, label: 'MSFT80 (2,000:1)' },
  TSLA: { drSymbol: 'TSLA80', ratio: 5000, label: 'TSLA80 (5,000:1)' },
  GOOGL: { drSymbol: 'GOOG80', ratio: 2000, label: 'GOOG80 (2,000:1)' },
  META: { drSymbol: 'META80', ratio: 8000, label: 'META80 (8,000:1)' },
  AMZN: { drSymbol: 'AMZN80', ratio: 4000, label: 'AMZN80 (4,000:1)' },
  AMD: { drSymbol: 'AMD80', ratio: 5000, label: 'AMD80 (5,000:1)' },
  NFLX: { drSymbol: 'NFLX80', ratio: 1000, label: 'NFLX80 (1,000:1)' },
  AVGO: { drSymbol: 'AVGO80', ratio: 5000, label: 'AVGO80 (5,000:1)' },
  BKNG: { drSymbol: 'BKNG80', ratio: 2000, label: 'BKNG80 (2,000:1)' },
  KO: { drSymbol: 'KO80', ratio: 1000, label: 'KO80 (1,000:1)' },
  PEP: { drSymbol: 'PEP80', ratio: 5000, label: 'PEP80 (5,000:1)' },
  SBUX: { drSymbol: 'SBUX80', ratio: 2000, label: 'SBUX80 (2,000:1)' },
  NKE: { drSymbol: 'NKE80', ratio: 2000, label: 'NKE80 (2,000:1)' },
};

export function findThaiDrForUsSymbol(symbol) {
  return US_TO_THAI_DR[String(symbol || '').trim().toUpperCase()] || null;
}

export function calcDrIndicativeThb(usdPrice, fxRate, ratio) {
  if (!Number.isFinite(usdPrice) || usdPrice <= 0 || !Number.isFinite(fxRate) || fxRate <= 0 || !ratio) {
    return null;
  }
  return Number(((usdPrice * fxRate) / ratio).toFixed(2));
}
