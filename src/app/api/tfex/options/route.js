import { createOptionsHandler } from '../../../../market-data/contracts/v1/options-handlers.mjs';
import { rightsEvidence } from '../../../../market-data/contracts/v1/runtime.mjs';
import { currentMember } from '../../../../membership/server.mjs';
import { membershipFor } from '../../../../membership/rights.mjs';
import { buildTfexContracts } from '../../../../markets/tfex-contracts.mjs';
import { createTfexClient } from '../../../../market-data/settrade.mjs';
import { rateLimit } from '../../../../security/request-guard.mjs';
import { loadLiveTfexSnapshot } from '../../../../tfex-intelligence/live-feed.mjs';
import { buildTheoreticalSet50OptionsChain } from '../../../../tfex/options-pricing.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const settradeOptionsGet = createOptionsHandler({
  currentMember,
  membershipFor,
  contracts: buildTfexContracts,
  evidence: rightsEvidence,
  rateLimit,
  getQuote: (symbol) => {
    const client = createTfexClient();
    return client.configuration.configured ? client.getQuote(symbol) : null;
  },
});

const NO_STORE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request) {
  const url = new URL(request.url);
  const wantCanonical = url.searchParams.get('format') === 'canonical';

  // Preserve strict canonical contract format unchanged when explicitly requested.
  if (wantCanonical) {
    return settradeOptionsGet(request);
  }

  // Try Settrade live options chain first.
  let settradePayload = null;
  try {
    const res = await settradeOptionsGet(request);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.rows) && data.rows.length > 0) {
        return Response.json(
          {
            ...data,
            pricingModel: 'SETTRADE_LIVE',
            isTheoretical: false,
            strikeStep: data.rows.length >= 2 ? Math.abs(data.rows[1].strike - data.rows[0].strike) : 25,
          },
          { headers: NO_STORE },
        );
      }
      settradePayload = data;
    }
  } catch {
    // Fall through to live-spot Black-Scholes fair-value chain
  }

  // Fallback: compute transparent Black-Scholes SET50 Options Chain anchored on live SET50 spot & HV20.
  try {
    const contracts = buildTfexContracts();
    const requestedSeries = url.searchParams.get('series') || contracts.find(c => c.root === 'S50')?.symbol || 'S50Z26';
    const validSeries = contracts.some(c => c.root === 'S50' && c.symbol === requestedSeries)
      ? requestedSeries
      : (contracts.find(c => c.root === 'S50')?.symbol || 'S50Z26');

    const snapshot = await loadLiveTfexSnapshot('S50', { env: process.env }).catch(() => null);
    const spotPrice = Number(snapshot?.quote?.price);
    const bars = snapshot?.frames?.['15m'] || snapshot?.frames?.['60m'] || [];

    if (Number.isFinite(spotPrice) && spotPrice > 0) {
      const chain = buildTheoreticalSet50OptionsChain({
        series: validSeries,
        spotPrice,
        bars,
      });
      if (chain) {
        return Response.json(
          {
            status: 'available',
            series: chain.series,
            rows: chain.rows,
            underlyingPrice: chain.underlyingPrice,
            atmStrike: chain.atmStrike,
            strikeStep: chain.strikeStep,
            dteDays: chain.dteDays,
            ivPct: chain.ivPct,
            sigma: chain.sigma,
            source: 'Black-Scholes (อ้างอิง SET50 สด)',
            pricingModel: chain.pricingModel,
            isLiveFeed: true,
            isTheoretical: true,
            summary: {
              pcr: null,
              maxPainStrike: chain.atmStrike,
              callOiTotal: 0,
              putOiTotal: 0,
            },
          },
          { headers: NO_STORE },
        );
      }
    }
  } catch {
    // Return empty fallback cleanly
  }

  return Response.json(
    settradePayload || {
      status: 'unavailable',
      series: 'S50Z26',
      rows: [],
      underlyingPrice: null,
      source: 'unavailable',
      isLiveFeed: false,
      isTheoretical: false,
      summary: { pcr: null, maxPainStrike: null, callOiTotal: 0, putOiTotal: 0 },
    },
    { headers: NO_STORE },
  );
}
