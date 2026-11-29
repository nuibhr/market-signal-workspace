import { displayRights } from '../market-data/contracts/v1/pipeline.mjs';
import { rightsEvidence } from '../market-data/contracts/v1/runtime.mjs';
import { ALL_ASSETS } from '../markets/catalog.mjs';

export const WEEKLY_2R_TITLE_PREFIX = '[ศึก 2R · 1:';

export function weekly2RAsset(market, symbol) {
  return ALL_ASSETS.find(asset => asset.id === market && asset.symbol === symbol);
}

export const WEEKLY_2R_MIN_RANKED_PLANS = 3;

export function weekly2RSourceAllowed(market, now = Date.now(), env = process.env) {
  if (env.NODE_ENV !== 'production') return true;
  const provider = market === 'us' ? 'yahoo' : 'settrade';
  const flag = market === 'us' ? 'YAHOO_DISPLAY_RIGHTS_CONFIRMED' : 'SETTRADE_DISPLAY_RIGHTS_CONFIRMED';
  return env[flag] === 'true' && displayRights(rightsEvidence(env), market, provider, now) === 'CONFIRMED';
}
