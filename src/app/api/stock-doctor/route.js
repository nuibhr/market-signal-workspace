import { diagnoseStock } from '../../../market-data/stock-doctor.mjs';
import { privateHeaders } from '../../../market-data/contracts/v1/http.mjs';
import { rateLimit } from '../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function clientKey(request) {
  return request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
}

export async function GET(request) {
  const limited = await rateLimit('stock-doctor', clientKey(request), 90, 60_000);
  if (limited) return limited;

  const url = new URL(request.url);
  const symbolsParam = (url.searchParams.get('symbols') || '').trim();
  const symbol = (url.searchParams.get('symbol') || '').trim().toUpperCase();
  const market = (url.searchParams.get('market') || 'thai').trim().toLowerCase();

  if (symbolsParam) {
    const list = [...new Set(symbolsParam.split(',').map(s => s.trim().toUpperCase()).filter(Boolean))].slice(0, 20);
    if (!list.length) {
      return Response.json({ ok: false, status: 'invalid', code: 'MISSING_SYMBOL', rows: [] }, { status: 400, headers: privateHeaders });
    }
    const results = await Promise.all(
      list.map(async sym => {
        try {
          const itemMarket = /(?:80|01|19|13|23)$/.test(sym) ? 'dr' : market;
          const res = await diagnoseStock(sym, { market: itemMarket });
          return res.status === 'available' ? res.row : null;
        } catch {
          return null;
        }
      })
    );
    const rows = results.filter(Boolean);
    return Response.json({ ok: true, status: rows.length ? 'available' : 'unavailable', rows }, { status: 200, headers: privateHeaders });
  }

  if (!symbol) {
    return Response.json(
      { ok: false, status: 'invalid', code: 'MISSING_SYMBOL', error: 'กรุณาระบุชื่อย่อหุ้น' },
      { status: 400, headers: privateHeaders }
    );
  }

  try {
    const result = await diagnoseStock(symbol, { market });
    if (result.status !== 'available' || !result.row) {
      return Response.json(
        { ok: false, status: result.status, symbol, code: 'SYMBOL_NOT_FOUND', row: null },
        { status: 404, headers: privateHeaders }
      );
    }

    return Response.json(
      {
        ok: true,
        status: 'available',
        symbol: result.symbol,
        row: result.row,
      },
      { status: 200, headers: privateHeaders }
    );
  } catch (err) {
    return Response.json(
      { ok: false, status: 'error', symbol, code: 'DOCTOR_UNAVAILABLE', error: err?.message || 'ไม่สามารถดึงราคาตลาดล่าสุดได้' },
      { status: 503, headers: privateHeaders }
    );
  }
}
