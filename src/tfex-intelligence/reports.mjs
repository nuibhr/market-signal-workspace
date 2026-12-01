import { readFile } from 'node:fs/promises';
import { ENGINE_VERSION } from './engine.mjs';

export async function readBacktest(root, env = process.env) {
  const path = env[root === 'S50' ? 'TFEX_BACKTEST_S50_PATH' : 'TFEX_BACKTEST_GO_PATH'];
  if (!path) return null;
  const raw = await readFile(path, 'utf8');
  if (raw.length > 150_000) return null;
  const report = JSON.parse(raw);
  const { metrics, provenance } = report;
  if (report.schema !== 1 || report.kind !== 'HISTORICAL' || report.root !== root || report.engineVersion !== ENGINE_VERSION ||
    !Number.isSafeInteger(report.from) || !Number.isSafeInteger(report.to) || report.to <= report.from ||
    ![provenance?.dataset, provenance?.costs].every(value => typeof value === 'string' && value.trim() && !/demo|synthetic/i.test(value)) ||
    !Number.isSafeInteger(metrics?.sampleSize) || metrics.sampleSize < 1 ||
    ![metrics.winRate, metrics.expectancy, metrics.maxDrawdown, metrics.netPnl].every(Number.isFinite) ||
    metrics.winRate < 0 || metrics.winRate > 1 || metrics.maxDrawdown < 0 ||
    !(metrics.profitFactor === null || Number.isFinite(metrics.profitFactor) && metrics.profitFactor >= 0)) return null;
  return { symbol: report.symbol, from: report.from, to: report.to, engineVersion: report.engineVersion,
    source: provenance.dataset, costs: provenance.costs, metrics };
}
