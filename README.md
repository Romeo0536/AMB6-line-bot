# AMB6 LINE Bot

บอท LINE ที่ดักเก็บข้อมูลในกลุ่มไลน์ (ข้อความ, รูป, วิดีโอ, เสียง, ไฟล์, สติกเกอร์, โลเคชัน) ไปเก็บไว้บน FTP

## โครงสร้างที่เก็บบน FTP

```
<FTP_BASE_DIR>/
  <ชื่อกลุ่ม>_<8 ตัวท้ายของ groupId>/
    2026-12-18/               # วันที่ (เวลาไทย)
      messages.jsonl          # 1 บรรทัด = 1 ข้อความ (JSON)
      files/
        100000_<messageId>.jpg
        100500_<messageId>_รายงาน.pdf
```

ตัวอย่างบรรทัดใน `messages.jsonl`:
```json
{"ts":"2026-12-18T03:00:00.000Z","groupId":"C...","userId":"U...","sender":"สมชาย","messageId":"123","type":"text","text":"สวัสดี"}
```

## เก็บลงฮาร์ดดิสก์ที่เสียบกับเราเตอร์ที่บ้าน (SMB1 ผ่าน WireGuard)

ตั้ง `STORAGE=local` แล้วให้เครื่องที่รันบอท **mount แชร์ SMB ของเราเตอร์เป็นโฟลเดอร์** บอทเขียนลงโฟลเดอร์นั้นเหมือนไฟล์ปกติ

```
บอท (VPS/เครื่องที่มี WireGuard client) ──WireGuard──► เราเตอร์บ้าน ──► แชร์ SMB1 (HDD)
```

1. เครื่องที่รันบอทต้องต่อ WireGuard เข้าบ้านอยู่ตลอด (ใส่ `PersistentKeepalive = 25` และให้ `AllowedIPs` ครอบ IP เราเตอร์)
2. ติดตั้ง `cifs-utils` แล้ว mount ด้วย SMB1:
   ```bash
   sudo mkdir -p /mnt/home-hdd
   sudo mount -t cifs //192.168.1.1/ชื่อแชร์ /mnt/home-hdd \
     -o vers=1.0,username=USER,password=PASS,uid=$(id -u),gid=$(id -g),iocharset=utf8
   ```
   แบบถาวรใน `/etc/fstab` (เก็บรหัสผ่านในไฟล์ credentials สิทธิ์ 600 ไม่ใส่ตรงๆ):
   ```
   //192.168.1.1/ชื่อแชร์  /mnt/home-hdd  cifs  vers=1.0,credentials=/root/.smbcred,uid=1000,gid=1000,iocharset=utf8,_netdev,nofail,x-systemd.automount  0 0
   ```
   (ถ้า kernel ใหม่ปฏิเสธ SMB1 ต้องเปิด `CONFIG_CIFS_ALLOW_INSECURE_LEGACY` หรือใช้ kernel/distro ที่ยังรองรับ)
3. สร้างไฟล์ยืนยัน mount: `touch /mnt/home-hdd/line-archive/.mounted` แล้วตั้ง `LOCAL_DIR=/mnt/home-hdd/line-archive`, `MOUNT_CHECK_FILE=.mounted`
   - ถ้า VPN หลุด/ยังไม่ mount บอทจะ **ไม่เขียนลงดิสก์เครื่องตัวเองมั่ว** แต่พักข้อมูลใน `SPOOL_DIR` แล้วส่งตามให้อัตโนมัติทุก 60 วินาทีเมื่อกลับมาออนไลน์
   - ควรมีดิสก์พอสำหรับ spool ในช่วงที่ VPN หลุดนาน

**ความปลอดภัย:** SMB1 ไม่ปลอดภัยในตัวเอง แต่อยู่ในอุโมงค์ WireGuard จึงยอมรับได้ — อย่าเปิดพอร์ต SMB (139/445) ออกอินเทอร์เน็ต, ใช้ผู้ใช้เฉพาะที่เขียนได้แค่แชร์นี้, และให้ WireGuard peer ของบอทเข้าถึงได้เฉพาะ IP เราเตอร์

> ถ้าเราเตอร์มี FTP server ในตัว (ส่วนใหญ่ที่แชร์ USB ได้จะมี) จะใช้ `STORAGE=ftp` ผ่าน VPN แทนก็ได้ ไม่ต้อง mount

## รันบน CasaOS (Docker) — แนะนำสำหรับเครื่องที่บ้าน

CasaOS คือ Debian + Docker บอทรันเป็น container ส่วน mount SMB1 ทำที่เครื่อง host

1. ที่เครื่อง CasaOS (SSH หรือ Terminal ใน CasaOS) โคลนโปรเจกต์แล้ว mount แชร์:
   ```bash
   git clone <repo นี้> && cd AMB6-line-bot
   sudo SMB_SHARE=//192.168.1.1/ชื่อแชร์ SMB_USER=ผู้ใช้ SMB_PASS='รหัสผ่าน' ./deploy/casaos-setup.sh
   ```
2. `cp .env.example .env` แล้วใส่ `LINE_CHANNEL_SECRET` และ `LINE_CHANNEL_ACCESS_TOKEN` (ค่า storage ตั้งไว้ใน `docker-compose.yml` แล้ว)
3. `docker compose up -d --build` — ตรวจ `curl localhost:3000` ต้องตอบ `AMB6 LINE bot is running` และดู log ด้วย `docker logs -f amb6-line-bot`
   - (ต้อง build ที่เครื่อง จึงใช้ "Custom Install → Import" ของ CasaOS ไม่ได้ — คอนเทนเนอร์จะโผล่ในรายการ Docker ของ CasaOS แต่ไม่มีไอคอนบนหน้าแรก ซึ่งปกติ)
4. ทำ HTTPS สาธารณะด้วย **Cloudflare Tunnel** (ต้องมีโดเมนที่ใช้ DNS ของ Cloudflare):
   - ถ้าติดตั้งแอป **Cloudflared** ใน CasaOS ไว้แล้ว ใช้ตัวเดิมได้เลย: ที่ Cloudflare Zero Trust → Networks → Tunnels → tunnel ของคุณ → Public Hostname → เพิ่ม `bot.example.com` ชี้ไป `http://<IP เครื่อง CasaOS>:3000` (เช่น `http://192.168.100.163:3000`)
   - ถ้ายังไม่มี: สร้าง tunnel ใหม่, คัดลอก token ใส่ `TUNNEL_TOKEN=...` ใน `.env` แล้วรัน `docker compose --profile tunnel up -d` (ตั้ง public hostname ชี้ไป `http://linebot:3000`)
   - Webhook URL ที่ LINE = `https://bot.example.com/webhook`
   - ไม่มีโดเมน → ใช้ Tailscale Funnel แทน (ดูด้านล่าง)

อัปเดตโค้ด: `git pull && docker compose up -d --build`

## รันที่บ้านแบบไม่ใช้ Docker (เครื่อง Debian/Ubuntu ทั่วไป)

บอทอยู่วงเดียวกับเราเตอร์ จึง mount SMB1 ผ่าน LAN ได้ตรงๆ ไม่ต้องใช้ WireGuard/VPS

```bash
sudo SMB_SHARE=//192.168.1.1/ชื่อแชร์ SMB_USER=ผู้ใช้ SMB_PASS='รหัสผ่าน' ./deploy/home-setup.sh
```
แล้วทำตามขั้นที่สคริปต์พิมพ์ท้ายสุด จากนั้นต้องให้ LINE ส่ง webhook เข้ามาที่เครื่องนี้ได้ (LINE บังคับ HTTPS) เลือกอย่างใดอย่างหนึ่ง:

**ก) Cloudflare Tunnel (แนะนำ — ไม่ต้องเปิดพอร์ตที่เราเตอร์; ต้องมีโดเมนที่ใช้ DNS ของ Cloudflare)**
```bash
# ติดตั้ง cloudflared ตามคู่มือ https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
cloudflared tunnel login
cloudflared tunnel create linebot
cloudflared tunnel route dns linebot bot.example.com
# สร้าง /etc/cloudflared/config.yml:
#   tunnel: linebot
#   credentials-file: /root/.cloudflared/<TUNNEL_ID>.json
#   ingress:
#     - hostname: bot.example.com
#       service: http://localhost:3000
#     - service: http_status:404
sudo cloudflared service install
```
Webhook URL = `https://bot.example.com/webhook`

**ข) Tailscale Funnel (ไม่ต้องมีโดเมน; ได้ URL ถาวรแบบ `https://เครื่อง.tailnet.ts.net`)**
```bash
curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up
sudo tailscale funnel --bg 3000
```
(ต้องเปิด Funnel ใน admin console ของ Tailscale ก่อน)

**ค) Port forward 443 + DDNS + Caddy** ใช้ได้ แต่เปิดบ้านออกอินเทอร์เน็ตตรงๆ และใช้ไม่ได้ถ้า ISP ทำ CGNAT — ไม่แนะนำ

ข้อควรรู้: บอทเปิดรับที่พอร์ต 3000 บนเครื่องเท่านั้น ให้ tunnel ชี้เข้ามา อย่าเปิดพอร์ต 3000 ออกอินเทอร์เน็ตตรงๆ

## ติดตั้งบน VPS (ทางเลือก: ไม่มีเครื่องที่บ้าน)

ต้องเป็น VPS Linux (Ubuntu 22.04/24.04 ขนาดเล็กก็พอ) เพราะต้องต่อ WireGuard และ mount SMB — PaaS แบบ Render/Railway ทำไม่ได้

1. เตรียม: VPS, โดเมนที่ชี้ A record มาที่ IP ของ VPS, peer WireGuard ใหม่ที่ฝั่งบ้านสำหรับ VPS
2. บน VPS: `git clone` โปรเจกต์ แล้วรัน
   ```bash
   sudo SMB_SHARE=//192.168.1.1/ชื่อแชร์ SMB_USER=ผู้ใช้ SMB_PASS='รหัสผ่าน' DOMAIN=bot.example.com ./deploy/setup.sh
   ```
   สคริปต์ติดตั้ง Node 22, WireGuard, cifs-utils, Caddy (HTTPS อัตโนมัติ), ตั้ง fstab, สร้าง service `linebot` (รันใหม่เองถ้าล้ม/รีบูต)
3. ทำตาม 4 ขั้นที่สคริปต์พิมพ์ท้ายสุด (ตั้ง WireGuard, ทดสอบ mount, แก้ `.env`, ตั้ง Webhook URL)
4. ดู log: `journalctl -u linebot -f` · อัปเดตโค้ด: `git pull && npm ci --omit=dev && sudo systemctl restart linebot`

ไฟล์ที่เกี่ยวข้องอยู่ใน `deploy/` (`setup.sh`, `linebot.service`, `wg0.conf.example`, `Caddyfile.example`)

## ตั้งค่า

1. LINE Developers Console → สร้าง Provider + Channel แบบ **Messaging API**
   - เปิด **Allow bot to join group chats**
   - ปิด **Auto-reply messages / Greeting messages** (ใน LINE Official Account Manager)
   - คัดลอก **Channel secret** และออก **Channel access token (long-lived)**
2. `cp .env.example .env` แล้วกรอกค่า LINE + FTP
3. `npm install && npm start`
4. เอาเซิร์ฟเวอร์ขึ้น HTTPS สาธารณะ (เช่น Render / Railway / VPS + nginx) แล้วตั้ง **Webhook URL** เป็น `https://<โดเมน>/webhook` กด Verify และเปิด **Use webhook**
5. เชิญบอทเข้ากลุ่ม

> บอทเก็บเฉพาะข้อความที่ส่งหลังจากบอทเข้ากลุ่มแล้ว และเก็บเฉพาะในกลุ่ม/ห้อง (ไม่เก็บแชทส่วนตัว)
> ไฟล์/รูปที่ LINE เก็บไว้ให้ดาวน์โหลดได้ในเวลาจำกัด บอทจึงดึงมาเก็บทันทีที่ได้รับ

## ตัวเลือก

| ตัวแปร | ความหมาย |
|---|---|
| `FTP_SECURE=true` | ใช้ FTPS (explicit TLS) |
| `ALLOWED_GROUP_IDS` | เก็บเฉพาะกลุ่มที่ระบุ (คั่นด้วย `,`) เว้นว่าง = ทุกกลุ่ม |

## เทสต์

```
npm test
```
เทสต์ใช้ FTP เซิร์ฟเวอร์จำลองในเครื่อง ไม่ต้องมี LINE หรือ FTP จริง

## PDPA

ข้อความในกลุ่มมีข้อมูลส่วนบุคคลของสมาชิก ควรแจ้งสมาชิกในกลุ่มว่ามีการเก็บบันทึก และจำกัดสิทธิ์เข้าถึง FTP
