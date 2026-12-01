# NUGAOM TFEX Intelligence

## Architecture audit

Baseline `fa6c1d4` on `fix/cloudflare-login-demo-scanner-ai`. Implementation lives in the separate `feat/tfex-intelligence` worktree.

- `/tfex` is an App Router page using the multi-market Workspace. Existing portfolio, Journal, Options and quote endpoints are independent. The old Workspace remains accessible at `/tfex?view=workspace` and existing `symbol`-only deep links keep opening it.
- The application uses LINE OAuth, server-side member sessions and `membershipFor`. Stripe configuration owns prices. Starter currently covers Thai and DR only. Trial and eligible PRO/partner accounts include TFEX. The preview is public. Actual TFEX data follows existing TFEX market entitlement and additional alerts are paid-only.
- VPS prefers SQLite, with D1 HTTP and Cloudflare operating through the same `storage` interface. Schema migrations must be represented in both and kept separate from existing Journal records. The VPS process already runs a few bounded timers.
- Settrade has a dedicated TFEX read-only client. The old route supplies 15m/1h/4h/1d, and missing quote observation times remain unavailable even when a receive timestamp exists. The catalogue generates candidate months, with a small legacy expiry list. The new engine requires sourced per-contract last-trading timestamps, session windows and broker cost/risk metadata, so it does not promote legacy catalogue candidates automatically.
- The root uses Prompt, Inter, global dark styles and LINE/PWA overlays. Intelligence uses isolated CSS variables, Prompt/Inter and the installed Lightweight Charts library. It does not change the shared theme or billing configuration.
- The existing LINE Messaging helper provides individual push. The LINE Login user ID is suitable only after verifying Login and Messaging channels belong to the same LINE provider and recipients can receive pushes. Keep delivery disabled until verified.

## Implementation plan

1. Build a deterministic, provenance-labelled demo and a shared engine for scan, trade setup, sizing and historical replay.
2. Implement licensed data adapter with closed-bar filtering, sourced contract selection, stale/delayed guards and bounded central scans.
3. Add idempotent immutable signal snapshots, ordered transitions, server entitlement, web alert preferences and optional LINE dispatch.
4. Integrate the responsive route and legacy link, and add security, replay, adapter, persistence and browser checks.

## Local preview

From the feature worktree, use the existing dependency lockfile with Node 22.13 or newer. Use a disposable SQLite path and omit production credentials.

```bash
export APP_ORIGIN=http://127.0.0.1:3131
export STORAGE_PROVIDER=sqlite
export DATABASE_PATH=/tmp/nugaom-tfex-preview.sqlite
export TFEX_INTELLIGENCE_PREVIEW=true
npm run dev -- -p 3131 -H 127.0.0.1
```

- `/tfex` opens DEMO with the preview flag. `/tfex?view=intelligence` explicitly opens the demo with or without the flag.
- `/tfex?view=intelligence&mode=market&product=GO` asks for authorized market data. The API and UI do not substitute demo prices. `/tfex?view=workspace` and legacy symbol deep links keep the old chart, TFEX Journal, Options and Portfolio.
- Switch SET50/Gold, expand the score, change the frame, copy one setup, change capital, then save browser-only alert preferences. The backtest card remains empty until a verified report is available.
- Source code never calls broker order or execution APIs. ACTIVE and P&L describe market-data observations and modeled fills only.

## Data and request flow

```text
licensed TFEX read-only adapter → VPS timer + DB lease
       └─ signed-off metadata + immutable closed bars → deterministic scan
                                                       ├─ indexed bars + latest shared snapshot
                                                       └─ frozen signal + ordered audit events
member → LINE session / membershipFor → private snapshot + web alerts
                                        └─ paid, opted-in, verified LINE dispatch
```

The timer is non-overlapping inside one process and acquires a cross-process lease. Work is bounded to S50 and GO with up to 16 approved contracts in the manifest, four concurrent quote requests, one in-flight load per instrument/frame per round, bounded history windows and periodic candle retention. It refills an initial window of 320 candles, then fetches up to 36 when a slot advances, with a bounded recovery read for a gap. The adapter reuses the provider connection and caches previous-day OHLC. Browsers read storage every 25 s, retry with backoff, refresh after reconnect, and refresh visible tabs. There are no per-user data-provider or AI scan calls.

API responses are private and non-cacheable. Auth, rate limits, same-origin POST, bounded JSON inputs, event/product allowlists, entitlements and data rights are evaluated server-side. Real alert and report endpoints require paid TFEX rights. Starter remains excluded from TFEX market data by the existing plan config. Trial has market reads only. Browsers can use either theme, with stable 44 px controls and reduced motion support.

## Real market adapter and activation inputs

Use an approved absolute path for `TFEX_INTELLIGENCE_METADATA_PATH`. Do not commit broker terms or market data. The JSON document must contain:

- `source`, `validUntil` (Unix UTC seconds), `delaySeconds` (0 or 900), and optionally `thresholds` with integer `candidate` and `confirmation` (defaults 80 and 65).
- `contracts[]` containing `root` (`S50` or `GO`), official `symbol`, `lastTradingAt`, `costValidUntil`, `costSource`, `feePerSide` (all-in THB for one contract on one side), `slippageTicks`, `margin` in THB, `maxSpreadTicks`, and `sessions[]` with `start`, `end` in Unix UTC seconds and exchange `tradeDay` as YYYY-MM-DD. Include complete, continuous day/night windows around the preceding daily pivot reference and enough history for 200 completed 60m bars. Use published holidays, special hours and contract-specific last-day hours.
- For each live root, select the highest positive observed volume among unexpired, actively trading contracts with current broker terms and a valid bid/ask timestamp. Open interest and then earliest last-trading date break ties. For delayed licenses the ranking uses only volume through the delayed cutoff and displayed price is the latest permitted closed 5m bar with no Bid/Ask or active setup.
- Loss/risk use official tick and multiplier metadata from the existing catalogue. Live fee, slippage and margin come from approved broker data. The demo uses fixture values throughout and is independently labelled.

The worker requires `TFEX_INTELLIGENCE_ENABLED=true`, `TFEX_DISPLAY_RIGHTS_CONFIRMED=true` and active Settrade/TFEX evidence in `CANONICAL_DISPLAY_RIGHTS_JSON`. Use the existing TFEX read-only credentials on the VPS. Delayed, unknown, out-of-session, missing cost, incompatible bar grid or stale quotes fail closed. Calibrate Settrade 5m/15m/60m timestamps against the verified session grid in staging. The adapter accepts full-session-aligned bars only; partial bars and mismatched grids cannot qualify new setups.

SQLite migrates schema v33 on open. The equivalent D1 file is `deploy/cloudflare/migrations/0033_tfex_intelligence.sql`. Test D1 locally before a separately approved D1 rollout.

## Trading and outcome rules

- Prior completed trading-day H/L/C drives Classic P/S1–S2/R1–R2 and Camarilla H3/H4/L3/L4. The engine uses 5m bars for price-action patterns, 15m for momentum/ATR and 60m EMA20/50/200 for structural trend. Session VWAP needs usable volume. Trend 25, Pivot 20, Price Action 20, RR 15, Volume 10, Volatility 10. Missing/invalid inputs and failed volatility/risk conditions produce WAIT.
- The breakout branch looks for consecutive closes outside Camarilla H4/L4 with a retest near the level. Pullback needs the 15m EMA20/50 relationship and a 5m reclaim. Reversal needs a sweep and close back across the opposite Camarilla H3/L3. Plans use tick-rounded zones, stop beyond price structure, two risk-multiple targets and worst-zone-entry net RR.
- A new candidate freezes symbol, inputs, levels, score, engine and strategy, before the first eligible outcome bar. The state machine reads only closed future 5m bars. It records zone touch first, a later close confirms, then models activation at a later bar open in the zone. OHLC touching both stop and target uses the conservative stop and stores the ambiguity reason. TP1 is a waypoint; replay models one contract held until TP2, SL or a verified session end. Missing future bars pause processing.
- Alert state is append-only and deduplicated per signal transition. LINE opt-in additionally needs `TFEX_INTELLIGENCE_LINE_ENABLED=true`, `TFEX_INTELLIGENCE_LINE_PROVIDER_VERIFIED=true` and the existing channel token. Delivery checks current rights, applies event preferences and cooldown, and retains a retry UUID. LINE production delivery and recipient mapping still require a staging check. The web alert center uses authenticated polling.

## Historical reports

```bash
node scripts/backtest-tfex-intelligence.mjs /secure/tfex-s50-dataset.json /secure/tfex-s50-report.json
```

Input is a licensed, per-contract dataset with `kind: "LICENSED"`, `provenance: { dataset, costs }`, `contract: { root, symbol }`, `sessions` as above, `frames: { "5m", "15m", "60m" }` containing {time, open, high, low, close, volume} with UNIX **open** seconds, `daily[]` with exchange date in `time` and daily OHLC, historical `costs[]` with effective `from`/`to` and the terms above, and `folds[]` containing chronological non-overlapping `test: {from,to}` and an earlier `train: {from,to}`. Use a separate file per physical contract to avoid roll/back-adjustment lookahead. Include warm-up data before the first fold.

Select thresholds (80/85/90 by default) on training folds with a minimum trade count, then calculate metrics from only out-of-sample trades. Replay uses completed bars, conservative fill order, fees and round-trip slip. Tests verify temporal separation with synthetic observations. Only a report generated from reviewed real data/cost provenance should be provided via `TFEX_BACKTEST_S50_PATH` or `TFEX_BACKTEST_GO_PATH`; the route validates engine version, period, source and nonzero sample count. No verified historical report is bundled.

## Verification

```bash
node --test src/tfex-intelligence/*.test.mjs src/markets/tfex-contracts.test.mjs src/tfex/tfex.test.mjs \
  src/market-data/settrade.test.mjs src/market-data/contracts/v1/chart-route-rights.test.mjs \
  src/membership/rights-staff.test.mjs src/notifications/broadcaster.test.mjs src/playbook/playbook.test.mjs
node scripts/test-tfex-d1.mjs
npm run build

# With a dedicated preview server and Playwright installed in an isolated directory:
TFEX_TEST_ORIGIN=http://127.0.0.1:3131 TFEX_SCREENSHOT_DIR=/tmp/tfex-browser-output \
  TFEX_PLAYWRIGHT_PATH=/absolute/path/to/playwright TFEX_CHROME_CHANNEL=chrome node scripts/test-tfex-browser.mjs
```

See [the performance report](performance.md) for the six validated viewports. The real feed entitlement/metadata, recorded history and costs, provider timestamp alignment, and real LINE delivery are intentionally unprovisioned on this branch. Production rollout requires separate approval.

## Primary references

- [TFEX SET50 Index Futures contract specification](https://www.tfex.co.th/th/products/equity/set50-index-futures/contract-specification)
- [TFEX Gold Online Futures contract specification](https://www.tfex.co.th/th/products/precious-metal/gold-online-futures/contract-specification)
- [Settrade historical candlestick method](https://developer.settrade.com/open-api/api-reference/reference/sdkv2/python/market-historical-data/2_getCandlestick)
- [Lightweight Charts v5 candlestick series](https://tradingview.github.io/lightweight-charts/examples/series-types/candlestick)
- [LINE push request retry keys](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/)
