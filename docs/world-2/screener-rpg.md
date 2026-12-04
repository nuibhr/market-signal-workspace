# Screener RPG and Daily Pick Arena

Open `/community?panel=rpg` to equip an item, shop, refine, or enter Daily Pick. Open `/community?panel=arena` for the contest directly. The Thai workspace shortcut uses `/community?panel=rpg&scan=1` to run the equipped preset. Results from authorized sources link to each stock in the existing Thai workspace.

## Preview

```sh
npm run build
node scripts/preview-quay.mjs 127.0.0.1 3152 --rpg-demo
```

Use the two player links printed on startup in separate browser profiles or on separate devices. Substitute the Mac's private IPv4 address when a phone needs to connect over the same Wi‑Fi. To include authorized historical Thai candles, pass a read-only archive path and a rights configuration path as documented in [Market District](market-district.md). The launcher accepts `--rpg-demo` alongside those two paths.

In the demo arena, enter a one-line thesis and select a fictional ticker. Submit from both players, then click **จำลองปิดรอบ DEMO**. Refresh the other player to see the same rankings and rewards. Demo arena entries, prices and rewards exist in the isolated temporary preview database. When the preview contains an authorized archive, Thai scanner presets use it when available and label older results as historical. Demo scan results are labeled DEMO.

## Storage and authority

Migration [0038](../../deploy/cloudflare/migrations/0038_city_rpg_arena.sql) adds RPG profiles, owned items, operation receipts, statement opens, picks, votes, settlement records and scan runs. SQLite uses the same SQL as D1. The existing LINE account, Thai scanner entitlement, district identity and community posts are reused. RPG coins start at 100 and have no cash value or payout. Arena participation requires a signed-in account. Shop purchases and other profile mutations use an operation ID and a compare-and-swap revision in one database batch. A retry returns the original operation result and the current profile.

- **Class perks.** Day Trader earns the volume preset and five completed scans per Bangkok day after five unique published short analyses and three Top 3 finishes. Value Investor earns the dividend/low P/E preset after opening official SET statement pages for 20 different companies and publishing three tagged fundamental reviews for companies with recorded opens. Contrarian earns the RSI 14 preset after voting RED correctly twice in rounds where GREEN had strictly more than 70% of valid votes. Promotion starts from Novice and grants the class preset immediately.
- **Starter shop.** Breakout Sword (60 coins), Trend Bow (65), Lucky Cat (30), and Bull Pup (55). Each class preset joins the inventory on promotion. Bull Pup gives five additional EXP per submitted Daily Pick. Lucky Cat grants ten coins per hour of recorded active play, captured as bounded heartbeat intervals from an engaged browser. Missed intervals and overlapping tabs cannot add duplicate time.
- **Refining.** Each attempt costs 50 coins. Chance is determined by the target level. +1–+3 are 100%, +4–+6 are 70%, +7–+9 are 40% and +10 is 20%. Failure when aiming at +7 through +10 drops one level unless a protection scroll covers the attempt. Only a protected failure spends a scroll. A cryptographic server-side draw decides the outcome. The room at +7 checks both refine level and existing Thai scanner entitlement. Members opt in before publishing their highest-ranked ticker from a scan and can revoke earlier shares. Shares expire from the feed after 24 hours.
- **Screening.** Presets use authorized and closed daily bars from the shared scanner cache. Computation is deterministic and results are shared by tier and preset for 30 seconds. The dividend filter needs fresh cached fundamentals from an approved provider. An unavailable dataset produces an explicit unavailable state. The app does not request fresh provider data for every player.
- **Daily Pick.** The submission window is 09:00–09:55 in Bangkok on verified exchange days. It closes before the SET opening auction can match. A 16:30 check starts the settlement schedule. After 17:00, the job requires exact-session price data for every picked ticker. It ranks by unrounded price return, then by earlier submission and stable profile ID. The 3 winners get 200 coins, 1 scroll, and 30 EXP each. An immutable settlement ID prevents duplicate rewards. SET direction compares the verified index close to the prior trading session. Missing index evidence keeps votes pending independently of pick rewards. [SET trading hours](https://www.set.or.th/th/market/information/trading-procedure/trading-hours)

## API and rollout

| Method and path | Purpose |
| --- | --- |
| `GET /api/community/quay/rpg` | Current profile, inventory, class progress and arena |
| `GET /api/community/quay/rpg?view=whale` | Tickers voluntarily shared by authorized +7 players |
| `POST /api/community/quay/rpg` | Actions `buy`, `equip`, `scan`, `heartbeat`, `claim`, `refine`, `pick`, `vote`, `class`, `statement`, `share` |
| `POST /api/community/quay/rpg/settle` | Bearer-authenticated scheduler endpoint for real rounds |

Before enabling the schedule on a deployed VPS, apply migration 38, provision `RPG_ARENA_CRON_SECRET` with at least 32 characters, verify provider display-rights evidence, and install [the cron definition](../../deploy/web-vps/nugaom-rpg-arena.cron). Monitor the settlement statuses. Absent, suspended, or unlicensed daily prices leave a round pending for a future retry. Any correction or cancellation of such a round currently requires a product policy and operations workflow. The existing exchange calendar explicitly verifies Thai holidays for 2026. Load the verified next-year schedule before opening 2027 rounds.

Artwork uses an original Magnific sheet based on the existing NUGAOM art. The sheet is a 2752×1536 Nano Banana Pro generation named **Eight completely original collectible RPG**, created on 3 December 2026 for 75 credits. Magnific snapped the requested 2:1 sheet to 16:9. Crop the 4×2 grid left to right, top to bottom: breakout, trend, volume, dividend, RSI, cat, bull, scroll. Remove the chroma matte, trim the alpha bounds, and fit the subject to 136px in a 144px transparent WebP. [Magnific project](https://www.magnific.com/app/project/5b7c7669-f7bf-4750-90dc-e699d7a1a5dd)

## Verification

```sh
node --test src/community/quay/rpg.test.mjs
PLAYWRIGHT_PATH=/path/to/playwright QUAY_QA_WEBKIT=1 node scripts/check-quay-rpg-browser.mjs
```

The suite exercises SQLite and native D1, concurrent purchases, claims, settlement rewards, class gates, closed-session checks, data rights, and sharing consent. The browser harness exercises the actual production build in an isolated database with mobile and desktop viewports.

The production build completed and all 667 source tests passed. The browser flow used Chrome at 360/390/430px and 1280/1440/1920px plus iPhone 13 WebKit at 390px. The shell and dialog stayed within the viewport and visible controls met the 44px minimum. Two separate preview accounts submitted a pick, saw the same leaderboard, received their rewards, and could spend them on refining. An archive-backed test loaded 69,629 authorized Thai daily bars and the Trend Bow returned eight historical results from the 20 November 2026 session. The arena in that preview continued to use separately labeled fictional data.

Local first contentful paint was 268ms on the initial desktop Chrome visit and 78ms in the local iPhone WebKit run. Shop artwork requested during the Chrome flow was about 59KB of encoded response data. These measurements describe the local production build on the development machine. [Measurements](rpg-screens/measurements.json) · [Desktop shop](rpg-screens/desktop-shop.webp) · [iPhone shop](rpg-screens/iphone-shop.webp) · [Mobile arena](rpg-screens/mobile-arena.webp)
