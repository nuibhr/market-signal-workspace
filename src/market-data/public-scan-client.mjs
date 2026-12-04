export async function readPublicScanSample(market, signal) {
  const response = await fetch('/api/market-data/v1?market=' + encodeURIComponent(market), {
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok) throw new Error('SCAN_UNAVAILABLE');
  const payload = await response.json();
  return payload.records?.find(row => row.projection === 'REDACTED' &&
    row.instrument?.market === market && row.instrument.symbol && row.status?.availability === 'AVAILABLE') ?? null;
}
