# Nugaom AI Pick — สารบัญโครงสร้างโค้ด (CODE_MAP)

เอกสารนี้สรุปตำแหน่งไฟล์และโฟลเดอร์สำคัญของโปรเจกต์ `market-signal-workspace` เพื่อให้ค้นหาและแก้ไขโค้ดแต่ละฟีเจอร์ได้รวดเร็ว

---

## 1. โครงสร้างหลักระดับบนสุด

- `src/app/` — หน้าเว็บและ API Routes ของ Next.js App Router
- `src/components/` — คอมโพเนนต์ UI แยกตามโดเมนธุรกิจ (ไม่มีไฟล์กระจัดกระจายที่ root)
- `src/markets/` — แคตตาล็อกหุ้น/DR/US/TFEX/Forex (`catalog.mjs`) และตารางเวลาเทรด DR ใหม่ (`dr-sessions.mjs`)
- `src/market-data/` — ดึงราคาเรียลไทม์, Stock Doctor (`stock-doctor.mjs`), แท่งเทียน EOD และ Data Contracts
- `src/analysis/` — บอท AI น้องนักออม (`grok-client.mjs`, `local-assistant.mjs`, `bigdata-research.mjs`, `chart-ai.mjs`) และตัวคำนวณเทคนิค (Stage 2, Swing 2R)
- `src/auto-pick/` — เครื่องสแกนอัตโนมัติ (Thai / DR ORB / US EOD), การจัดตารางสแกน, เสียงแจ้งเตือน (`speech.mjs`)
- `src/signals/` — โมเดลสัญญาณ 2R, แท่ง 4H, และสถิติผลลัพธ์
- `src/membership/` — สมาชิก LINE, สิทธิ์การใช้งาน (`rights.mjs`), ระบบทีมโบรกเกอร์/ASL (`store.mjs`) และโหมดพัฒนา (`dev-mode-policy.mjs`)
- `src/billing/` — แพ็กเกจ Stripe (`plans.mjs`) และประวัติการชำระเงิน (`store.mjs`)
- `src/notifications/` — แจ้งเตือน Telegram VIP / ห้องทีมงาน / การจัดการเข้า-ออกกลุ่ม (`broadcaster.mjs`, `vip-access.mjs`)
- `src/admin/` — งานหลังบ้าน, KPI สมาชิก และระบบมอนิเตอร์ค่าคอมพาร์ทเนอร์ (`operations.mjs`)
- `src/storage/` — สคีมาฐานข้อมูล SQLite & Cloudflare D1 (`schema.mjs`, `database.mjs`, `sqlite.mjs`)
- `deploy/` — ไฟล์ Migration ของ Cloudflare D1 และไฟล์ deploy
- `scripts/` — สคริปต์รันเทสต์ (`test.mjs`), build ขึ้น Cloudflare (`cloud-build.mjs`), อัปเดต D1 (`d1-migrate.mjs`) และ Worker
- `docs/` — คู่มือเทคนิคหลัก (รายงานย้อนหลังตามวันที่เก็บไว้ใน `docs/archive/`)

---

## 2. โครงสร้างหน้าจอและ UI (`src/components/`)

| โฟลเดอร์ | หน้าที่หลัก | ไฟล์สำคัญ |
|---|---|---|
| `account/` | หน้าบัญชีสมาชิก, แพ็กเกจ Stripe, ลิงก์แนะนำเพื่อน, ปุ่มเข้า Telegram VIP | `account-page.jsx`, `billing-panel.jsx`, `telegram-vip-join-button.jsx`, `referral-tracker.jsx` |
| `admin/` | พอร์ทัลหลังบ้าน Super Admin & เจ้าหน้าที่โบรกเกอร์ (Pi, Trinity, ASL ไก่จ๋า/Mira/Toke) | `admin-console.jsx`, `admin-login-card.jsx`, `admin-operations-ui.jsx`, `admin-payments.jsx`, `admin-affiliates.jsx` |
| `assistant/` | แชทบอท "น้องนักออม AI" เรียลไทม์, มาสคอตลากได้, โควตาเครดิต AI | `nugaom-assistant.jsx`, `assistant-provider.jsx`, `nugaom-mascot.jsx`, `ai-credits-panel.jsx` |
| `thai/` | หน้าสแกนหุ้นไทย (SET/mai), หุ้นปันผล, Stock Doctor | `thai-screener-dashboard.jsx`, `thai-workspace-nav.jsx` |
| `dr/` | เรดาร์ DR, Fair Value เทียบหุ้นแม่, เวลาเทรดเช้า/ค่ำ (16 พ.ย. 2569) | `dr-strategy-radar.jsx`, `decision-desk.jsx`, `dr-tracker.jsx` |
| `us/` | หน้าสแกนหุ้นอเมริกา Stage 2 และ US ETFs | `us-stage2-desk.jsx`, `us-asset-tabs.jsx` |
| `tfex/` | หน้า TFEX Read-Only, Payoff Lab, Trade Journal | `tfex-terminal.jsx` |
| `forex/` | หน้า Forex / Gold และ MT5 Bridge | `forex-workspace.jsx`, `terminal-panels.jsx` |
| `daytrade/` | หน้าสแกน Daytrade 15m | `daytrade-workspace.jsx`, `daytrade-panel.jsx` |
| `equity/` | หน้าเปิดพอร์ตพันธมิตร / ผูกพอร์ต (Pi 003, Trinity 022, ASL 050 ไก่จ๋า/Mira/Toke) | `equity-portfolio-desk.jsx` |
| `research/` | หน้า Consensus นักวิเคราะห์ & ปุ่มวิเคราะห์หุ้นด้วย AI | `research-scanner-page.jsx`, `research-consensus-panel.jsx` |
| `signals/` | กระดาน Auto-Pick, Signal Desk, ผลลัพธ์และแผนเทรด 2R | `auto-pick-board.jsx`, `signal-desk.jsx`, `signal-results.jsx`, `trade-plan-card.jsx` |
| `workspace/` | Workspace หลัก, กราฟแท่งเทียน, Watchlist, ค้นหาหุ้น, Hooks | `workspace.jsx`, `workspace-hub.jsx`, `candlestick-chart.jsx`, `live-market-watch.jsx` |
| `landing/` | หน้าแรก (Landing Page) และเอฟเฟกต์หุ่นยนต์/พื้นหลัง | `home-landing.jsx`, `products-showcase.jsx`, `landing-robot.jsx` |
| `layout/` | แถบนำทางหลัก, Mobile Dock, Lobby ตลาด | `market-navigation.jsx`, `mobile-dock.jsx`, `pro-tools-nav.jsx`, `market-lobby.jsx` |
| `coach/` | หน้าพอร์ตโค้ชและการติดตามผลงานโค้ช | `coach-dashboard.jsx`, `coach-page-shell.jsx` |
| `community/` | ห้องสนทนาคอมมูนิตี้และไอเดียเทรด | `community-hub.jsx`, `community-shell.jsx` |
| `calendar/`, `risk/`, `monitor/`, `webull/`, `dev/`, `developers/` | ปฏิทินเศรษฐกิจ, คำนวณความเสี่ยง 2R, มอนิเตอร์สัญญาณ, Webull Lab, โหมด Dev | ดูไฟล์ภายในแต่ละโฟลเดอร์ |

---

## 3. เส้นทางแก้ฟีเจอร์ที่ใช้งานบ่อย

- **แก้บอทตอบคำถาม AI (น้องนักออม AI):**
  `src/analysis/grok-client.mjs` · `src/analysis/local-assistant.mjs` · `src/app/api/assistant/route.js` · `src/components/assistant/nugaom-assistant.jsx`
- **แก้ราคาเรียลไทม์ & Stock Doctor (SET / DR / US):**
  `src/market-data/stock-doctor.mjs` · `src/app/api/stock-doctor/route.js`
- **แก้เวลาเทรด DR เช้า/ค่ำ & กลุ่มเอเชีย vs ยุโรป/สหรัฐฯ:**
  `src/markets/dr-sessions.mjs` · `src/auto-pick/dr-orb.mjs` · `src/components/dr/dr-strategy-radar.jsx`
- **แก้ทีมโบรคเกอร์ / ASL Sub-teams (ไก่จ๋า / Mira / Toke) & สิทธิ์อนุมัติใช้ฟรีโดย Super Admin:**
  `src/membership/store.mjs` · `src/app/api/admin/partner-leads/route.js` · `src/app/api/auth/admin-access/route.js` · `src/components/admin/admin-console.jsx` · `src/components/equity/equity-portfolio-desk.jsx`
- **แก้การยิงแจ้งเตือน Telegram แยกห้อง/Topic:**
  `src/notifications/broadcaster.mjs` · `src/notifications/vip-access.mjs` · `src/app/api/alerts/telegram/webhook/route.js`

---

## 4. คำสั่งหลักที่ใช้ประจำ

- รันเทสต์ทั้งหมด: `npm test`
- Build เช็กในเครื่อง: `npm run build`
- รันเซิร์ฟเวอร์ในเครื่อง: `npm run start`
- Build และ Deploy ขึ้น Cloudflare Workers: `npm run cloud:build && npm run cloud:deploy:web:legacy`
