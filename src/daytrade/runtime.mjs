import { daytradeConfig } from './local-store.mjs';
export function daytradeRuntime(market, env = process.env) {
  const config = daytradeConfig(env);
  const native = ['thai', 'dr', 'tfex'].includes(market);
  return { ...config, enabled: native && !config.disabledReason };
}
