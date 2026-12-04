import { loadSectorHeatmap } from '../../../markets/sector-heatmap.mjs';
import { privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { rateLimit } from '../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function clientKey(request) {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
}

export async function GET(request) {
  const limited = await rateLimit('sector-heatmap', clientKey(request), 120, 60_000);
  if (limited) return limited;

  const url = new URL(request.url);
  const market = (url.searchParams.get('market') || 'thai').trim().toLowerCase();
  const refresh = url.searchParams.get('refresh') === '1';

  if (!['thai', 'dr'].includes(market)) {
    return Response.json(
      { ok: false, status: 'invalid', code: 'INVALID_MARKET', rows: [] },
      { status: 400, headers: privateHeaders }
    );
  }

  try {
    const data = await loadSectorHeatmap(market, { refresh });
    return Response.json(data, { status: 200, headers: privateHeaders });
  } catch (err) {
    return Response.json(
      { ok: false, status: 'error', code: 'HEATMAP_UNAVAILABLE', error: err?.message || 'ไม่สามารถโหลดข้อมูล Heatmap ได้', rows: [] },
      { status: 503, headers: privateHeaders }
    );
  }
}
