import { ticks } from './indicators.mjs';

export function costReady(contract) {
  return Boolean(contract && Number.isFinite(contract.tickSize) && contract.tickSize > 0 &&
    Number.isFinite(contract.multiplier) && contract.multiplier > 0 &&
    Number.isFinite(contract.feePerSide) && contract.feePerSide >= 0 &&
    Number.isInteger(contract.slippageTicks) && contract.slippageTicks >= 0 &&
    Number.isFinite(contract.margin) && contract.margin > 0);
}

export function tradeEconomics({ side, entry, stop, target }, contract) {
  if (!costReady(contract) || !['LONG', 'SHORT'].includes(side) ||
      ![entry, stop, target].every(price => Number.isFinite(price) && price > 0)) return null;
  const dir = side === 'LONG' ? 1 : -1;
  const { tickSize, multiplier, feePerSide, slippageTicks } = contract;
  const [e, s, t] = [entry, stop, target].map(price => ticks(price, tickSize));
  const riskTicks = (e - s) * dir;
  const rewardTicks = (t - e) * dir;
  if (riskTicks <= 0 || rewardTicks <= 0) return null;
  const tickValue = tickSize * multiplier;
  const cost = 2 * (feePerSide + slippageTicks * tickValue);
  const risk = Math.ceil((riskTicks * tickValue + cost) * 100 - 1e-8) / 100;
  const reward = Math.floor((rewardTicks * tickValue - cost) * 100 + 1e-8) / 100;
  return { risk, reward, rr: reward / risk, cost, tickValue };
}

export function contractSize({ capital, riskPct, setup }, contract) {
  if (!setup || !Number.isSafeInteger(Math.round(capital * 100)) || capital <= 0 || !Number.isFinite(riskPct) || riskPct <= 0 || riskPct > 100) return null;
  const numbers = tradeEconomics({ side: setup.side, entry: setup.entry, stop: setup.stop, target: setup.tp1 }, contract);
  if (!numbers) return null;
  const budget = Math.floor(capital * riskPct) / 100;
  // Keep the modeled loss and initial margin affordable together.
  const contracts = Math.min(Math.floor(budget / numbers.risk), Math.floor(capital / (contract.margin + numbers.risk)));
  return { ...numbers, contracts, budget, modeledLoss: Math.round(contracts * numbers.risk * 100) / 100, margin: contracts * contract.margin };
}
