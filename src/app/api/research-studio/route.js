import {
  fetchLiveInstrumentBundle,
  fetchLiveWatchlistQuotes,
  searchGlobalInstruments,
} from '../../../research-studio/live-data.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = {
  'Cache-Control': 'private, max-age=30',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get('action') || 'instrument';

  try {
    if (action === 'watchlist') {
      const data = await fetchLiveWatchlistQuotes();
      return Response.json({ ok: true, ...data }, { headers });
    }

    if (action === 'search') {
      const q = (params.get('q') || '').trim();
      if (!q) return Response.json({ ok: true, results: [] }, { headers });
      const results = await searchGlobalInstruments(q);
      return Response.json({ ok: true, results }, { headers });
    }

    const symbol = (params.get('symbol') || 'ADVANC').trim();
    const timeframe = (params.get('timeframe') || '1D').trim();
    const bundle = await fetchLiveInstrumentBundle(symbol, timeframe);
    return Response.json({ ok: true, ...bundle }, { headers });
  } catch (err) {
    return Response.json(
      { ok: false, error: err?.message || 'RESEARCH_STUDIO_DATA_UNAVAILABLE' },
      { status: 500, headers }
    );
  }
}
