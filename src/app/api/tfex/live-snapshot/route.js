import { loadAllTfexScanCards, loadLiveTfexQuotes, loadLiveTfexSnapshot, normalizeTfexRoot } from '../../../../tfex-intelligence/live-feed.mjs';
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
    const product = normalizeTfexRoot(url.searchParams.get('product') || 'S50');
    const includeSnapshot = url.searchParams.get('snapshot') !== '0';
    const includeCards = url.searchParams.get('cards') !== '0';

    const quotesPayload = await loadLiveTfexQuotes();
    let snapshot = null;
    if (includeSnapshot) {
      snapshot = await loadLiveTfexSnapshot(product);
    }
    let cards = [];
    if (includeCards) {
      cards = await loadAllTfexScanCards();
    }

    if (snapshot) {
      return Response.json(
        {
          live: true,
          source: snapshot.source,
          quotes: quotesPayload.quotes || [],
          cards,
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
        cards,
        snapshot: includeSnapshot ? demoFor(product === 'GO' ? 'GO' : 'S50') : null,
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
        cards: [],
        snapshot: null,
      },
      { status: 200, headers: HEADERS },
    );
  }
}
