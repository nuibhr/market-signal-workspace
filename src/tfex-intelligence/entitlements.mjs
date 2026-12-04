import { membershipFor } from '../membership/rights.mjs';

export function tfexEntitlements(member, resolve = membershipFor) {
  const rights = resolve(member);
  const market = Boolean(member && !member.demo && rights.billingSource !== 'demo' && rights.markets?.includes('tfex'));
  const paid = market && rights.tier === 'subscriber' && rights.planId !== 'starter';
  return { market, alerts: paid, backtest: paid, signedIn: Boolean(member), plan: rights.planId ?? rights.tier };
}
