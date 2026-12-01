import { allowedTfexData, ROOTS, safeSnapshot } from './adapter.mjs';
import { lineDeliveryEnabled, savePreferences, validatePreferences, webAlerts, getPreferences } from './alerts.mjs';
import { demoFor } from './demo.mjs';
import { tfexEntitlements } from './entitlements.mjs';
import { readBacktest } from './reports.mjs';
import { loadSnapshot } from './store.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../security/request-guard.mjs';

const headers = { 'Cache-Control': 'private, no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' };
const json = (value, status = 200) => Response.json(value, { status, headers });

export function createIntelligenceHandlers({ currentMember, sameOrigin, env = process.env, clock = () => Math.floor(Date.now() / 1000),
  authorize = tfexEntitlements, licensed = allowedTfexData, snapshot = loadSnapshot, liveFallback = null,
  reports = readBacktest, loadAlerts = webAlerts, preferences = getPreferences, save = savePreferences, limit = rateLimit }) {
  return {
    async GET(request) {
      try {
        const url = new URL(request.url);
        const root = url.searchParams.get('product') ?? 'S50';
        const mode = url.searchParams.get('mode') ?? 'demo';
        const section = url.searchParams.get('section') ?? 'scan';
        if (!ROOTS.includes(root) || !['demo', 'market'].includes(mode) || !['scan', 'alerts', 'backtest'].includes(section)) {
          return json({ error: 'INVALID_QUERY' }, 400);
        }
        if (mode === 'demo') {
          // Public fixtures are completely separate from live storage, providers and sessions.
          return json(section === 'scan' ? { snapshot: demoFor(root) } : { demo: true, events: [], report: null });
        }
        const member = await currentMember(request);
        const rights = authorize(member);
        const entitled = section === 'scan' ? rights.market : rights[section];
        if (!entitled) return json({ error: member ? 'MEMBERSHIP_REQUIRED' : 'LOGIN_REQUIRED' }, member ? 403 : 401);
        const limited = await limit('tfex-intelligence-read', member.id, 90);
        if (limited) return limited;
        const now = clock();
        const permitted = licensed(env, now);
        if (section === 'alerts') {
          const payload = permitted ? await loadAlerts(member.id, now) : { ...await preferences(member.id), events: [] };
          return json({ ...payload, lineAvailable: permitted && lineDeliveryEnabled(env) });
        }
        if (section === 'backtest') return json({ report: permitted ? await reports(root, env) : null });
        if (!permitted) return json({ snapshot: null, reason: 'SOURCE_NOT_AUTHORIZED' });
        let stored = safeSnapshot(await snapshot(root), now);
        if (!stored && typeof liveFallback === 'function') {
          stored = await liveFallback(root, { env }).catch(() => null);
        }
        return json({ snapshot: stored, reason: stored ? null : 'AWAITING_VERIFIED_FEED' });
      } catch (error) { return requestErrorResponse(error); }
    },
    async POST(request) {
      if (!sameOrigin(request)) return json({ error: 'INVALID_ORIGIN' }, 403);
      try {
        const member = await currentMember(request);
        if (!authorize(member).alerts) return json({ error: member ? 'MEMBERSHIP_REQUIRED' : 'LOGIN_REQUIRED' }, member ? 403 : 401);
        const limited = await limit('tfex-intelligence-write', member.id, 15);
        if (limited) return limited;
        const value = validatePreferences(await readJsonBody(request, 1024));
        if (!value) return json({ error: 'INVALID_PREFERENCES' }, 400);
        const now = clock();
        if (value.line && (!licensed(env, now) || !lineDeliveryEnabled(env))) return json({ error: 'LINE_DELIVERY_UNAVAILABLE' }, 409);
        await save(member.id, value, now);
        return json({ preferences: value });
      } catch (error) { return requestErrorResponse(error); }
    },
  };
}
