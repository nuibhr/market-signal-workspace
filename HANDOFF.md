# Nugaom AI Pick (`market-signal-workspace`) — Agent Handoff

> **Last updated:** 2026-12-03 ICT (Asia/Bangkok)
> **Production Branch:** `fix/cloudflare-login-demo-scanner-ai` (deployed GitHub source commit `6fa824e`)
> **Live Production Release:** `nugaom-workspace-web:20261201-mobile-scan-6fa824e`
> **Live Domain:** `https://nugaom.io`

## Branch preview · NUGAOM WORLD 2.0

### 3 Dec 2026 development preview · World social and GM radio

[World social and GM radio](docs/world-2/city-social.md) brings overhead chatrooms, Thai / DR / US research, player shops and the owner GM studio to the waterfront. SQLite and D1 migration 39 adds the listing and research records plus recorded GM announcements. The preview uses an isolated database and authorized historical scanner results. The production release is recorded below.

The [Screener RPG and Daily Pick Arena](docs/world-2/screener-rpg.md) are available at `/community?panel=rpg` and `/community?panel=arena`. Migration 38 adds the persistent shop, class unlocks, pet claims, refinement, scan presets, and settlement records. Preview in an isolated SQLite database with `--rpg-demo`. The VPS cron is ready for review and requires a separate production rollout.

The [career academy](docs/world-2/careers.md) is available at `/community?panel=class`. Migration 37 adds six career tracks, a simulated portfolio and rebirth, timed research, and invitation-only simulated funds.

The [market district](docs/world-2/market-district.md) is reachable through the quay gate. The shared city shell handles wardrobe, companions and equipment. Daily investment exercises are permissioned against the existing Thai scanner and add migration 36 for district positions, boards and journals. The same guide contains the isolated archive preview and the capacity plan.

The investor quay is the entry at `/community`. It uses the existing member, wardrobe, companion and scanner systems. Spatial inventory, guest training rooms, investment field missions and field rewards use migrations 34 and 35. The [quay guide and verification](docs/world-2/quay.md) covers the walkable city map, local A/B preview, art sources and multiplayer limits.

**Development branch, 2 Dec 2026:** `feature/nugaom-world-2` is based on `5791823` of `fix/cloudflare-login-demo-scanner-ai`, including Global Research Studio. The fountain district at `/community?district=fountain` has three career paths, a shared wardrobe and pet home, a layered traveler and a three-part gardener story. Preview locally on port 3142 using the [World setup, architecture and file guide](docs/world-2/README.md).

The four source sheets and their import instructions are in the [Game Art Bible](docs/world-2/art-bible.md). [Verification and screenshots](docs/world-2/verification.md) cover the separate local database, two signed-in players, mobile layouts and render timings. The deployment record below belongs to the existing service.

---

## 1. Hostinger VPS & Deployment Info

| Item | Value |
|---|---|
| **VPS IP Address** | `193.168.195.49` |
| **Hostname / VM** | `srv2196911.hstgr.cloud` (Hostinger VM ID `2196911`, 2 vCPU / 8 GB RAM / 100 GB NVMe) |
| **SSH Access** | `ssh root@193.168.195.49` (uses local default `~/.ssh/id_ed25519`) |
| **App Path on VPS** | `/opt/nugaom-workspace` |
| **Database** | `STORAGE_PROVIDER=sqlite` at `/var/lib/nugaom/nugaom.sqlite` (Docker volume `nugaom-workspace_web_data`, verified schema v29) |
| **Docker Image** | `nugaom-workspace-web:20261201-mobile-scan-6fa824e` (Dockerfile: `deploy/web-vps/Dockerfile`) |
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
- `src/components/community/bgm-player.jsx` + `src/community/bgm.mjs` — เพลงต้นฉบับ 5 เพลง ลูป 90 วินาทีด้วย Web Audio ใช้ Opus และ FLAC สำรอง เพลงหรี่เมื่อเสียงประกาศทำงาน ต้นฉบับโน้ตอยู่ใน `scripts/render-plaza-bgm.py`.
- `src/components/community/plaza-scanner-briefs.jsx` — สรุปหุ้นไทยและ DR รอบเดียวกับหน้าสแกน ใช้สิทธิ์สมาชิกและการกันอ่านซ้ำชุดเดิม เสียงข่าวและสัญญาณสดมาจาก MonitorProvider.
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
1. **Stripe Coin Top-up Package** (schema `community_coin_wallets` / `community_coin_ledger` is already production-ready — only needs a Stripe Checkout price ID + webhook handler).
2. **Auto-settle 2R Battle Plans:** Cron job to check live prices against open `community_trade_ideas` entries to automatically flip `status='hit_tp'` and trigger the `+100 🪙 + 2 AI credits` bonus.
3. **Clean old Docker images on VPS** (`docker image prune -f`) after confirming `20261129-vps24` runs stably.

## OpenBot team log

- 2026-11-29 14:34 ICT · คำแตงเริ่มตั้งค่าพื้นที่ทำงานร่วมกันของโปรเจกต์และช่องมอบหมายงาน
- 2026-11-29 14:34 ICT · คำแตงตั้งค่าเสร็จ ตรวจแล้วว่าพื้นที่ทำงานของ Nugaom และคำแตงเปิด HANDOFF.md ไฟล์เดียวกัน ทั้งสองมีคำสั่งประจำตัวแล้ว สร้างช่อง Market Signal Workspace โดย Nugaom เป็น Task Owner และส่งงานรอบแรกให้กระจายการตรวจ backlog กับชุดทดสอบในเครื่อง รอผลในช่อง
- 2026-11-29 14:35 ICT · Nugaom (Task Owner) รับงานรอบแรก: อ่าน HANDOFF.md แล้ว กำลังมอบหมายคำแตงรันชุดทดสอบ community/account ในเครื่อง และ Nugaom จะตรวจสถานะ backlog เทียบโค้ดปัจจุบัน โดยเฉพาะงานเติมเหรียญผ่าน Stripe และงานตัดสินผล 2R อัตโนมัติ (เฉพาะตรวจในเครื่อง ไม่ push/deploy/แก้ production)
- 2026-11-29 14:35 · คำแตงเริ่มติดตามการรับงานและการแบ่งงานรอบแรกในช่อง Market Signal Workspace
- 2026-11-29 14:36 ICT · คำแตงรับผิดชอบรันชุดทดสอบ community/account ทุกไฟล์ตามคำสั่ง และชุดเร็วหัวข้อ 5 ที่รวม partner-leads ในเครื่อง
- 2026-11-29 14:36 ICT · คำแตงตรวจในเครื่องเสร็จแล้ว ชุด community/account ครบ 7 ไฟล์ ผ่าน 56 ล้มเหลว 0 ข้าม 0 ชุดเร็วหัวข้อ 5 ผ่าน 22 ล้มเหลว 0 ข้าม 0 (รวม partner-leads ผ่าน 6/6 และเทสต์ซ้ำกับชุดแรก 16 รายการ) รวม 62 เทสต์ไม่ซ้ำ ไม่มีงานค้างจากการทดสอบรอบนี้
- 2026-11-29 14:37 ICT · คำแตงตรวจข้อความในช่องแล้ว Nugaom รับหน้าที่หัวหน้างานและมอบหมายชุดทดสอบให้คำแตง คำแตงรับงานและบันทึกผลทดสอบแล้ว ส่วนการตรวจ Stripe และ 2R อยู่กับ Nugaom
- 2026-11-29 14:38 ICT · Nugaom (Task Owner) ปิดการตรวจ backlog ในเครื่อง · คำแตงทดสอบ community/account และ partner-leads รวม 62 รายการไม่ซ้ำ ผ่าน 62 ล้มเหลว 0 ข้าม 0 · Nugaom ทดสอบ Stripe billing จำลอง ผ่าน 15/15 · รอบนี้แก้เฉพาะบันทึกส่งต่องานจากฝั่ง Nugaom การ push, deploy, ใช้เงินจริง และแก้ production อยู่นอกขอบเขต
- 2026-11-29 14:38 ICT · Stripe เติมเหรียญ · เจ้าของ Nugaom · มีกระเป๋าและบัญชีรายการเหรียญแล้ว แต่ Checkout และ webhook ปัจจุบันรองรับการสมัครสมาชิก ขั้นถัดไปกำหนดแพ็กเกจและ Stripe Price ID สำหรับซื้อครั้งเดียว เพิ่ม Checkout และ webhook ที่ตรวจว่าชำระสำเร็จแล้วลงเหรียญครั้งเดียวต่อรายการชำระ จากนั้นให้คำแตงทดสอบกรณีจ่ายสำเร็จและแจ้งชำระซ้ำในเครื่อง
- 2026-11-29 14:38 ICT · ตัดสินผล 2R อัตโนมัติ · เจ้าของ Nugaom · ส่งแผนและจัดอันดับได้ ผู้เขียนหรือแอดมินเปลี่ยนสถานะได้และสมาชิกกดรับโบนัส +100 เหรียญกับ +2 เครดิต AI ได้เมื่อเข้าเงื่อนไข ยังไม่มีงานตามเวลาที่ตรวจราคาเพื่อเปลี่ยนสถานะ ขั้นถัดไปกำหนดวิธีระบุแผนที่เข้าแข่ง แหล่งราคาตามตลาด และกติกาเมื่อแท่งราคาแตะทั้งเป้ากับจุดตัดขาดทุน แล้วให้คำแตงทดสอบการตัดสินผลและการให้โบนัสซ้ำ

- 2026-11-29 14:40 ICT · Nugaom (Task Owner) เริ่มทำระบบเติมเหรียญผ่าน Stripe และตัดสินผล 2R ตามราคาพร้อมเทสต์ในเครื่อง โดยคงขอบเขตงานในเครื่องและใช้การชำระเงินจำลอง
- 2026-11-29 14:52 ICT · Nugaom (Task Owner) ทำ Stripe เติมเหรียญและตัดสินผล 2R ในเครื่องเสร็จแล้ว · ชุดเต็มผ่าน 681 ล้มเหลว 0 ข้าม 3 (Forex Studio) เมื่อใส่แท่งรายวันในฐานทดสอบ · build ผ่าน · ตรวจหน้า /community และเส้นทางแพ็กเกจพร้อมการปฏิเสธผู้เยี่ยมชมและคำขอข้ามเว็บแล้ว · โครงสร้าง SQLite ในเครื่องอัปเดตถึงรุ่น 27 จากการรันเทสต์
- 2026-11-29 14:52 ICT · Stripe เติมเหรียญ · เจ้าของ Nugaom · เพิ่มแพ็กเกจ 100 เหรียญซื้อครั้งเดียวในร้าน ใช้ราคาเงินบาทจาก Stripe และเพิ่มเหรียญครั้งเดียวหลังยืนยันการชำระทั้งแบบทันทีและแบบรอยืนยัน ทดสอบผลชำระจำลองและเหตุการณ์ซ้ำผ่าน งานค้างคือกำหนดราคาใน STRIPE_PRICE_COMMUNITY_COINS_100 และทดสอบ Stripe Sandbox พร้อมส่ง checkout.session.completed กับ checkout.session.async_payment_succeeded มาที่ /api/billing/webhook
- 2026-11-29 14:52 ICT · ตัดสินผล 2R · เจ้าของ Nugaom · แผนที่ส่งจากฟอร์มศึก 2R หลังเปลี่ยนโค้ดใช้แท่งราคา 15 นาทีหลังส่งแผนภายใน 7 วัน ต้องแตะราคาจุดเข้าก่อน และให้จุดตัดขาดทุนชนะเมื่อแตะทั้งสองระดับในแท่งเดียว ผู้ถึงเป้าได้ 100 เหรียญกับ 2 เครดิต AI สัปดาห์ละครั้งตามเวลาประเทศไทย รันเองได้ด้วย npm run community:2r และตั้ง COMMUNITY_2R_SETTLEMENT_ENABLED=true ให้งาน VPS รันทุก 5 นาที งานค้างคือตรวจความครบของแท่งราคาจาก Settrade สำหรับไทย/DR/TFEX และแหล่งราคาสหรัฐฯ ก่อนเปิดงานตามเวลา โหมดข้อมูลรายวันต้องมีแท่ง 15 นาทีในข้อมูลกลางจึงจะตัดสินได้

- 2026-11-29 16:00 ICT · คำแตงเริ่มทดสอบการตัดสินผลและอันดับศึก 2R ในเครื่อง ตรวจแหล่งข้อมูลแท่งราคาและความพร้อมใช้จริง
- 2026-11-29 16:03 ICT · คำแตงทดสอบในเครื่องเสร็จ ชุด community, account, partner-leads, billing และ market-data ผ่าน 138/138 รวม Stripe เติมเหรียญด้วยข้อมูลจำลอง ลองแผน PTT สมมติย้อนหลังกับแท่ง Settrade จริงผ่านคำสั่งตัดสินในเครื่อง ได้ 100 เหรียญและ 2 เครดิต AI ในฐานทดสอบเพียงครั้งเดียว
- 2026-11-29 16:03 ICT · คำแตงตรวจแหล่งราคา 15 นาที ณ 29 พ.ย. 2569 · PTT 391 แท่ง และ AAPL80 765 แท่งจาก Settrade, S50Z26 408 แท่ง และ GOZ26 1,000 แท่งจาก TFEX Open API, AAPL 1,049 แท่งจาก Yahoo Finance ในเครื่อง ราคาเปิด สูงสุด ต่ำสุด และปิดที่รวมจากแท่ง PTT 23 แท่งวันที่ 27 พ.ย. ตรงกับข้อมูลรายวันของ Settrade และหน้า SET ทั้งสี่ค่า ผลเทียบราคาจากตลาดครอบคลุม PTT หนึ่งวัน การตั้งค่าในเครื่องยังปิดการใช้ Yahoo ในโหมด production
- 2026-11-29 16:03 ICT · คำแตงทดสอบอันดับและข้อมูลตกหล่น · ตารางเรียงรายแผนตามสถานะถึงเป้า ตามด้วยกำลังติดตาม แล้วตามด้วยสถานะอื่น จากนั้นเรียงยอดรีแอ็กชันและเวลาส่งล่าสุด รับชื่อแผน 2R แบบเก่าด้วย · เทสต์จำลองแผนเดียวกันได้ผลตัดขาดทุนเมื่อแท่งครบ และได้ผลถึงเป้าเมื่อเอาแท่งที่แตะจุดตัดขาดทุนออก
- 2026-11-29 16:03 ICT · งานค้างก่อนใช้ตัดสินจริง · ตรวจความครบตามเวลาซื้อขายและวันหยุด ดึงแท่งที่ขาดกลับมาและพักผลขณะยืนยันข้อมูล ใช้ชุดข้อมูลเดียวกันสำหรับกราฟกับตัวตัดสิน และแสดงแท่งที่ใช้ตัดสิน หากต้องการอันดับผู้ทายแม่นให้กำหนดเกณฑ์รายคนจากแผนที่ตัดสินแล้วและจำนวนแผนขั้นต่ำ งานรอบนี้ทดสอบและบันทึกผลในเครื่อง ส่วน Stripe Sandbox ยังรอการตั้งราคาและทดสอบชำระจริงในโหมดทดสอบ
- 2026-11-29 16:24 ICT · คำแตงรับผิดชอบแก้และรีวิวกติกา 2R การตรวจแท่งราคา กราฟหลักฐาน และอันดับความแม่นรายคน จากนั้นทดสอบและปล่อยบน VPS ตามคำขอ
- 2026-11-29 16:49 ICT · คำแตงรีวิว แก้ และปล่อยศึก 2R บน VPS แล้ว ใช้รุ่นล่าสุด vps27 เป็นฐานเพื่อเก็บงานที่ขึ้นระหว่างรอบ ปล่อย 20261129-vps28-2r ขึ้น nugaom.io และตรวจคอนเทนเนอร์ healthy, /api/health, API อันดับ และเปิดแท็บศึก 2R ผ่านเบราว์เซอร์แล้ว
- 2026-11-29 16:49 ICT · ตรวจความครบของแท่ง 15 นาทีตามปฏิทินตลาด SET, DR, TFEX และสหรัฐฯ ก่อนตัดสิน ใช้แท่งหลังส่งแผน ตรวจตอน 07:00 น. ตามรอบกรุงเทพฯ ถ้าขาดแท่งให้รอรอบถัดไป เมื่อครบเวลารอเพิ่ม 7 วันแล้วยังยืนยันไม่ได้ให้ปิดพร้อมสถานะยืนยันผลไม่ได้ แผนล่าสุดเก็บให้ดู 21 วัน กราฟใช้แท่งที่บันทึกตอนตัดสินพร้อมแหล่งราคา เวลา จุดเข้า เป้า และจุดตัดขาดทุน
- 2026-11-29 16:49 ICT · อันดับรายคนประจำสัปดาห์กรุงเทพฯ ใช้สัดส่วนแผนถึงเป้าจากแผนที่ยืนยันผลถึงเป้าหรือตัดขาดทุนแล้ว ต้องครบ 3 สัญลักษณ์ และนับเฉพาะแผนแรกที่ยืนยันผลได้ต่อสัญลักษณ์ แผนเก่าที่ไม่มีหลักฐานไม่นับ เปิดงานตรวจอัตโนมัติและยืนยันฐาน SQLite v28 แล้ว สำรองก่อนปล่อยที่ /opt/nugaom-backups/20261129-vps28-2r-before.sqlite รุ่นย้อนกลับคือ 20261129-vps27
- 2026-11-29 16:49 ICT · เทสต์ทั้งชุดผ่าน 685 ล้มเหลว 0 ข้าม 3 (Forex Studio) ทดสอบ SQLite เปิดพร้อมกัน 8 การเชื่อมต่อผ่าน Docker build ผ่าน ทดสอบบน VPS ด้วยฐานแยก ดึง PTT, AAPL80, S50Z26 และ AAPL ด้วยข้อมูลจริง ส่งแผนทดสอบและเปิดหลักฐานผ่าน API ได้ เบราว์เซอร์ในเครื่องยืนยันส่งแผนและเรนเดอร์กราฟจากหลักฐาน ผู้เยี่ยมชมบน VPS เรียกหลักฐานได้สถานะ 401 ตามสิทธิ์
- 2026-11-29 16:49 ICT · งานค้างติดตามผลรอบผู้ใช้จริง ฐานหลักยังไม่มีแผนแข่งขันตอนตรวจหลังปล่อย ตลาดที่ผู้ให้บริการส่งแท่งไม่ครบยังอาจรอตรวจหรือยืนยันผลไม่ได้ ปฏิทินรองรับปี 2569–2570 และต้องอัปเดตก่อนใช้งานปีถัดไป
- 2026-11-29 16:51 ICT · คำแตงรับผิดชอบตรวจและแก้การเลื่อนมุมมองตามตัวละครเมื่อคลิกเดินบนแผนที่ลานนักเทรด
- 2026-11-29 17:00 ICT · คำแตงแก้แผนที่หลังยืนยันอาการจริงว่าคลิกพื้นแล้วตัวละครเดินแต่มุมมองเดิม ปรับให้แผนที่เลื่อนพร้อมตัวละครและหยุดที่ขอบแผนที่ ลากสำรวจเองได้เมื่อปลดล็อก
- 2026-11-29 17:00 ICT · ตรวจในเบราว์เซอร์แล้วทั้งการคลิกเดินที่ซูม 65% และ 100% การคลิกตอนปลดล็อก การลากโดยตัวละครไม่เดิน และปุ่มลูกศร เทสต์ community/account ผ่าน 63/63 และ Docker build ผ่าน
- 2026-11-29 17:00 ICT · ปล่อย 20261129-vps29-map บน VPS แล้ว คอนเทนเนอร์ healthy และตรวจ /community ด้วยการคลิกพื้นจริง ยืนยันว่าตัวละครเดินและมุมมองตามโดยตำแหน่งหน้าเว็บอยู่เดิม API ศึก 2R ตอบปกติ รุ่นย้อนกลับ 20261129-vps28-2r ไม่มีงานค้างสำหรับอาการนี้
- 2026-11-29 17:03 ICT · คำแตงรับผิดชอบปรับเพลงประจำลานเป็นเพลงต้นฉบับ 5 เพลง ความยาวประมาณ 90 วินาที ตรวจรอยต่อลูปและตัวเล่นเดิม
- 2026-11-29 17:11 ICT · คำแตงเพิ่มงานให้หน้าลานรับเสียงประกาศจากระบบเดียวกับหน้าสแกน และหรี่ BGM ชั่วคราวระหว่างพูด
- 2026-11-29 17:23 ICT · คำแตงปล่อย 20261129-vps30-plaza-audio บน VPS แล้ว คอนเทนเนอร์ healthy ตรวจ HTTPS /community, /api/health, สองฟอร์แมตเพลง, /api/tts และ API ศึก 2R ผ่าน เทียบไฟล์ที่ปล่อยกับโฟลเดอร์หลักบน VPS แล้วตรงกัน รุ่นย้อนกลับคือ 20261129-vps29-map
- 2026-11-29 17:23 ICT · เพลงต้นฉบับ 5 เพลง ลูปที่ถอดรหัสแล้ว 90 วินาทีทุกเพลง ตรวจระดับสัญญาณรอยต่อและไม่มีช่วงเงียบ Chrome บน VPS เปิดเสียงสดในครั้งแรกและเปิดเพลงด้วยตัวเล่นแบบวนได้ ตรวจ FLAC สำรองในเบราว์เซอร์ท้องถิ่น เครื่องเรนเดอร์ใช้ FluidSynth กับ GeneralUser GS ของ S. Christian Collins (https://schristiancollins.com/generaluser/) ไม่ต้องติดตั้งในแอป
- 2026-11-29 17:23 ICT · เทสต์ community, monitor, auto-pick speech และ account ผ่าน 132/132 ฉีดข่าวทดสอบผ่านรอบดึงข่าวจริงของหน้าลานในเครื่อง ยืนยันว่าเกิดคำขอเสียงพูดและ BGM หรี่เหลือ 22% แล้วกลับระดับเดิม งานค้างติดตามประกาศตามเวลาตลาดจริงในวันทำการ
- 2026-11-29 17:28 ICT · คำแตงรับช่วงตรวจหน้าใช้งานจริงและไฟล์เพลงหลังปล่อย เพื่อยืนยันสถานะล่าสุดก่อนส่งมอบ
- 2026-11-29 17:28 ICT · คำแตงตรวจซ้ำหลังปล่อย หน้า /community และ /api/health ตอบ 200 ดาวน์โหลดเพลงทั้ง 5 เพลงจากโดเมนจริงครบทั้ง OGG และ FLAC และตรวจ SHA-256 ตรงกับต้นฉบับครบ 10 ไฟล์ งานค้างคือยืนยันประกาศตามเวลาตลาดจริงในวันทำการ
- 2026-11-29 17:39 ICT · คำแตงรับผิดชอบตรวจและแก้การคลิกเดินในลานเมื่อมีตัวละคร 100 คน พร้อมตรวจว่ายังเลือกผู้เล่นได้
- 2026-11-29 17:45 ICT · คำแตงปล่อย 20261129-vps31-crowd-walk โหมดเดินคลิกผ่านตัวละครได้ ส่วนโหมดเลือกคนเปิดโปรไฟล์ ทดสอบบนหน้าจอเดสก์ท็อปและขนาดมือถือในเครื่อง แล้วลองเดินผ่านฝูงชนและเปิดโปรไฟล์บนเว็บจริงด้วยโหมดจำลอง 100 คน เทสต์ community/account ผ่าน 65/65 คอนเทนเนอร์ healthy และ /api/health ตอบ 200 รุ่นย้อนกลับ 20261129-vps30-plaza-audio ไม่มีงานค้างสำหรับอาการนี้
- 2026-11-29 17:52 ICT · คำแตงรับงานเพิ่มหมวก ของถือและกล่องสุ่ม ตรวจบั๊ก รีวิว ทดสอบและปล่อยบน VPS
- 2026-11-29 22:36 ICT · คำแตงปล่อย 20261129-vps32-plaza-gear แล้ว VPS healthy ฐาน v29 เพิ่มเฉพาะตารางคลังอุปกรณ์ สำรองก่อนปล่อย /opt/nugaom-backups/20261129-vps32-plaza-gear-before.sqlite รุ่นย้อนกลับ 20261129-vps31-crowd-walk
- เพิ่มหมวก 8 ของถือ 8 สวมพร้อมกันได้ ตู้เสื้อผ้า ร้าน และปุ่มบนลานใช้คลังเดียวกัน แลกตรง 30/80/160/320 เหรียญ กล่อง 45 เหรียญ อัตราแรก 60/27/10/3% แสดงอัตราตามของที่เหลือ ได้ชิ้นใหม่เสมอ ป้องกันการหักซ้ำด้วยรหัสคำขอและธุรกรรมเดียวกับการให้ของ
- ตรวจบัญชีและเหรียญจำลองผ่านหน้าเว็บจริงของแอปในเครื่อง แลกหมวก 30 เปิดกล่อง 45 ยอดจาก 500 เหลือ 425 สวมหมวกกับของถือและรีโหลดแล้วอยู่ครบ ทดสอบคำขอพร้อมกัน การกดซ้ำ ของครบ และเหรียญไม่พอ เทสต์เต็ม 689 ผ่าน 0 ล้มเหลว ข้าม 3 Forex Studio ใช้เฉพาะแท่งรายวันเติมฐานทดสอบสำหรับชุด backtest
- ตรวจโหมดเดินจำลอง 100 คน คลิกคนที่เปิดห้องแล้วเห็นคำถาม คลิกอุปกรณ์คนทั่วไปแล้วเดินได้ แก้ห้องที่อ่านไม่สำเร็จเคยขึ้นว่าปิดแล้ว และการแสดงตัวละครซ้ำระหว่างรายชื่อในลานกับคนที่เปิดห้อง
- ยืนยันบน nugaom.io หน้า /community และ /api/health ตอบ 200 ไฟล์ภาพ 16 ชิ้น 22,519 ไบต์ตรงกับต้นฉบับทั้งหมด เปิดพรีวิวสองช่องและลานจำลอง 100 คนบนเว็บจริง ตรวจธุรกรรมในอิมเมจ VPS ด้วยฐานแยก ไม่มีการใช้เหรียญของสมาชิกจริง งานค้างเฉพาะวัดประสิทธิภาพบนมือถือสเปกต่ำจริงหากจะขยายจำนวนผู้เล่น
2026-11-29 22:42 +07 · คำแตงเริ่มเปลี่ยนเพลงลานเป็นไฟล์แนบ 5 เพลง เพิ่มโหมดเพลงเดียวและสุ่มต่อเนื่อง ทดสอบและขึ้น VPS

- Nugaom เริ่มงานเพิ่มของสวมใส่สามัญ ปรับโอกาสกล่องแบบไม่ซ้ำและแสงตามความหายาก พร้อมตรวจผลในเครื่อง
- Nugaom จบงานในเครื่อง เพิ่มของสามัญใหม่ 16 ชิ้น รวมสามัญ 20 (หมวก 10 ของถือ 10) ของทุกระดับ 32 ชิ้น โอกาสเมื่อคลังว่าง 88.24/7.94/2.94/0.88% เพิ่มแสงบนของที่สวม ไทล์และภาพรางวัลตามระดับ ตรวจในเบราว์เซอร์ว่าภาพโหลดครบ 32 และมงกุฎตำนานมีแสงขณะสวมคู่กับสมุดสามัญ เทสต์ community/account ผ่าน 69/69 รวมเปิดกล่องจนสะสมครบโดยไม่ซ้ำและกดซ้ำไม่หักเพิ่ม ยังไม่ได้ปล่อยการเปลี่ยนแปลงนี้บนเว็บจริง

- 2026-11-29 22:48 ICT คำแตงปล่อยเพลงลานใหม่ 5 เพลงจาก WAV ของผู้ใช้เป็น MP3 ความยาวเต็ม เปิดให้เลือกวนเพลงเดียวหรือสุ่มครบห้าเพลงก่อนเริ่มรอบใหม่ VPS healthy รุ่น 20261129-vps33-plaza-music รุ่นย้อนกลับ 20261129-vps32-plaza-gear ตรวจเว็บจริงไฟล์ใหม่ตรงกัน 5/5 URL เก่าตอบ 404 ครบ 14 ไฟล์ หน้า community และ health ตอบ 200 ทดสอบในเบราว์เซอร์จริงแบบเร่งเวลา ยืนยันการวน สลับโหมด สุ่มข้ามรอบ พักและจำเพลงกับโหมดหลังรีเฟรช เทสต์ตัวเล่นกับเสียงประกาศผ่าน 12/12 ไม่มีงานค้างสำหรับเพลงรอบนี้
- 2026-11-29 22:49 +07 · Nugaom เริ่มตรวจข้อผิดพลาดที่รายงานบนลานและทดสอบระบบของสวมใส่
- 2026-11-29 22:54 +07 · Nugaom ตรวจซ้ำในพรีวิว พบ 403 ตอนลองชุดจาก APP_ORIGIN คนละพอร์ต และ 403 จากหน้าแขกขอแผนเทรดสมาชิก ใช้พอร์ตตรงกับ origin และบันทึกวิธีใน README เพิ่มการถามสิทธิ์ก่อนดึงแผน กรองชุดที่เก็บในเบราว์เซอร์ก่อนคืนค่า ตรวจในเบราว์เซอร์ว่าลองหมวกลงลานแล้ว presence และการเช็กสิทธิ์ตอบ 200 แขกไม่ดึงแผน ทดสอบแขก สมาชิกไม่มีสิทธิ์ และสมาชิกทดลองผ่าน รวมเทสต์ community/monitor/account ผ่าน 128/128 ยังไม่มีภาพหรือข้อความสำหรับยืนยันคู่ error ของผู้ใช้ ยังไม่ได้ปล่อยบนเว็บจริง
- 2026-11-29 22:56 +07 · คำแตงตรวจ fail และแก้ป้ายบังตัวละครตามระดับซูม พร้อมทดสอบและปล่อย
- 2026-11-29 22:57 +07 · Nugaom รับผิดชอบปล่อยของสวมใส่ 32 ชิ้นและแก้ 403 ขึ้น VPS ตรวจเว็บจริง พร้อม commit/push
- 2026-11-30 07:35 +07 · คำแตงตรวจต่อจากรุ่นล่าสุดและจะวางการแก้ซูมต่อยอดรุ่น 32 ชิ้น ก่อนสลับตรวจรุ่นเดิมซ้ำ
- 2026-11-30 07:35 +07 · Nugaom ดำเนินการปล่อยตามคำยืนยันของผู้ใช้ ตรวจรุ่น VPS อีกครั้งก่อนสลับ โดยรักษางานซูมลาน
- 2026-11-30 07:36 +07 · คำแตงตรวจภายในอิมเมจ 20261129-gear32-access ณ เวลานี้พบซูมแบบใหม่และตัวละครชั้น 150 แล้ว หากอิมเมจนี้ถูกใช้จริงจะตรวจบนเว็บโดยไม่สลับรุ่นซ้ำ
- 2026-11-30 07:39 +07 · คำแตงตรวจเว็บจริง รุ่น 20261130-plaza-zoom-gear32 healthy ก่อนแก้ป้ายชื่อกว้าง 148px ทุกระดับ หลังแก้ทดสอบฝูงชนจำลอง 100 คน ป้ายชื่อกว้าง 59/96/148px ตามซูม 40/65/100 และจุดที่ตัวละครทับป้ายม้านั่งคลิกถึงตัวเองครบสามระดับ เปิดตู้เสื้อผ้าได้ หน้าแขกเรียกเฉพาะ view=access ได้ 200 และไม่มีคำขอแผนสมาชิกในรอบที่ตรวจ ชุดทดสอบที่ตรวจซ้ำบนอิมเมจด้วยฐานชั่วคราวและโหมด test ผ่าน 19/19 ไม่มีงานค้างจากเคสนี้

- 2026-11-30 07:40 ICT · Nugaom ปล่อยรุ่นรวม `20261130-plaza-zoom-gear32` บน VPS แล้ว ฐานโค้ดรุ่นเดิม `8361b0c` ของสวมใส่และแก้การคืนชุดกับการเรียกแผนสมาชิก `f37a1dc` รวมซูม `15dc352` ผลักโค้ดขึ้น origin/fix/cloudflare-login-demo-scanner-ai และตรวจปลายทางแล้ว รุ่นย้อนกลับ `20261129-vps33-plaza-music` ใช้ install.sh ใน /opt/nugaom-workspace
- ตรวจอิมเมจเทียบกับไฟล์ src/public/scripts/migrations ตรงกัน 1,214 ไฟล์ ทดสอบ community/monitor/account ในอิมเมจด้วยฐานชั่วคราวและ NODE_ENV=test ผ่าน 128/128 (รอบแรกที่ใช้ค่า production มี 4 กรณี 2R ที่ไม่มีสิทธิ์ข้อมูลจำลอง) ตรวจ preflight ฐานข้อมูลและคอนเทนเนอร์ healthy
- ตรวจ HTTPS /community และ /api/health ตอบ 200 ภาพอุปกรณ์ตรงต้นฉบับครบ 32/32 ลองหมวกตำนานคู่กับของถือสามัญในตู้บนเว็บจริง เห็นแสงตามระดับ หมวกและของถือมีอย่างละ 16 ชิ้น เป็นสามัญอย่างละ 10 ชิ้น โอกาสกล่องแรก 88.24/7.94/2.94/0.88% ซูม 40/65/100% ทำงาน หน้าแขกตรวจสิทธิ์ได้ 200 และไม่ดึงข้อมูลแผนสมาชิก ธุรกรรมเปิดกล่องทดสอบด้วยฐานแยก ไม่มีการใช้เหรียญสมาชิกจริง งานค้างเฉพาะเทียบกับข้อความ “2 errors” เดิมหากผู้ใช้ส่งภาพมา
- 2026-11-30 07:46 +07 · คำแตงเริ่มเพิ่มซูมด้วยท่าทาง โหมดเต็มจอ และปรับคอมมูในหน้าแรก
- 2026-11-30 07:59 ICT · คำแตงรับช่วงตรวจคลิปที่สั่งแล้ว ทดสอบแผนที่และหน้าแรก และเผยแพร่รุ่นที่ตรวจผ่าน
- 08:01 ICT · คำแตงเพิ่มงานตามภาพมือถือ พับแชต อีโมต ป้ายและแถบเครื่องมือ ให้ลากบนแผนที่ด้วยนิ้วเดียว
- 08:04 ICT · คำแตงรับเพิ่มประกาศวิ่งพร้อมเสียง GM ฟรี สมาชิก 2 เหรียญ ทดสอบหักเหรียญซ้ำและย่อป้าย GM
- 2026-11-30 08:17 ICT · คำแตงเผยแพร่ 20261130-plaza-broadcast บน VPS แล้ว ระบบ healthy รุ่นก่อน 20261130-plaza-zoom-gear32 มีสำเนา SQLite ก่อนเพิ่มตารางประกาศ ตรวจ HTTPS หน้าแรก ลาน health และคลิป Magnific ตรงกับต้นฉบับ หน้าแรกแสดงคอมมูก่อนส่วนสแกน/2R กลางคืนเล่นคลิป Hailuo ผ่าน Magnific API 5.875 วินาที กลางวันเป็นภาพแบบโต้ตอบ
- มือถือพับชื่อ ฟองคำพูด แชต อีโมต แผนที่ย่อ และเครื่องมือลาน เปิดทีละรายการได้ เอาป้ายวิธีเดินออก ชื่อ NPC เป็น GM หนุ่ย ตรวจหน้าเว็บจริงในเบราว์เซอร์จำลองมือถือ 390×844 เข้า/ออกเต็มจอ ลากกล้อง 80×60 โดยไม่เดิน ซูมด้วยเหตุการณ์สัมผัสสองนิ้วจาก 0.65 เป็น 1.30 และซูมออกด้วยล้อเมาส์ ยังไม่ได้ลอง iPhone เครื่องจริง
- ประกาศข้อความวิ่งทั่วลาน มีเสียงสั้นตามการตั้งค่าเสียงสด ใช้บัญชี GM ฟรี สมาชิกจ่าย 2 เหรียญต่อข้อความ ในฐานแยกทดสอบผ่าน HTTP ทั้งอนุญาต GM สมาชิก เหรียญไม่พอและส่งซ้ำ ตรวจเบราว์เซอร์เห็นข้อความสมาชิกและ GM พร้อม Web Audio ทำงาน ชุด community/monitor ผ่าน 122/122 ไม่มีการส่งประกาศทดสอบหรือหักเหรียญสมาชิกบนเว็บจริง
- 2026-11-30 08:26 +0700 · คำแตงตรวจและแก้ชื่อเล่น ฉายา และแสงชื่อของ GM ให้แสดงตามที่เจ้าตัวแต่งไว้
- 2026-11-30 09:03 +0700 · คำแตงปล่อย 20261130-plaza-gm-look ขึ้น VPS แล้ว ระบบ healthy ลานและ health ตอบ 200 ตรวจ HTML/CSS บนเว็บจริงพบชื่อ GM พร้อมแสงสีทอง ในฐานทดสอบ GM สองบัญชีเปลี่ยนนามแฝงและฉายาแยกกันได้ รวมผู้เล่นทั่วไปและห้องบนหัว ทดสอบผ่านตู้เสื้อผ้า บันทึก รีเฟรช และเปิดดูจากฝั่งผู้เยี่ยมชม เห็น GM มะลิ กับฉายานักแม่นเป้า 2R ตรงกัน ห้องสนทนาใช้รูปตัวละครและชื่อที่บันทึก ชุด community ในเครื่องผ่าน 63/63 ชุดลานบนอิมเมจที่ปล่อยผ่าน 9/9 ไม่ได้แก้บัญชี GM ของผู้ใช้จริง ไม่มีงานค้างในขอบเขตนี้
- 2026-11-30 09:17:20 +0700 · คำแตงรับตรวจประกาศวิ่ง แชตโค้ช ทางไปทำกิจกรรมกลับมารับเหรียญและปล่อยรวมสิทธิ์ GM
- 2026-11-30 09:17 +07 · Nugaom รับผิดชอบสิทธิ์การสวมใส่ GM สูงสุด/GM ทั่วไป ตรวจ API ตู้เสื้อผ้าและชุดที่เคยบันทึก ทดสอบฐานแยก
- 2026-11-30 13:26 +07 · Nugaom ตรวจโค้ดสิทธิ์ GM รอบส่งต่อหลังรวมงานลานล่าสุด
- 2026-11-30 13:27 ICT · Nugaom ส่งมอบสิทธิ์แต่งตัวในโค้ดท้องถิ่น GM สูงสุดสวมหมวก/ของถือครบ 32 ชิ้น ทุกชุดและสัตว์เลี้ยงได้ฟรี GM โบรกเกอร์ ทีมชุมชน และพาร์ทเนอร์สวมได้เฉพาะหมวก/ของถือสามัญ 20 ชิ้น ชุดนักเดินทาง และแมวหรือไม่พาสัตว์เลี้ยง แม้มีของหายากอยู่ในคลัง คงชื่อ ฉายาและอาชีพตามกฎเดิม ผู้เล่นปกติยังต้องผ่านการปลดล็อกจริง
- ตรวจบันทึกและอ่านชุดเดิมผ่านลาน ตู้ และข้อมูลรูปตัวละครโดยอิงบทบาทจากเซิร์ฟเวอร์ ไม่แก้คลังย้อนหลัง ทดสอบฐานแยกด้วย NODE_ENV=test และ DATABASE_PATH ชั่วคราว รัน node --test --test-concurrency=2 src/community/*.test.mjs src/components/account/account-render.test.mjs ผ่าน 71/71 ตรวจการเรนเดอร์ตู้ทั้ง GM 4 บทบาทและสมาชิกปกติผ่าน งานค้างให้คำแตงนำขึ้น VPS พร้อมงานประกาศ โค้ช และกิจกรรม
- คำแตงปล่อย 20261130-plaza-quests ขึ้น VPS ต่อจากรุ่น plaza-gm-look แล้ว ระบบ healthy, HTTPS /community และ /api/health ตอบ 200 และสิทธิ์แหล่งราคา 2R ของไทยเปิดตามค่า production
- ประกาศวิ่ง 2 รอบ ไม่เกิน 48 px/s ขั้นต่ำรอบละ 14 วินาที มีเสียงครั้งเดียว โหมดลดการเคลื่อนไหวแสดงข้อความนิ่ง ทดสอบเบราว์เซอร์ในฐานแยกได้ 39 วินาที/รอบและหักรวม 2 เหรียญ
- ปุ่มคุยกับโค้ชเปิดห้องส่วนตัวและเลื่อนมาที่ห้อง แม้สมาชิกไม่มีสิทธิ์ในซุ้มสาธารณะก็เปิดเรื่องและตอบกลับได้ ตรวจผ่านบัญชีจำลอง ภารกิจโหวตและคุยเปิดตรงกิจกรรม มีปุ่มย้อนมาเลือกรับรางวัลของแถวนั้น ทดสอบรับ 10 และ 15 เหรียญจริงในฐานแยก ตรวจวันกรุงเทพฯ และรับซ้ำแล้วไม่เพิ่มยอด ศึก 2R ลิงก์ตรงแบบฟอร์มและย้อนกลับหลังส่ง
- ยืนยัน GM สูงสุดสวมของทุกระดับและ GM ทั่วไปสวมหมวก/ของถือสามัญ ชุดเริ่มต้นและแมว ตรวจสิทธิ์ตอนบันทึกและอ่านชุดเดิม ตู้เสื้อผ้าใช้กติกาเดียวกัน คงชื่อ ฉายา และอาชีพ ชุดทดสอบ community ผ่าน 64/64 บนอิมเมจรันชุด 13/13 ด้วยค่า test ของฐานจำลอง ตรวจหน้าเว็บจริงที่ 390×844 เปิดแชตและเช็กอินถึงแถวรางวัลของแขก ไม่มีธุรกรรมประกาศ/แชต/เหรียญกับบัญชีสมาชิกจริงหรือทดสอบบนมือถือเครื่องจริง

- 2026-11-30 15:56 ICT · คำแตงเริ่มตรวจแผนสแกนไม่เข้า Telegram ทบทวนหน้ามือถือและแท็บเล็ต/ข้อความสิทธิ์ LINE–VIP และประเมินทางเข้า LINE MINI App

- 2026-11-30 16:17 ICT · คำแตงปล่อยรุ่น `20261130-line-mobile` แล้ว ตรวจ health 200 และ Docker healthy รุ่นย้อนกลับ `20261130-plaza-quests` งานรอบนี้ยังไม่ commit/push
- Telegram: cron เรียกสคริปต์ที่หายจาก VPS ย้ายสคริปต์และตารางเวลาเข้าที่ `deploy/web-vps` และติดตั้งเสร็จ รอบเดิม 09:30 / 13:30 / 17:30 วันจันทร์–ศุกร์ เวลาไทย ทดสอบกับ VPS จริงแบบไม่โพสต์ เตรียมส่งได้ตลาดละ 5 แผน ทั้งหุ้นไทย DR และ US บอตเป็นแอดมินปลายทาง งานค้างคือยืนยันโพสต์จริงรอบ 17:30
- UX: แยกข้อความ LINE สิทธิ์สมาชิก PRO VIP และทีมงานออกจากสถานะข้อมูลไม่พร้อม แก้ข้อความ Backtest/Daytrade ลดการเรียกข้อมูลที่แขกไม่มีสิทธิ์ และแยกโควตาข้อมูลสแกนของแขกตาม IP จาก Cloudflare เก็บหน้าที่เลือกกับสัญลักษณ์เมื่อเข้า LINE หรือเริ่มทดลองผ่านลิงก์จากหน้าสิทธิ์ ย้ายแบบฟอร์มพอร์ตเดิมและเปิดพอร์ตใหม่ไว้เหนือพอร์ตจำลอง เอาคอมมูขึ้นแถบมือถือ
- ตรวจเว็บจริง 23 เส้นทางที่ 390×844 และ 820×1180 ไม่มีล้นแนวนอนหลังลองซ้ำ ทดสอบแบบฟอร์มทั้งสองทางโดยไม่ส่งข้อมูล ตรวจ OAuth ไป LINE และคืนปลายทางเมื่อยกเลิก BASIC ไม่เข้า US/Backtest US และบัญชีหมดอายุไม่เข้า TFEX ในฐานจำลอง เทสต์ผ่าน 696 ล้มเหลว 0 ข้าม 3 Forex Studio และ build ผ่าน ยังไม่ได้ลอง LINE จนจบบนมือถือจริง ไม่พบพอร์ตโค้ชสาธารณะให้ทดสอบหน้ารายคน
- LINE Login และ LIFF เปิดตั้งค่าอยู่ เปิดให้เริ่มทดลองใช้ฟรี 7 วัน ส่วน Stripe ยังเป็น test ทั้ง BASIC และ PRO VIP หน้าแพ็กเกจแสดงข้อความว่าทดสอบอยู่ ไม่มีรับเงินจริง
- แนวทาง LINE: ทดลอง LIFF เดิมจากริชเมนู LINE OA เปิดหน้าตัวอย่างเช็กหุ้น ก่อนชวนสมัครเมื่อบันทึกหุ้นหรือดูแผนเต็ม เปิดพอร์ตภายหลัง หากทำ LINE MINI App ไทยให้ขออนุมัติและสร้างช่องใหม่ใน provider เดิมของ LINE Login เพื่อต่อบัญชีเดิม ตรวจนโยบายชำระและประเภทบริการก่อนเปิดขาย VIP ผ่าน Mini App ยังไม่ได้แก้ OA หรือเปิด Mini App

- 2026-11-30 16:28 ICT · คำแตงเริ่มรวมไฟล์ในเครื่องที่เกี่ยวกับรุ่น VPS ตรวจโค้ดและไฟล์ตั้งค่า ก่อน commit/push และบันทึกผลส่งต่อ

### ส่งต่อโค้ดและไฟล์ในเครื่อง · 30 พ.ย. 2026

- คำแตง push โค้ดขึ้นสาขา `fix/cloudflare-login-demo-scanner-ai` และตรวจปลายทางแล้วที่ `a0afc09` รวม 69 ไฟล์โค้ด ไฟล์ประกอบและไฟล์ตั้งค่าตัวอย่าง ครอบคลุมลานนักเทรด สิทธิ์ GM ประกาศและกิจกรรม คลิปหน้าแรก ป้ายสิทธิ์ LINE/VIP บนมือถือ และตารางส่ง Telegram
- เทียบ SHA-256 ของไฟล์โค้ด ทรัพยากร และไฟล์ deploy ที่เปลี่ยนกับ VPS รุ่น `20261130-line-mobile` ตรง 66/66 และคอนเทนเนอร์ healthy เทสต์รอบนี้ผ่าน 696 ล้มเหลว 0 ข้าม 3 ไม่ได้ปล่อยรุ่นใหม่ในรอบ Git
- สำหรับรันในเครื่อง ให้ใช้ `.env.example` เป็นแม่แบบสร้าง `.env.local` ใส่ค่าจากที่เก็บข้อมูลลับของทีม ตั้ง `APP_ORIGIN=http://127.0.0.1:3099` สำหรับทดสอบคำขอเขียน แล้วรัน `npm ci` และ `npm run dev -- --hostname 127.0.0.1 --port 3099` ค่าจริงใน `.env.local` ฐานข้อมูลใน `data/` การตั้งค่าใน `conf/` และไฟล์ที่สร้างตอน build ไม่อยู่ใน Git
- งานค้างที่ตรวจ ณ เวลาส่งต่อคือยืนยัน Telegram รอบ 17:30 น. ซึ่งตรวจผลเสร็จแล้วตามบันทึกด้านล่าง ส่วน Stripe ยังเป็นโหมดทดสอบ และ LINE MINI App ยังไม่ได้เปิด

- 2026-11-30 16:37 ICT · เริ่มตรวจตารางงานและติดตามผลส่งแผนสแกน Telegram รอบ 17:30 น. สำหรับหุ้นไทย DR และ US จากบันทึกบน VPS
- 2026-11-30 20:22 ICT · ยืนยัน Telegram รอบ 17:30 น. จากรุ่น `20261130-line-mobile` แล้ว cron เริ่มครั้งเดียวเวลา 17:30:01 น. และ `/var/log/nugaom-daily-scan.log` บันทึก `SENT` ครบหุ้นไทย DR และ US เวลา 17:30:43 น. ตลาดละ 5 แผน รวม 15 แผน ตรวจ `telegram_delivery_log` แบบอ่านอย่างเดียว พบ 3 รายการจาก `system-cron` สถานะ `SENT` พร้อมเลขข้อความจาก Telegram ครบทุกรายการ
- ไฟล์ cron และสคริปต์บน VPS ตรงกับไฟล์ในสาขาทั้งสองไฟล์ เทสต์ API สแกนและการส่ง Telegram ในเครื่องผ่าน 6/6 ผลรอบจริงมาจาก cron ตามตาราง

- 2026-11-30 22:32 ICT · เริ่มวัดเส้นทางลูกค้าใหม่บนมือถือจากหน้าแรกถึงผลสแกนและการเข้า LINE เพื่อเทียบก่อนและหลังปรับหน้าเว็บ
- 2026-11-30 22:42 ICT · ปรับหน้าแรกบนมือถือในสาขานี้ ให้เลือกหุ้นไทย DR หรือหุ้นสหรัฐฯ และอ่านตัวอย่างสาธารณะจากระบบสแกนก่อนเข้าสู่ระบบ แสดงวันที่และความสดของข้อมูล ปุ่มเข้าหน้าสแกนเปิดตรงตลาดที่เลือก ส่วนปุ่ม LINE อธิบายการใช้โปรไฟล์เพื่อเก็บหุ้นโปรด การดูตัวอย่างในเบราว์เซอร์ LINE ปกติไม่สร้างเซสชันจนกดเข้าใช้
- วัดที่ 390×844 บนเว็บจริงก่อนปรับ จากหน้าแรกกดหุ้นไทย 1 ครั้ง ตารางอยู่ที่ 4,569 px จากขอบบนของหน้าหุ้นไทย ปุ่ม LINE เดิมผ่านหน้าบัญชีรวม 2 ครั้งก่อนถึงผู้ให้บริการ ในรุ่นใหม่ที่ build ในเครื่อง ตัวอย่างหุ้นไทยอยู่ที่ 283 px บนหน้าแรก (0 แตะ 0 เลื่อน) ปุ่มเริ่ม LINE เมื่อเปิดใช้งานอยู่ที่ 513 px (1 แตะ) และกดดูหน้าสแกนไทยแล้วพบหุ้นตัวเดียวกันในตารางที่ 254 px ของจอ
- ตรวจ Chrome ขนาด 320×568, 390×844, 768×1024 และเดสก์ท็อป 1280×800 ทดสอบสลับตลาดเร็ว โหลดใหม่เมื่อข้อมูลขัดข้อง และเข้า/ยกเลิก LINE ด้วยสถานะจำลอง ผ่านเทสต์ที่เกี่ยวข้อง 37/37 และ production build ผ่าน โค้ดอยู่ในเครื่อง รุ่นเว็บจริงยังเป็น `20261130-line-mobile` งานยืนยันกับผู้ใช้จริงคือทดสอบบนมือถือผ่าน LINE และวัดอัตราเข้าใช้ต่อหลังเผยแพร่
- 23:07 ICT · ตรวจรุ่น build สุดท้ายที่ 390×844 กดหุ้นไทยจากการ์ด เมนู หรือแถบล่าง 1 ครั้ง เห็นหุ้นตัวเดียวกับหน้าแรกที่ตำแหน่ง 254 px ของจอทั้งสามทาง ชุดทดสอบเต็มด้วยฐานแยกผ่าน 697 ล้มเหลว 0 ข้าม 3

- 2026-11-30 ICT · เริ่มไล่ทางเดินจากหน้าตลาดถึงกราฟบนมือถือ พร้อมตรวจแหล่งราคาและเส้นทางข้อมูลรายวันของลูกค้า
- 2026-12-01 07:41 ICT · กราฟลูกค้าไทย DR และ US เปิดที่ 15 นาที แชร์คำขอรายหลักทรัพย์ต่อรอบและเก็บ snapshot ฝั่งเซิร์ฟเวอร์ ลูกค้าที่มีสิทธิ์เห็นเฉพาะแท่งปิดที่หน่วงอย่างน้อย 15 นาทีตามเวลาของข้อมูลจริง กราฟที่เปิดอยู่ตรวจอีกครั้งทุกต้นรอบ +45 วินาทีและเมื่อกลับจากแท็บเบื้องหลัง รอบคัดหุ้น EOD ยังใช้ข้อมูลรายวัน
- ทดสอบกับบัญชีสมาชิกจำลอง ฐาน SQLite แยก และโหมดข้อมูลกลางรายวัน โดยใช้ Settrade จริง กราฟ PTT ปิดแท่งที่ 37.90 บาท (30 พ.ย. 16:45 น.) และ AAPL80 ที่ 12.10 บาท (1 ธ.ค. 03:00 น.) ตามเวลาไทย ฝั่ง US ทดสอบ AAPL แล้ว FMP historical-chart/15min ตอบ 402 และการเผยแพร่ Yahoo intraday ปิดอยู่ จึงแจ้งข้อมูลไม่พร้อมและให้เปิดรายวันได้ใน 1 แตะ ต้องยืนยันแพ็กเกจและสิทธิ์แสดงราคาสหรัฐฯ ก่อนปล่อยให้ลูกค้า
- ตรวจทางเข้าหน้าหลัก 12 จุด และกดครบ 8 มุมมองต่อหน้าตลาดไทย DR US รวม 24 จุด เมนูสแกน เรดาร์ และกราฟกดตรง เมนูรองอยู่ใน “เครื่องมืออื่น” ที่จอ 390 × 844 พิกเซล เมนูไทย 508 → 166, DR 593 → 166, US 409 → 154 พิกเซล ตรวจหน้าจอ 320, 390, 1024 พิกเซลครบสามตลาด กราฟแสดงราคากับเวลาปิดเหนือแท่งเทียน เครื่องมือเพิ่มเติมอยู่ใต้กราฟ
- ทดสอบข้ามรอบอัตโนมัติด้วยนาฬิกาเบราว์เซอร์จำลอง ราคาและเวลาปิดเปลี่ยนตามแท่งใหม่ แขกเรียกกราฟเต็มได้ 403 ชุดทดสอบผ่าน 701 ล้มเหลว 0 ข้าม 3 และ production build ผ่าน งานรุ่นนี้อยู่ในเครื่อง ยังไม่ปล่อย VPS

- 2026-12-01 ICT · เริ่มปรับเมนูมือถือบนหน้าตลาด ให้เส้นทางดูผลคัดหุ้นชัดเจนและลดปุ่มซ้ำระหว่างแถบบนกับแถบล่าง
- 2026-12-01 08:00 ICT · ปรับมือถือหน้าหุ้นไทย DR และ US ให้ผลสแกนขึ้นช่องแรกของแถบล่าง ตามด้วยกราฟราคา หุ้นโปรด บัญชี และเครื่องมือ หน้า TFEX ใช้ปุ่มสัญญา แถบบนใช้เลือกตลาดและค้นหาชื่อย่อ ผลงานย้อนหลัง แผนเฝ้าตลาด และตัวตั้งเงื่อนไขสแกนอยู่ในเครื่องมือ เมนูตลาดบนเดสก์ท็อปยังใช้การจัดวางเดิม
- ตารางหุ้นไทยขึ้นก่อนส่วนวิเคราะห์ ตัวกรองอยู่ในแผงพับ ผล DR คัดเด่นและผลทั้งหมดสลับจากชุดปุ่มเดียว แก้ปุ่มผลทั้งหมดเดิมที่เรียกตัวตั้งค่าที่ไม่มีอยู่
- ตรวจรุ่น build ใน Chrome ด้วยฐานทดสอบ หน้าไทย DR US กดผลสแกน กราฟ หุ้นโปรด เครื่องมือ และตั้งเงื่อนไขได้ เปิดซ้ำจาก URL แล้วคงมุมมอง ตรวจสลับไทย → DR → TFEX และ back/forward ที่จอ 390×844 ตารางหุ้นไทยอยู่ที่ 158 px หลังแตะผลสแกน ตรวจจอ 320, 768 และ 1024 พิกเซลไม่ล้น แขกเข้าตัวอย่างและเห็นปุ่ม LINE ข้อผิดพลาด JavaScript จากหน้าเว็บ 0 พรีวิวในเครื่องพอร์ต 3117
- production build ผ่าน ชุดทดสอบเต็มผ่าน 701 ล้มเหลว 0 ข้าม 3 และเทสต์เรนเดอร์รอบแก้สุดท้ายผ่าน 17/17 งานรอบเมนูอยู่ในสาขาเครื่อง

- 2026-12-01 08:39 ICT · เริ่มเผยแพร่ commit `6fa824e` จากสาขา `fix/cloudflare-login-demo-scanner-ai` โดยตรวจ GitHub, รุ่น Docker ปัจจุบัน และหน้าเว็บก่อนเปลี่ยนรุ่น
- 2026-12-01 08:50 ICT · push สาขา `fix/cloudflare-login-demo-scanner-ai` ถึง `6fa824e` แล้วปล่อย `20261201-mobile-scan-6fa824e` บน VPS ตรวจ SHA-256 ต้นทางก่อน build 1,371/1,371 และเทียบไฟล์ในคอนเทนเนอร์ 1,280/1,280 มี revision label ตรง commit เทสต์ในอิมเมจผ่าน 26/26 preflight SQLite ผ่าน คอนเทนเนอร์ healthy และ restart count 0 รุ่นเดิม `20261130-line-mobile` ยังเป็นอิมเมจสำหรับย้อนกลับ
- เว็บจริง /thai, /dr, /us, /tfex, /account และ /api/health ตอบ 200 ทดสอบ Chrome เดสก์ท็อป 1440×900 และจำลองมือถือ 390×844 กับกว้าง 320 พิกเซล เดสก์ท็อปเห็นเมนูเดิมและเปิด Heatmap ได้ มือถือเห็นตัวอย่าง CPALL จากหน้าแรกและพบหุ้นตัวเดียวกันในตารางเมื่อแตะเข้าผลสแกน ตรวจตัวกรอง กราฟ หุ้นโปรด เครื่องมือ สลับตลาด และ DR ทั้งสองมุมมองผ่าน ไม่พบข้อผิดพลาด JavaScript ในเส้นทางที่ทดสอบ
- ทดสอบเว็บจริงด้วยสถานะแขก เปิดตัวอย่างก่อนเข้า LINE แล้วตรวจการส่งต่อไป LINE OAuth จากปุ่มเข้าสู่ระบบโดยไม่ใช้บัญชีผู้ใช้ ทดสอบจากคอนเทนเนอร์แบบอ่านอย่างเดียวพบแท่ง 15 นาที PTT (Yahoo), AAPL80 (Settrade) และ AAPL (Yahoo) ตาม provider ที่สิทธิ์อนุญาต

- 2026-12-01 09:05–09:07 ICT · ตรวจความซ้ำของโพยและการติดตามผลจาก SQLite บน VPS แบบอ่านอย่างเดียว พบ Telegram playbook ส่งสำเร็จ 12 โพสต์ระหว่าง 25–30 พ.ย. รวมสามตลาด มีรอบเช้าหุ้นไทยยืนยันได้วันที่ 26 พ.ย. หนึ่งรอบ ชุดคัดไทยรายวันที่เก็บไว้ 25, 26, 30 พ.ย. รวม 24 ตัวไม่ซ้ำ แต่วันที่ 25 พ.ย. โพย 13:30 และ 17:30 มีหุ้นไทยซ้ำ 3/5 หุ้น DR และ US ซ้ำตลาดละ 3/5 เช่นกัน โค้ดใช้ชุด EOD เดียวต่อวันแล้วเลื่อนตำแหน่งเพื่อเลือกโพยแต่ละรอบ
- บันทึก Telegram เก็บชื่อหุ้นและเวลาส่ง แต่ยังไม่ได้ผูกแผนที่ส่งกับ signal ID บันทึก Swing forward มี 5 แผน หมดอายุ 3 รายการ และรอตรวจเพราะแท่งขาด 2 รายการ ยังไม่มีผลถึงเป้าหรือตัดขาดทุนที่บันทึกไว้ แนวทางที่เสนอคือเก็บแผนที่ส่งจริงพร้อมราคาอ้างอิงและเวลา ใช้แท่ง 15 นาทีติดตามเฉพาะแผนที่ประกาศ แสดงการเปลี่ยนแปลงราคากับสถานะแผน และเพิ่มกติกาค้นหุ้นจากปริมาณซื้อขายเทียบเวลาเดียวกันหรือเหตุการณ์บริษัท

- 2026-12-01 09:12 ICT · เริ่มทำบันทึกโพยที่ส่งสำเร็จจริง เชื่อม Telegram และหน้าผลสแกน และใช้ข้อมูลแท่งปิด 15 นาทีตรวจสถานะแผน

- 2026-12-01 20:00 ICT · เริ่มตรวจหน้า /tfex และร่างต้นแบบสำหรับลูกค้ารายย่อย แยกจากระบบใช้งานจริง

- 2026-12-01 20:10 ICT · ร่างหน้า TFEX สำหรับรายย่อยเสร็จใน `../outputs/tfex-retail-redesign/index.html` พร้อมภาพมือถือและเดสก์ท็อป ตรวจหน้า /tfex จริงแบบแขกแล้วพบว่าเส้นทางเดิมพาผ่านแผงกราฟและเครื่องมือหลายส่วน และรายงานว่าแท่งราคาไม่พร้อม ณ เวลาตรวจ
- ต้นแบบเริ่มที่ SET50 Futures แสดงมุมมองขึ้น ลง รอ หรือพักเมื่อข้อมูลไม่ครบ พร้อมเกณฑ์แท่งปิด 15 นาที เหตุผลจากราคาและวอลุ่ม แผนขึ้น/ลง และการจำลองกำไรขาดทุนต่อสัญญา ใช้ตัวอย่าง S50Z26 แบบออฟไลน์ เลขตัวอย่างทั้งหมดเป็นข้อมูลจำลอง
- Chrome ผ่านการสลับสถานการณ์ครบสี่แบบ ปุ่มขึ้น/ลง คีย์บอร์ด เพิ่มลดสัญญา และซ่อนราคา/แผนเมื่อข้อมูลขาด ที่ 320×740, 390×844, 760×900 และ 1440×900 หน้ามือถือ 390×844 เห็นมุมมอง แผน ความเสี่ยง และหัวข้อเหตุผลโดยไม่ต้องเลื่อน เป็นงานร่างแยกจากเส้นทาง /tfex จริง

- 2026-12-01 20:17 ICT · เริ่มปรับร่าง /tfex เป็นหน้าสแกนแผนเทรดพร้อมคัดลอก ครอบคลุม S50, GO, SVF และแยกเงื่อนไขยืนยันออกจากโซนส่งคำสั่ง

- 2026-12-01 20:19 ICT · ร่างใหม่เป็น TFEX Trade Plan Scanner ใน `../outputs/tfex-trade-plan-scanner/index.html` และเอกสารกฎ `strategy.md` ครอบคลุม SET50 ทะลุกรอบแล้วย่อทดสอบ, Gold Online กลับตามเทรนด์หลังทดสอบโซน และ Silver Online ทะลุกรอบด้วยวอลุ่มและสเปรดที่ผ่านเกณฑ์
- การ์ดแผนแสดงเงื่อนไข สถานะ โซนเข้า เป้า คัท ผลตอบแทนต่อความเสี่ยงที่ปลายโซนและเวลาสิ้นสุดการเข้า คัดลอกข้อความพร้อมสถานะผ่านปุ่มเดียว แผนเลยราคา สเปรดกว้าง ข้อมูลล่าช้า ยกเลิก และหมดเวลาไม่เปิดให้คัดลอก
- ตรวจ Chrome 320×740, 390×844, 760×900 และ 1440×900 ผ่านทุกสถานการณ์ ตรวจข้อความจริงในคลิปบอร์ดและทางเลือกเมื่อสิทธิ์คลิปบอร์ดปิด ใช้ข้อมูลและเกณฑ์จำลองแยกจากเว็บจริง ผลกลยุทธ์ยังต้องทดสอบย้อนหลังรวมต้นทุนและทดสอบเดินหน้าก่อนนำขึ้นเว็บ

- 2026-12-01 20:44 ICT · เริ่มโมดูล TFEX Intelligence ในสาขา feat/tfex-intelligence แยก worktree ทดสอบด้วยฐานแยกและโหมด DEMO

- 2026-12-01 21:01 ICT · โมดูล TFEX Intelligence เสร็จใน worktree สาขา `feat/tfex-intelligence` พรีวิว `http://127.0.0.1:3131/tfex` ใช้ฐาน SQLite แยก โหมด DEMO แสดง SET50/Gold แผน กราฟ 5m/15m/60m ปุ่มคัดลอก คำนวณขนาดสัญญา ศูนย์แจ้งเตือน และรายงานเมื่อมีหลักฐานจริง เข้า Workspace เดิมผ่าน `?view=workspace` และลิงก์ symbol เดิม
- ตรวจ build, เทสต์เฉพาะส่วน 48/48, migration v33 ใน SQLite และ D1 จำลอง, E2E ที่มือถือ 360/390/430 และเดสก์ท็อป 1280/1440/1920 ผ่าน ใช้คลิปบอร์ดจริงกับข้อความ DEMO รูปและตัวเลขวัดอยู่ที่ `../outputs/tfex-intelligence` เอกสารที่ `docs/tfex-intelligence/`
- ก่อนเปิดใช้จริง ต้องยืนยันสิทธิ์ Settrade/TFEX รุ่นสัญญา/ปฏิทิน ต้นทุนจริงและเวลาแท่งใน staging ข้อมูลย้อนหลังที่ได้รับอนุญาต และการจับคู่ LINE provider/ผู้รับ การส่ง LINE จริงและการเผยแพร่ production ไม่ได้ดำเนินการในรอบนี้

- 2026-12-02 12:12 ICT · อัปเกรด **NUGAOM Global Research Studio (`/research`)** แทนหน้ารีเสิร์ชเดิมอย่างสมบูรณ์:
  - ลบโค้ดหน้ารีเสิร์ชเก่า (`src/components/research/`), ลบโค้ด Forex ทั้งหมด (`src/components/forex/`, `src/forex-mt5/`, `src/market-data/twelve-data-forex.mjs`, `scripts/probe-forex.mjs`) โดยแยก `src/daytrade/local-store.mjs` สำหรับ Native Daytrade เพื่อไม่ให้ระบบเดิมพัง, และลบ `lightweight-charts` + `src/components/charts/nugaom-pro-chart.jsx` ออกทั้งหมด
  - เชื่อมข้อมูลสดผ่าน `/api/research-studio` (`src/research-studio/live-data.mjs` ใช้ `yahoo-finance2` v4 `quote` + `quoteSummary` + `fundamentalsTimeSeries` + `chart` + `search` + Live FX THB + `scanner_candles` SQLite fallback) รองรับค้นหาหุ้นทั่วโลกแบบสด (ทดสอบจริงกับ `PTT`, `ADVANC`, `NVDA` ฯลฯ)
  - ย้ายกราฟใน Research Studio ไปใช้ **KLineChart (`klinecharts` v9.8.12)** เต็มระบบ (Candles/Hollow/Area/OHLC, EMA/MA/BOLL/VOL/RSI/MACD/KDJ, Drawing Tools, S/R & Entry/SL/TP Price Lines และ `Insert Chart to Paper` PNG)
  - เพิ่มระบบสลับภาษา **TH / EN** (`src/research-studio/i18n.mjs`) ครอบคลุม UI และ Research Paper Editor
  - ผลตรวจ: Unit + Regression Tests ผ่าน 58/58 + Community 64/64, `npm run build` ผ่าน, ตรวจเบราว์เซอร์จริง `/thai` → `Research Studio` → `/research`, ค้นหาสด `PTT`, กราฟ `KLineChart · LIVE OHLCV` + แทรกภาพลง Paper, สลับภาษา TH/EN และมือถือ `360×780` ผ่าน 0 console errors และ 0 horizontal overflow (เก็บงาน polish ซ่อนปุ่มสลับสกุลเงินเมื่อเป็น THB และย้าย FAB ไปซ้ายล่างไม่ให้แตะไอคอน AI แล้ว)
- 2026-12-02 12:38 ICT · อัปเกรด `/research` รอบที่ 2 ตามฟีดแบ็กใช้งานจริง:
  - ปรับแถบเมนูแพลตฟอร์ม (`หน้าแรก · หุ้นไทย · DR หุ้นโลก · หุ้นสหรัฐฯ · TFEX · Research Studio · คอมมู · บัญชี`) ให้แสดงตลอดเวลาแบบเนียนในแถบหัว (ไม่ต้องกดปุ่มเปิดเมนูก่อน)
  - แปลภาษาไทยครบทั้ง 7 แท็บ + Watchlist + Copilot + Paper Editor + Backtest + Modal (`src/research-studio/i18n.mjs`) พร้อมสลับเป็นอังกฤษได้ทันที
  - เพิ่ม **Data Provenance / แหล่งข้อมูลจริง** ที่มุมหัวตาราง + การ์ดใน Overview และ Modal รายละเอียดแหล่งข้อมูลต้นทางทุกหมวด (ราคา/OHLCV, งบการเงิน, เป้านักวิเคราะห์ Consensus + IAA DB, ข่าว, FX)
  - เพิ่ม **Custom Template Trainer (`ฝึก / ปรับเทมเพลต`)** ให้ผู้ใช้กำหนดชื่อเทมเพลต นามปากกา โทนการวิเคราะห์ เลือกหัวข้อ และวางตัวอย่างสไตล์งานเขียน (Few-Shot Style Guide) แล้วบันทึกเก็บใช้ซ้ำได้กับหุ้นทุกตัว
  - เปลี่ยนหน้า `/research` เป็น **ข้อมูลจริง 100%** ทั้งหน้า (ไม่มี Mock Fallback): Watchlist ตั้งต้นโหลดข้อมูลสด **30 หลักทรัพย์ทั่วโลก** ใน 1 batch (SET 12, DR 4, US/ETF 10, HKEX/TSE 4) + ค้นหาสดแบบ Autocomplete ได้ไม่จำกัดทั่วโลกผ่าน `/api/research-studio?action=search&q=...` พร้อม Skeleton Loader ขณะดึงข้อมูลจริง
- 2026-12-02 13:58 ICT · ยกระดับ UX ค้นหาหุ้นและปรับธีม/ฟอนต์ `/research` ให้เป็นหนึ่งเดียวกับแพลตฟอร์ม NUGAOM ทั้งเว็บ:
  - เปลี่ยนค่าเริ่มต้นของ `/research` เป็น **NUGAOM Dark Glass Theme** (`#070c14` / `#0c1420` / `#38bdf8` / `#53d6aa` / `#fa7185`) พร้อม `<AmbientLiquidGlass />`, ฟอนต์เดียวกับทุกหน้า (`var(--font-apple)` / `Prompt` / `Inter` / `SF Pro` + `var(--font-apple-mono)`), และใช้แถบเมนู `<MarketNavigation current="research" />` ชุดเดียวกับ `/thai`, `/dr`, `/us`, `/tfex` (ยังมีปุ่มสลับ Light Mode ให้เลือกใช้ได้)
  - ตัดความซับซ้อนของหน้าค้นหาหุ้นออก: เพิ่ม **Easy Stock Search Bar** ขนาดใหญ่ชัดด้านบน (`src/components/research-studio/easy-stock-search.jsx`) รวมผลค้นหาจากหุ้นสดในหน้า + ตลาดโลกไว้ใน Dropdown เดียว พร้อมแถวปุ่มเลือกเร็ว **Quick-Pick Chips** (`ADVANC`, `PTT`, `DELTA`, `KBANK`, `CPALL`, `SCB`, `NVDA80`, `NVDA`, `AAPL`, `MSFT`, `TSLA`, `0700.HK`)
  - ตัดความรกของแถบ Watchlist ซ้ายมือ (`src/components/research-studio/watchlist-panel.jsx`) เหลือแค่ช่องกรองสั้น + 5 แท็บชัดเจน (`ทั้งหมด`, `หุ้นไทย`, `ต่างประเทศ`, `ETF`, `★ โปรด`) ไม่มีปุ่มลูกโลกหรือแถวตัวกรองซ้อนกันหลายชั้น
  - ปรับจักรวาลข้อมูลสดใน Research Studio เหลือเฉพาะ **หุ้นไทย (SET 12 ตัว) + ETF (VOO, QQQ, SPY, SCHD, GLD) + หุ้นต่างประเทศ (สหรัฐฯ/ฮ่องกง/ญี่ปุ่น 13 ตัว)** รวม 30 หลักทรัพย์สด (ตัด DR ออกจาก Research Studio ตามความต้องการผู้ใช้) และแก้บั๊ก `% change` ใน Watchlist batch ที่คูณซ้ำแล้ว
- 2026-12-03 12:23 ICT · แก้ปัญหาความไม่เชื่อมโยงระหว่างหน้าหลัก (`/thai`, `/dr`, `/us`) กับหน้า **ติดตามโพยที่ส่งจริง (`/playbook`)** ครบทั้ง 3 ตลาด:
  - แก้ต้นตอหน้าหุ้นไทยไม่ตรงกับโพย: ปรับ `src/app/api/thai-screener/route.js` ให้หน้าหลักค่าเริ่มต้น (`preset=all`, `sectorGroup=all`, `offset=0`) ใช้ Canonical Daily Scan (`marketHandler('thai', 'thai')`) ชุดเดียวกับ `/api/daily-scan` และ `/playbook?market=thai` (ส่วนสูตรสแกนเฉพาะทางอย่าง `buyzone`, `smc-*`, `stage2`, `dividend` ยังคงใช้ `scanThaiUniverseByStrategy` เมื่อผู้ใช้กดเลือกสูตรเอง)
  - สร้างคอมโพเนนต์กลาง **`SentPlaybookBanner`** (`src/components/playbook/sent-playbook-banner.jsx`) แสดง **"โพยที่ส่งจริงรอบล่าสุด (โฟกัสชุดนี้ก่อน)"** ไว้บนสุดของหน้าหลักทั้ง 3 ตลาด (`/thai`, `/dr`, `/us`) ดึงข้อมูลสดชุดเดียวกับ `/playbook?market=...` พร้อมปุ่ม Copy โพย, คลิกการ์ดเปิดกราฟได้ทันที และปุ่ม `ติดตามโพยที่ส่งจริงทั้งหมด ↗`
  - เพิ่มปุ่ม `ติดตามโพยจริง` (`/playbook?market=dr` และ `/playbook?market=us`) ลงใน Command Dock ของ `DrWorkspaceNav` และ `UsWorkspaceNav` ให้ครบเท่าหน้าไทย, แก้ `SCAN_VIEWS.us` และ `scanDeskHref('us')` จาก `screener` → `focus` (เดิมทำให้ปุ่มโพยบน `/us` ไม่แสดงเลย), แก้เมนูมือถือ `WorkspaceSidebar` ให้ลิงก์ `isRoute: true` นำทางไป `/playbook` ได้จริง และตั้ง default filter หน้า `/us` เป็น `all` เพื่อให้เห็นผลสแกนครบชุดตรงกับโพย
  - ตัดกล่องโพยซ้ำซ้อนที่เวลาไม่ตรงกัน (`09:30 เช้านี้เล่นอะไรดี? / 17:30 การบ้าน` บน `/thai` และ `08:00 / 17:30` บน `/dr`) ออก แล้วอัปเกรด `SentPlaybookBanner` (`src/components/playbook/sent-playbook-banner.jsx` + `src/playbook/share-proof.mjs`) และ `/playbook` (`src/app/playbook/tracker.jsx`) เป็น **ศูนย์โพยจริง + ผลงานพิสูจน์ได้ & แชร์เข้ากลุ่ม LINE (Verified Proof)** ครบ 2 แท็บ (`📡 โพยรอบล่าสุด` + `🏆 ผลงานจริง & แชร์ LINE`), ปุ่ม **🔊 ฟังเสียงสรุปโพยจริงชุดเดียวกัน**, **📲 Copy สรุปผลงานส่งกลุ่ม LINE** พร้อมลิงก์ตรวจผลจริง + `@noomnugaom`, และ **🖼️ โหลดการ์ดรูปภาพ PNG (1080×1350)** โดยยังคง **หมอเช็กหุ้น (แนวรับ–แนวต้านรายตัว)** ไว้ครบถ้วน
- 2026-12-03 15:10 ICT · อัปเกรดระบบ Backtest เป็น **NUGAOM Quant Lab — Strict Causal 2-Style Engine + 9-Metric Institutional Scorecard + Shareable Quant PNG Poster**:
  - สร้าง `src/backtest/quant-strategies.mjs` ทดสอบแบบ Strict Causal (เข้าเปิดวันถัดไป Next-Open · Stop-First · พอร์ตจำลองสูงสุด 6 ไม้พร้อมกัน · หักค่าคอมจริง **`0.05%/ฝั่ง = 0.10%`** + สลับปุ่ม Stress Test **`0.25%`** ได้) แยกสูตรตามธรรมชาติแต่ละตลาด (`THAI` / `DR` / `US`) และแยกสไตล์ชัดเจน (`swing` สวิงทำรอบ · `holder` ถือรันเทรนด์ · `smc_sweep` SMC กวาดสภาพคล่อง 10D)
  - ผลจริงบนฐานข้อมูลแท่ง 1D (`scanner_candles`, `0.05%/ฝั่ง`): 🇹🇭 Thai Swing **Win 69.2% · PF 1.62 · CAGR +23.3% · DD -8.1% · Calmar 2.88 · OOS Win 73.0% / CAGR +38.5%**, 🇹🇭 Thai Holder **PF 2.00 · CAGR +30.7% · Calmar 3.70 · OOS CAGR +55.7%**, 🌐 DR Holder **Win 74.2% · PF 1.82 · CAGR +12.9% · DD -3.3% · Calmar 3.91 · OOS Win 78.6% / CAGR +26.2%**, 🇺🇸 US Swing **Win 63.8% · OOS Win 63.5% / CAGR +16.8%**, 🇺🇸 US Holder **PF 1.32 · CAGR +8.2% · OOS Win 61.5% / PF 2.00 / CAGR +18.2%**
  - สร้าง `src/backtest/quant-share.mjs` และอัปเกรด `src/components/signals/backtest-performance-hub.jsx` + `src/app/api/backtest/route.js` + `src/backtest/universe-backtest.mjs` เพิ่ม **9-Metric Scorecard**, กราฟ **Portfolio Equity Curve %**, ปุ่ม **📲 Copy สรุป Quant ส่ง LINE**, **🖼️ โหลดการ์ด Quant Scorecard PNG (1080×1350)** พร้อมกราฟและ Blind OOS, และลิงก์เชื่อมตรง `หน้าหลัก ↔ /playbook ↔ /backtest` พร้อมป้าย **Entry Zone (`🟢 ในโซนเข้าได้` / `🟡 เลยโซน +2%+ ห้ามไล่`)** บนการ์ดโพยจริงทั้งหน้าหลักและ `/playbook`
  - ผลตรวจ: Unit & Regression Tests ผ่าน 41/41 (`quant-strategies.test.mjs`, `render.test.mjs`, `playbook.test.mjs`, `scan-playbook.test.mjs`, `speech.test.mjs`), `npm run build` ผ่าน, Browser QA สดบน `http://127.0.0.1:3099` ผ่านครบ Desktop `1440×900` + Mobile `390×844` (0 JS console errors, 0 horizontal overflow, ทดสอบสลับสไตล์/สลับค่าคอม/โหลด PNG + Copy LINE + ลิงก์ข้ามตลาดผ่านครบ; ปล่อยขึ้น production แล้วเป็น `nugaom-workspace-web:20261203-quant-playbook-355e159` จาก commit `355e159`)
- 2026-12-03 19:21 ICT · อัปเกรด **Full-Market Interactive Sector Heatmap** (`/thai` & `/dr` → `src/components/market-command/market-sector-heatmap.jsx` + `src/markets/sector-heatmap.mjs` + `src/app/api/sector-heatmap/route.js`):
  - ปลดล็อกข้อจำกัดจำนวนหุ้นเดิม (~20 ตัว / ตัด 48 ตัว) ให้โหลดข้อมูลราคาปิดจริงครบทั้งจักรวาลจาก SQLite (`scanner_candles`): **หุ้นไทย 224/227 ตัว** และ **DR80 141/141 ตัว** พร้อมแสดงครบทุกตัวในโหมด Grid และขยายดูครบทุกตัวในแต่ละโซนได้
  - เปลี่ยนแถบช่วงเปอร์เซ็นต์ (`+3% นำตลาด`, `บวก`, `ย่อ`, `-3% พักแรง`) และเม็ด `%` มุมขวาบนของแต่ละการ์ดกลุ่มให้เป็น **ปุ่ม `<button>` กรองและซูมได้จริง** พร้อมตัวเลขจำนวนหุ้นในแต่ละช่วง
  - เพิ่ม **ตัวสลับเกณฑ์วัดสี 4 โหมด** (`📅 วันนี้ 1D %`, `📆 1 สัปดาห์ 5D %`, `🗓️ 1 เดือน 20D %`, `🔥 วอลุ่มเข้า RVOL`), ช่องค้นหาหุ้นในฮีทแมพ, และปุ่มสลับเรียงตามเกณฑ์ / มูลค่าซื้อขายสูงสุด (ปล่อยขึ้น production แล้วเป็น `nugaom-workspace-web:20261203-heatmap-78ddd64` จาก commit `78ddd64`)
- 2026-12-03 23:18 ICT · แก้ปัญหาแถบวาดกราฟด้านซ้าย (`drawRail`) ล้นและปุ่มถังขยะโดนตัดขอบล่างในโหมดปกติ (`src/app/magic-ui-theme.css`, `src/app/workspace-v6.css`, `src/components/charts/nugaom-pro-chart.module.css`, `src/components/charts/nugaom-kline-chart.jsx`):
  - ปลดล็อก `.chart-panel .chart-surface` จากเดิม `height: 520px; overflow: hidden` → `height: auto; overflow: visible` ทำให้ไม่ตัดขอบล่างของแถบวาดกราฟ, ปุ่มถังขยะ, และแกนเวลาอีกต่อไป
  - ปรับสัดส่วน `.drawRail` ให้สมดุลพอดี 1:1 กับความสูงกราฟ (`width: 42px`, ปุ่ม `32×26px`, ไอคอน `15px`, แยก `Magnet + ถังขยะ` ตรึงด้านล่างชัด 100% พร้อมตัด hover shift จิกเกอร์ และย่อขนาดฟอนต์ Tooltip/Top Bar ให้กระชับลื่นตา)
  - ปรับมือถือ (`≤ 768px`) ให้แถบเครื่องมือวาดสลับเป็นแถบแนวนอนเลื่อนลื่น 1 แถวเหนือกราฟ พร้อมตรึงปุ่มแม่เหล็ก + ถังขยะไว้ด้านขวา (ตรวจ Browser QA Desktop `1440×900` + Mobile `390×844` ผ่าน `0` errors, `0` clipping, `0px` overflow; ปล่อยขึ้น production แล้วเป็น `nugaom-workspace-web:20261204-chart-rail-74fce3f` จาก commit `74fce3f`)
- 2026-12-04 11:23 ICT · อัปเกรด **Research Studio Export & AI Copilot Layout** (`src/research-studio/paper-templates.mjs`, `src/components/research-studio/research-copilot-panel.jsx`, `src/components/research-studio/research-studio.module.css`):
  - เพิ่ม `stripMarkdownFormatting`, `paperToCleanText` (ฉบับเต็มไร้ `**` / `##` / `|---|`, ตัดข้อมูลซ้ำและค่า `N/Ax` ออก) และ `paperToCompactBrief` (สรุปกระชับ 1 หน้าจอพร้อมโพสต์ LINE/FB) พร้อมช่อง **Live Preview** + สลับโหมด `📲 สรุปกระชับ` / `📄 ฉบับเต็ม` ใน Modal ส่งออก, ปุ่ม **`📋 ก๊อปโพสต์`** 1 คลิกในแถบเครื่องมือ, ตาราง HTML/PDF A4 สะอาดตา, และอัปเกรดการตัดคำภาษาไทยบน Social Card PNG
  - แก้บั๊กช่องถามคำถาม AI Copilot เด้งลงลึกท้ายหน้า: ตรึง `.panelLeft` / `.panelRight` เป็น `position: sticky; top: 53px; max-height: calc(100dvh - 60px)` และ `height: auto` ให้ช่องถามคำถามและปุ่มคำถามลัดแสดงอยู่ในหน้าจอทันทีตั้งแต่เปิดหน้าแรก พร้อมแถบปุ่มคำถามแนะนำเหนือช่องพิมพ์แม้หลังส่งคำถามไปแล้ว
- 2026-12-04 11:41 ICT · แก้ปัญหาฟีดราคา `/tfex` บน VPS และสร้าง **TFEX Daily Tactical Playbook Board** (`src/tfex-intelligence/live-feed.mjs`, `src/tfex-intelligence/daily-playbook.mjs`, `src/components/tfex-intelligence/daily-playbook-board.jsx`, `src/components/tfex-intelligence/intelligence.jsx`):
  - เพิ่ม **Yahoo Finance Live Underlying Fallback** (`^SET50.BK`, `GC=F`, `SI=F`, `THB=X` + บริบทสด `^SET.BK`, `DELTA.BK`) ต่อท้าย Settrade TFEX Open API ใน `live-feed.mjs` ทำให้บน Hostinger VPS ที่โดนบล็อก Settrade API ยังดึงราคา + แท่ง `15m`/`60m`/`1D` สดได้ครบทั้ง 4 สินค้า (`S50Z26`, `GOZ26`, `SVFZ26`, `USDZ26`) ไม่ค้างราคาว่างหรือกลับไป DEMO อีกต่อไป
  - สร้างหน้ารายงานแรก **TFEX Daily Tactical Playbook** แบบ 3 คอลัมน์ (สรุปภาพรวม 4 ข้อ + กราฟแท่งเทียนพร้อมแถบโซนแนวต้าน/โซนย่อรับ/แนวรับ + ลูกศรเส้นประ Bull/Bear + Key Levels + 4 กล่อง Tactical Plan: Main / Wait & See / Bullish / Bearish + สรุปสั้นๆ + Trader Note) มีแผนให้เทรดได้ทุกวันไม่ต้องรอสัญญาณเข้า พร้อมปุ่ม **📲 Copy แผนส่ง LINE** (ไร้ `**`/`##`) และ **🖼️ โหลดการ์ดแผน TFEX PNG (`1600×1040`)** ใน 1 คลิก
