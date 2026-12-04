import { currentMember, sameOrigin } from '../../../../membership/server.mjs';
import { isAdmin } from '../../../../membership/roles.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';
import { tfexEntitlements } from '../../../../tfex-intelligence/entitlements.mjs';
import {
  createTfexPriceAlert,
  DEFAULT_TFEX_ALERT_PREFS,
  deleteTfexPriceAlert,
  getTfexTelegramDestination,
  getTfexTelegramPrefs,
  listTfexAlertEvents,
  listTfexPriceAlerts,
  saveTfexTelegramPrefs,
  sendTfexPlaybookToTelegramNow,
  TFEX_TELEGRAM_SCHEDULE,
} from '../../../../tfex-intelligence/telegram-alerts.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};
const json = (value, status = 200) => Response.json(value, { status, headers });

export async function GET(request) {
  try {
    const member = await currentMember(request);
    const rights = tfexEntitlements(member);
    const admin = isAdmin(member);
    const signedIn = Boolean(member && !member.demo);
    const allowed = Boolean(signedIn && (admin || rights.alerts || rights.market));
    const canSendTelegramNow = Boolean(signedIn && (admin || rights.alerts));
    const dest = getTfexTelegramDestination(process.env);

    const prefBundle = allowed
      ? await getTfexTelegramPrefs(member.id)
      : { preferences: { ...DEFAULT_TFEX_ALERT_PREFS }, updatedAt: null };
    const priceAlerts = allowed ? await listTfexPriceAlerts(member.id) : [];
    const events = await listTfexAlertEvents({
      memberId: allowed ? member.id : null,
      prefs: prefBundle.preferences,
      limit: 25,
    });

    return json({
      telegramConfigured: dest.configured,
      dedicatedChannel: dest.dedicatedChannel,
      signedIn,
      allowed,
      canSendTelegramNow,
      preferences: prefBundle.preferences,
      updatedAt: prefBundle.updatedAt,
      priceAlerts,
      events,
      schedule: TFEX_TELEGRAM_SCHEDULE.map((s) => ({
        id: s.id,
        label: s.label,
        roots: s.roots,
      })),
    });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request) {
  if (!sameOrigin(request)) return json({ error: 'INVALID_ORIGIN' }, 403);
  try {
    const member = await currentMember(request);
    const rights = tfexEntitlements(member);
    const admin = isAdmin(member);
    const signedIn = Boolean(member && !member.demo);
    if (!signedIn) return json({ error: 'LOGIN_REQUIRED' }, 401);

    const allowed = admin || rights.alerts || rights.market;
    if (!allowed) return json({ error: 'MEMBERSHIP_REQUIRED' }, 403);

    const limited = await rateLimit('tfex-alerts-write', member.id, 30);
    if (limited) return limited;

    const body = await readJsonBody(request, 2048);
    const action = String(body?.action || 'save_prefs');

    if (action === 'save_prefs') {
      const saved = await saveTfexTelegramPrefs(member.id, body?.preferences ?? body);
      const events = await listTfexAlertEvents({
        memberId: member.id,
        prefs: saved.preferences,
        limit: 25,
      });
      return json({ ok: true, preferences: saved.preferences, updatedAt: saved.updatedAt, events });
    }

    if (action === 'add_price_alert') {
      const alert = await createTfexPriceAlert(member.id, body);
      const priceAlerts = await listTfexPriceAlerts(member.id);
      return json({ ok: true, alert, priceAlerts });
    }

    if (action === 'delete_price_alert') {
      const deleted = await deleteTfexPriceAlert(member.id, body?.id);
      const priceAlerts = await listTfexPriceAlerts(member.id);
      return json({ ok: true, deleted, priceAlerts });
    }

    if (action === 'send_telegram_now') {
      if (!admin && !rights.alerts) {
        return json({ error: 'PRO_REQUIRED' }, 403);
      }
      const sendLimited = await rateLimit('tfex-alerts-telegram-send', member.id, 10);
      if (sendLimited) return sendLimited;
      const result = await sendTfexPlaybookToTelegramNow({
        root: body?.root || 'S50',
        env: process.env,
        slotLabel: body?.slotLabel || 'แผนเทรด TFEX ล่าสุด',
      });
      const prefBundle = await getTfexTelegramPrefs(member.id);
      const events = await listTfexAlertEvents({
        memberId: member.id,
        prefs: prefBundle.preferences,
        limit: 25,
      });
      return json({ ok: true, ...result, events });
    }

    return json({ error: 'UNKNOWN_ACTION' }, 400);
  } catch (error) {
    if (error?.status) {
      return json({ error: error.message || 'REQUEST_FAILED' }, error.status);
    }
    return requestErrorResponse(error);
  }
}
