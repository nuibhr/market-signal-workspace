import { readFile, writeFile } from 'node:fs/promises';
import { walkForward } from '../src/tfex-intelligence/backtest.mjs';
import { ROOTS } from '../src/tfex-intelligence/adapter.mjs';
import { TFEX_PRODUCTS } from '../src/markets/tfex-contracts.mjs';
import { costReady } from '../src/tfex-intelligence/risk.mjs';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath || !outputPath) throw Error('Usage: node scripts/backtest-tfex-intelligence.mjs dataset.json output.json');
const input = JSON.parse(await readFile(inputPath, 'utf8'));
const { root, symbol } = input.contract ?? {};
if (input.kind !== 'LICENSED' || !ROOTS.includes(root) || !new RegExp('^' + root + '[FGHJKMNQUVXZ]\\d{2}$').test(symbol) ||
    typeof input.provenance?.dataset !== 'string' || !input.provenance.dataset.trim() || /demo|synthetic/i.test(input.provenance.dataset) ||
    typeof input.provenance?.costs !== 'string' || !input.provenance.costs.trim() || /demo|synthetic/i.test(input.provenance.costs) ||
    !Array.isArray(input.sessions) || !Array.isArray(input.costs) || !input.costs.length ||
    !['5m', '15m', '60m'].every(frame => Array.isArray(input.frames?.[frame])) || !Array.isArray(input.daily)) {
  throw Error('TFEX_LICENSED_DATASET_AND_COSTS_REQUIRED');
}
const { tickSize, multiplier } = TFEX_PRODUCTS.find(product => product.root === root);
input.contract = { root, symbol, tickSize, multiplier };
if (input.costs.some(({ from, to, ...terms }) => !Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from >= to ||
  !costReady({ tickSize, multiplier, feePerSide: terms.feePerSide, slippageTicks: terms.slippageTicks, margin: terms.margin }))) throw Error('TFEX_INVALID_COSTS');
input.costs = input.costs.map(({ from, to, feePerSide, slippageTicks, margin }) => ({ from, to, feePerSide, slippageTicks, margin }));
if (input.sessions.some(({ start, end, tradeDay }, index) => !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
  start >= end || end - start > 12 * 3600 || !/^\d{4}-\d{2}-\d{2}$/.test(tradeDay) || index && start < input.sessions[index - 1].end)) throw Error('TFEX_INVALID_SESSIONS');
const report = { schema: 1, kind: 'HISTORICAL', root, symbol, provenance: input.provenance, ...walkForward(input, input.folds) };
await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ symbol, sampleSize: report.metrics.sampleSize, folds: report.windows.length }));
