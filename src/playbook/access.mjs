export function playbookPickLimit(rights, market) {
  if (!rights.capabilities.autoPickFeed || !rights.markets.includes(market)) return 0;
  return Math.min(5, rights.limits.dailyScanSymbols);
}
