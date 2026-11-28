# คู่มือ & Checklist นำ Nugaom AI Pick ขึ้น VPS (Production)

## 1. เตรียมไฟล์ Environment บน VPS (`/etc/nugaom-workspace/web.env` หรือ `/etc/nugaom/production.env`)
ตั้งสิทธิ์ไฟล์เป็น `chmod 600` (owner `root`) และห้าม commit ขึ้น Git เด็ดขาด:

| หมวด | ตัวแปร ENV ที่ต้องตั้งค่าให้ครบ | หมายเหตุ |
| :--- | :--- | :--- |
| **โดเมน & LINE Login** | `APP_ORIGIN=https://<your-domain>`, `LINE_REDIRECT_URI=https://<your-domain>/api/auth/line/callback`, `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET` | ต้องตรงกับ Callback URL ใน LINE Developers Console |
| **ความปลอดภัย Session** | `SESSION_SECRET` (≥32 ตัว), `PORTFOLIO_HASH_SECRET` (≥32 ตัว, ห้ามซ้ำกัน), `ADMIN_LINE_IDS=U...` | สร้างคีย์สุ่มด้วย `openssl rand -hex 32` |
| **ฐานข้อมูลถาวร** | กรณี SQLite บน VPS: `STORAGE_PROVIDER=sqlite`, `DATABASE_PATH=/var/lib/nugaom/nugaom.sqlite`, `AUTO_PICK_PERSISTENT_SERVER_CONFIRMED=true`<br>กรณี Cloudflare D1-HTTP: `STORAGE_PROVIDER=d1-http`, `WEB_BRIDGE_URL`, `WEB_BRIDGE_SECRET` (≥43 ตัว), `VPS_ORIGIN_SECRET` (≥43 ตัว) | แยกคีย์ `VPS_ORIGIN_SECRET`, `WEB_BRIDGE_SECRET`, `SESSION_SECRET` ออกจากกัน |
| **Scanner & Backup** | `AUTO_PICK_RUN_SECRET` (≥32 ตัว), `BACKUP_ENCRYPTION_KEY` (64 hex chars), `BACKUP_RECOVERY_CONFIRMED=true` | ทดสอบ `npm run backup:database` และกู้คืนจริงก่อนเปิดเป็น `true` |
| **โหมดลูกค้า** | `NODE_ENV=production`, `LAUNCH_MAINTENANCE=false`, `DEMO_LOGIN_ENABLED=false` | ปิดโหมด demo ก่อนเปิดรับลูกค้าจริง |

## 2. ตรวจสอบก่อน Deploy (รันบน VPS ก่อนเปิดทราฟฟิก)
```bash
# 1) ตรวจความพร้อม ENV ทั้งหมด (ต้อง PASS ทุกข้อที่ใช้จริง)
node --env-file=/etc/nugaom/production.env scripts/production-preflight.mjs

# 2) รันเทสต์ชุดหลักและสร้าง Production Build
node --test src/backtest/*.test.mjs src/signals/*.test.mjs src/dr/*.test.mjs src/monitor/*.test.mjs src/admin/*.test.mjs src/analysis/*.test.mjs
npm run test:market-data
npm run build
```

## 3. วิธี Deploy & รัน 2 โปรเซสคู่กัน (Web + Scanner)

### แบบที่ A: Docker Compose (`deploy/web-vps/`) — แนะนำสำหรับ Hostinger VPS + Caddy
```bash
RELEASE="v$(date +%Y%m%d-%H%M)"
docker build -t "nugaom-workspace-web:${RELEASE}" -f deploy/web-vps/Dockerfile .
sh deploy/web-vps/install.sh "${RELEASE}"
```

### แบบที่ B: Systemd บน Ubuntu/Debian VPS (`deploy/systemd/`)
1. คัดลอก `deploy/systemd/nugaom-web.service`, `nugaom-worker.service`, `nugaom-backup.service`, `nugaom-backup.timer` ไปไว้ที่ `/etc/systemd/system/`
2. เปิดใช้งานทั้ง Web, Scanner Worker และ Backup Timer:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now nugaom-web nugaom-worker nugaom-backup.timer
sudo systemctl status nugaom-web nugaom-worker
```

## 4. ตรวจรับงานหลัง Deploy (Smoke Check)
```bash
# ตรวจ Health (ต้องเห็น storage: available และ scanner: running หรือ scheduled)
curl -s https://<your-domain>/api/health

# ตรวจหน้าเว็บหลักต้องตอบ HTTP 200
for p in "/" "/thai" "/dr" "/us" "/backtest" "/open-account"; do
  echo -n "$p => "; curl -s -o /dev/null -w "%{http_code}\n" "https://<your-domain>$p"
done

# ตรวจ Security: Admin API และ Backtest API โดยไม่ล็อกอินต้องตอบ 403
curl -s -o /dev/null -w "admin:%{http_code}\n" https://<your-domain>/api/admin/system
curl -s -o /dev/null -w "backtest:%{http_code}\n" "https://<your-domain>/api/backtest?market=thai"
```
