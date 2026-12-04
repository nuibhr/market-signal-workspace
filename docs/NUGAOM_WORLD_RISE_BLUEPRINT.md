# NUGAOM WORLD: Rise of Investors — Phase 1 Blueprint & Schema

> Branch: `feat/nugaom-world-rise`  
> Scope: Phase 1 Vertical Slice — Single 2D Investor Plaza + In-Game Scanner Overlay + Idle Business Tycoon + Endless Dopamine Quests + Pro 399 Monthly Loyalty Chest + Real Portfolio Sync & Talking/Rideable Mount Pet + Dedicated `/gm` Console.

---

## 1. Core Experience & World Layout (`/community`)
- **Single Wide 2D Plaza** (no confusing multi-zone gate transitions, no legacy paper-pickup math quizzes, no outside-game nav clutter).
- **5 Interactive Landmarks inside the Plaza:**
  1. **ลานกลาง (Central Plaza)** — Walk (Arrow keys / Tap), Sit/Sleep on bench, Flex calibrated Hats/Costumes/+7/+10 Aura, Toggleable Head Chat Signs (`ป้ายคำถามบนหัว`).
  2. **ย่านกิจการ Idle (Business Street)** — 4 starter Idle Businesses (`ร้านกาแฟ`, `ร้านสะดวกซื้อ`, `บริษัทพลังงาน`, `AI Startup`) using server-authoritative **Timestamp calculation** (8-hour offline cap, upgrade levels, hire auto-manager) producing **NUGA Coin**.
  3. **ซุ้มสแกนตลาด (In-Game Scanner Overlay)** — Opens real Nugaom Scanners (`/thai`, `/dr`, `/us`, `/tfex`, `/research`) inside a full-height slide-over overlay right over the game; closing returns to the **exact character coordinates & live session** with zero page reload.
  4. **สนามประลอง (Trading Arena)** — 1-click SET Bull/Bear Vote, Tag-based Daily Pick (no essay typing — pick ticker + quick setup tag for Top 3 `+200 NUGA Coin` + `1 ใบกันแตก`), and **Flash Mini-Quests** ("ทายหุ้นพุ่ง / สัญญาณสด" 1-click).
  5. **โรงตีบวก & สไตล์ (Forge & Style)** — Scanner Weapons, Refining `+0 → +10` (glowing aura + `+7` VIP Whale Room), Wardrobe (pixel-calibrated hats/outfits), and P2P Player Stalls.
- **Glowing Guiding Trail:** Animated SVG dashed trail on the ground leading directly from the character's feet to the active quest landmark + 1-click auto-walk.

---

## 2. Economy, Endless Dopamine Quests & 399 Monthly Perks
- **Single Unified Currency (`NUGA Coin`):** Synced atomically with `community_coin_wallets`, `community_coin_ledger`, and `quay_rpg_profiles.coins`. Non-withdrawable; server-authoritative transactions prevent race conditions & duplicate claims.
- **Endless Rotating Daily Quests (`4/day` + `1 Free Daily Reroll` + `Combo Chests`):**
  - Drawn from a diverse multi-style pool (Market Pulse, Idle Tycoon, Portfolio Guard, Scanner Action, Forge/Social).
  - **Combo Bonus:** 2/4 quests → `+30 NUGA Coin` + `+40 Pet XP`; 4/4 quests → `+80 NUGA Coin` + `1 ใบกันแตก` + `+100 Pet XP`.
  - **Flash Mini-Quests:** Instant 1-click live market trivia/signal questions (auto-rotating or GM-launched from `/gm`).
- **Subscription Monthly Member Chest (Anti Pay-to-Win Loyalty):**
  - **Pro / Elite (399฿/mo or VIP):** `+500 NUGA Coin` + `2 ใบกันแตก` + `+150 Pet XP` + Monthly Streak counter (3+ consecutive months unlocks Legendary Mount Aura early!).
  - **Starter / Premium (159฿/mo):** `+200 NUGA Coin` + `1 ใบกันแตก` + `+80 Pet XP`.
  - Free users still enjoy full gameplay, daily quests, Idle businesses, and fair Arena rankings.

---

## 3. Living Portfolio Sync & Talking Pet → Rideable Mount
- **Real / Simulated Portfolio Tracker (`quay_rise_portfolio`):**
  - Save holdings (`symbol`, `market`, `avgCost`, `shares`, `stopLoss`, `takeProfit`) OR click **"ซิงก์แผนสแกน 1 คลิก"** to pull real ATR/Swing-Low Stop-Loss & 2R Take-Profit levels from Nugaom's SQLite `scanner_candles`.
  - Evaluates latest prices automatically (zero extra external API spam).
- **Talking Guardian Pet → Rideable Mount (`quay_rise_pet_state`):**
  - **Stage 1 (Lv.1–4 · คู่หูเฝ้าพอร์ต):** Follows beside character; pops clickable speech bubble when a holding hits/nears Stop-Loss or Take-Profit (`⚠️ PTT แตะจุดคัท! กดดูกราฟ`) → opens KLineChart inside the **In-Game Scanner Overlay**.
  - **Stage 2 (Lv.5–9 · คู่หูพูดคุยได้):** Proactively shares bite-sized investing/risk tips & talks with personality when idle or checking portfolio.
  - **Stage 3 (Lv.10+ หรือ Elite Streak 3 เดือน · สัตว์ขี่ Mount!):** Unlocks **"โหมดขี่สัตว์เลี้ยง"** directly on the 2D map (`+35%` movement speed + elevated mounted sprite + golden aura!).

---

## 4. Dedicated GM Console (`/gm`)
- Strictly isolated from `/community` player UI (`isAdmin(member)` / GM role only; `403` for regular players).
- 4 operational panels:
  1. **GM Broadcast Studio:** Type message + target link → triggers `"จีเอ็มหนุ่ย บอกว่า"` + `0.5s` pause + body TTS across the city + live history.
  2. **Chat Rooms & Head Signs:** View waiting/open rooms, knock/reply, pin highlight questions, close rooms.
  3. **Live Events & Rewards:** Launch Flash Mini-Quest, trigger Daily Pick settlement, grant NUGA Coin / Protection Scrolls (server ledger audited).
  4. **Live City Telemetry:** Online walkers, active businesses, daily quest claims, scans & refines.

---

## 5. Database Migration (`0040_nugaom_world_rise.sql`)
- `quay_rise_businesses` — `(profile, business_id, level, has_manager, collected_at, created_at)`
- `quay_rise_quests` — `(profile, day, slot, quest_id, progress, target, claimed_at, rerolled)`
- `quay_rise_combos` — `(profile, day, tier, claimed_at)`
- `quay_rise_flash_events` — `(id, question, options_json, correct_index, reward_coins, symbol, created_by, active, expires_at, created_at)`
- `quay_rise_flash_answers` — `(event_id, profile, choice, correct, answered_at)`
- `quay_rise_member_claims` — `(member_id, month_key, plan_tier, coins_granted, scrolls_granted, claimed_at)`
- `quay_rise_portfolio` — `(id, profile, symbol, market, avg_cost, shares, stop_loss, take_profit, plan_source, notes, updated_at)`
- `quay_rise_pet_state` — `(profile, level, exp, mount_unlocked, mount_active, mood_tip_index, last_talk_at, updated_at)`
