# Nugaom AI Pick (`market-signal-workspace`) — Agent Handoff

> **Last updated:** 2026-11-29 11:12 ICT (Asia/Bangkok)  
> **Active Branch:** `fix/cloudflare-login-demo-scanner-ai` (HEAD `3b5bd72`, 6 commits ahead of `origin/fix/cloudflare-login-demo-scanner-ai` — not yet pushed to GitHub)  
> **Live Production Release:** `nugaom-workspace-web:20261129-vps24`  
> **Live Domain:** `https://nugaom.io`

---

## 1. Hostinger VPS & Deployment Info

| Item | Value |
|---|---|
| **VPS IP Address** | `193.168.195.49` |
| **Hostname / VM** | `srv2196911.hstgr.cloud` (Hostinger VM ID `2196911`, 2 vCPU / 8 GB RAM / 100 GB NVMe) |
| **SSH Access** | `ssh root@193.168.195.49` (uses local default `~/.ssh/id_ed25519`) |
| **App Path on VPS** | `/opt/nugaom-workspace` |
| **Database** | `STORAGE_PROVIDER=sqlite` at `/var/lib/nugaom/nugaom.sqlite` (auto-migrates to schema v26 on boot) |
| **Docker Image** | `nugaom-workspace-web:20261129-vps24` (Dockerfile: `deploy/web-vps/Dockerfile`) |
| **Local Preview** | `cd market-signal-workspace && APP_ORIGIN=http://127.0.0.1:3099 npx next start -p 3099 -H 127.0.0.1` |

### Standard Zero-Guesswork Deploy Command
```bash
cd market-signal-workspace
rsync -az --delete \
  --exclude '.git' --exclude 'node_modules' --exclude '.next' \
  --exclude '.env*' --exclude 'data/' --exclude '*.sqlite*' \
  ./ root@193.168.195.49:/opt/nugaom-workspace/

ssh root@193.168.195.49 "cd /opt/nugaom-workspace \
  && docker build -t nugaom-workspace-web:<RELEASE> -f deploy/web-vps/Dockerfile . \
  && sh deploy/web-vps/install.sh <RELEASE>"
```

---

## 2. Product Decisions & Hard Rules (DO NOT VIOLATE)

1. **Banned Slogan:** NEVER use `"พากันไปเทรด"` or `"พากันไปTrade"` anywhere in the repo.
2. **Zero RO / Ragnarok Branding:** NEVER use `"RO"`, `"Ragnarok"`, `"Prontera"`, `"Morroc"`, `"Payon"`, `"Geffen"`, or `"สไตล์ RO"` in any UI copy, filenames, or audio labels.
3. **No Legacy Community Code:** Old `community-hub.jsx`, `community-shell.jsx`, and `community.css` were intentionally deleted. `/team` uses `src/components/community/team-desk.jsx`.
4. **No Forex Stall in Plaza:** Forex was intentionally removed from `/community`.
5. **No Cash/Money Affiliate Promises on Public Share Cards:** Deferred until payout flow is finalized.
6. **No Heavy `<video>` Backgrounds on Non-Community Pages:** Keep `/`, `/thai`, `/dr`, `/tfex`, `/us`, `/account`, `/open-account`, `/admin` video-free for fast GPU/CPU performance. Plaza (`/community`) uses crisp static `.webp` maps (`plaza-world-day.webp` / `plaza-world-night.webp`) + lightweight CSS particles + animated characters.
7. **Landing Page Menu & Card Order:**
   - Primary pillars FIRST: **ลานคอมมู (`/community`) → หุ้นไทย (`/thai`) → DR (`/dr`) → US (`/us`)**
   - Secondary tools (`TFEX`, `Hydrogen Lab`, `Pro Suite`, `ผลิตภัณฑ์`, `ติดต่อเรา`)
   - **VIP เปิดพอร์ต (`/open-account`)** LAST.
8. **Partner Broker Order Everywhere (All Open-Account Menus, Modals, Cards, Defaults, Copy):**
   - Strictly **`ASL (050) > Trinity (022) > Pi (003)`** (default selected broker = `'050'`).
9. **Local Testing Gotcha:** `sameOrigin(request)` checks `APP_ORIGIN`; always run local `next start` with `APP_ORIGIN=http://127.0.0.1:3099` so POST/PUT requests don't return `403`.

---

## 3. What Was Built & Deployed (Recent Commits)

| Commit | Summary |
|---|---|
| `3b5bd72` | Reordered Landing menu/cards (`Community > Thai > DR > US > ... > VIP`) and all customer partner broker lists/defaults (`ASL 050 > Trinity 022 > Pi 003`). |
| `fc0ecc3` | Switched Plaza back to crisp static `.webp` maps (no warped fountain/roofs), added physical 2.5D wooden Central Event Bulletin Board (`public/community/props/central-event-board.webp`), added Novice → Master RPG Class Advancement tree, stripped all RO/Ragnarok strings & renamed 4 BGM MP3s, removed heavy `<video>` layers from non-community pages. |
| `fb503eb` | Added Central Event Board modal (`event-guide-modal.jsx`), Coin Economy (`src/community/economy.mjs`, `/api/community/economy`), Weekly 2R Battle + live R:R calculator + leaderboard, real AI credit & Priority GM pass redemption, 4 BGM tracks + Jukebox (`bgm-player.jsx`). |
| `a088116` | Wired Live Audio News board (`news-event-board.jsx`) to public RSS endpoint `/api/news?alerts=1` + `/api/tts`. |
| `d61bfea` | Added walkable head-attached chatrooms, 6 Magnific characters × 4 costumes, Diamond/Crown Prestige Ranks, SQLite/D1 migration v26 (`0026_community_coins_ranks.sql`), hard-to-earn titles. |
| `7c478a0` | Replaced legacy community with 100-player walkable 2.5D Trader Plaza (`src/components/community/trader-plaza.jsx`), in-memory presence (`/api/community/presence`), unified GM role resolver (`src/community/gm.mjs` including Active Affiliate Partners), and SQLite/D1 migration v25 (`0025_community_plaza.sql`). |

---

## 4. Key Architecture Map (`/community` & Core Flows)

### Backend Modules
- `src/community/plaza.mjs` — Snapshot aggregator (stalls, residents, 100-player presence, live scanner billboard from `auto_pick_signals` / `signal_desk_signals` / `research_consensus_records`, daily poll, economy, weekly 2R leaderboard) + `savePlazaAppearance` (server-enforces class, costume, pet, and title unlocks).
- `src/community/appearance.mjs` — 6 characters, 4 costumes, 4 pets, **9-class Novice → Tier 1 (Lv.2) → Tier 2 (Lv.4/TP) → Tier 3 (Lv.6/VIP) tree**, 6 Prestige Ranks (`🌱→🥉→🥈→🥇→💎→👑`), 7 earned titles.
- `src/community/economy.mjs` — Coin Wallet (`community_coin_wallets`, `community_coin_ledger`, `community_owned_items`), idempotent daily/weekly claims (`daily_checkin` +10/+50 day-7, `daily_poll` +10, `daily_social` +15, `weekly_2r_submit` +30, `weekly_tp_bonus` +100 & +2 AI credits), Coin Shop (`ai_credits_3` 100 🪙 weekly cap 1, `priority_gm_pass` 150 🪙, costumes 120/240/480, pets 180/360), and `submitWeekly2RPlan` (`R:R >= 2` validation).
- `src/community/ro-rooms.mjs` — Walkable floating head-attached Q&A chatrooms with GM knock-to-claim, `priority` queue sorting (consumes `priority_gm_pass`), privacy masking, and `move` tracking.
- `src/community/gm.mjs` — Unified least-privilege GM resolver: Super Admin, Broker Staff (ASL/Trinity/Pi), Community Staff, and Active Affiliate Partners (`affiliate_partners.status='active'`).
- `src/community/presence.mjs` — In-memory 100-player presence store with 90s TTL auto-pruning (zero DB write load per footstep).
- `src/storage/sqlite.mjs` + `src/community/scan-level.mjs` — Auto-applies migrations v25 (`PLAZA_SCHEMA`), v26 (`COINS_RANKS_SCHEMA`), and idempotent `priority` column on `community_plaza_rooms`.

### Frontend Components
- `src/components/community/trader-plaza.jsx` + `plaza.module.css` — Giant 2000×1500 walkable 2.5D Plaza, physical 2.5D Central Event Board prop, lively character idle/walk CSS animations, 100-player stress test, Mini-Map, 6 emotes, GM queue strip.
- `src/components/community/event-guide-modal.jsx` — 4-tab modal (Quests & Claim, Weekly 2R Battle + live R:R calc + Leaderboard, Coin Shop, Guide + Class Tree + Ranks/Titles).
- `src/components/community/wardrobe-modal.jsx` — Avatar customization, Novice → Master Class Advancement selector, instant 1-click coin unlock.
- `src/components/community/bgm-player.jsx` — 4-track looping BGM Jukebox (`/community/bgm/bgm-{morning-plaza,moonlight-plaza,zen-pavilion,starlight-tower}.mp3`).
- `src/components/community/news-event-board.jsx` — Live RSS news (`/api/news?alerts=1`) with AI audio briefing (`/api/tts` + Web Speech fallback).
- `src/components/landing/home-landing.jsx` + `landing-robot.jsx` — Landing page featuring `Community > Thai > DR > US > TFEX > VIP Open Account`.
- `src/components/equity/equity-portfolio-desk.jsx` + `src/app/open-account/page.jsx` — Partner broker onboarding ordered strictly **`ASL (050) > Trinity (022) > Pi (003)`**.

---

## 5. Verification Commands

```bash
cd market-signal-workspace
# Fast core unit + render + partner-leads tests (22/22 passing)
node --test src/community/plaza.test.mjs src/components/account/account-render.test.mjs src/app/api/admin/partner-leads/route.test.mjs

# Full community + account suite (56/56 passing)
node --test src/community/*.test.mjs src/components/account/account-render.test.mjs

# Production build
npm run build
```

---

## 6. Suggested Next Steps (Optional Backlog)
1. **Push commits to GitHub** (`git push origin fix/cloudflare-login-demo-scanner-ai`) when ready to sync remote & Cloudflare/CI.
2. **Stripe Coin Top-up Package** (schema `community_coin_wallets` / `community_coin_ledger` is already production-ready — only needs a Stripe Checkout price ID + webhook handler).
3. **Auto-settle 2R Battle Plans:** Cron job to check live prices against open `community_trade_ideas` entries to automatically flip `status='hit_tp'` and trigger the `+100 🪙 + 2 AI credits` bonus.
4. **Clean old Docker images on VPS** (`docker image prune -f`) after confirming `20261129-vps24` runs stably.
