import { loadLiveTfexQuotes, loadLiveTfexSnapshot } from '../../../../tfex-intelligence/live-feed.mjs';
import { demoFor } from '../../../../tfex-intelligence/demo.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = {
  'Cache-Control': 'public, max-age=15, stale-while-revalidate=45',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const product = url.searchParams.get('product') === 'GO' ? 'GO' : 'S50';
    const includeSnapshot = url.searchParams.get('snapshot') !== '0';

    const quotesPayload = await loadLiveTfexQuotes();
    let snapshot = null;
    if (includeSnapshot) {
      snapshot = await loadLiveTfexSnapshot(product);
    }

    if (snapshot) {
      return Response.json(
        {
          live: true,
          source: snapshot.source,
          quotes: quotesPayload.quotes || [],
          snapshot,
          fetchedAt: quotesPayload.fetchedAt,
        },
        { status: 200, headers: HEADERS },
      );
    }

    return Response.json(
      {
        live: false,
        reason: quotesPayload.reason || 'LIVE_FEED_UNAVAILABLE',
        quotes: quotesPayload.quotes || [],
        snapshot: includeSnapshot ? demoFor(product) : null,
        fetchedAt: quotesPayload.fetchedAt,
      },
      { status: 200, headers: HEADERS },
    );
  } catch {
    return Response.json(
      {
        live: false,
        reason: 'LIVE_FEED_ERROR',
        quotes: [],
        snapshot: null,
      },
      { status: 200, headers: HEADERS },
    );
  }
}
