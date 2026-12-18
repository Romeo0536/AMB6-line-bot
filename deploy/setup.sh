#!/usr/bin/env bash
# ติดตั้งบอทบน Ubuntu 22.04/24.04 (รันด้วย root ในโฟลเดอร์โปรเจกต์)
#   sudo SMB_SHARE=//192.168.1.1/hdd SMB_USER=bot SMB_PASS='xxx' DOMAIN=bot.example.com ./deploy/setup.sh
set -euo pipefail
: "${SMB_SHARE:?ต้องกำหนด SMB_SHARE เช่น //192.168.1.1/hdd}"
: "${SMB_USER:?}"; : "${SMB_PASS:?}"; : "${DOMAIN:?ต้องกำหนด DOMAIN ที่ชี้มาที่ VPS}"
MNT=/mnt/home-hdd
APP=/opt/amb6-line-bot
[ "$(id -u)" = 0 ] || { echo "ต้องรันด้วย root"; exit 1; }

apt-get update
apt-get install -y curl ca-certificates wireguard cifs-utils debian-keyring debian-archive-keyring apt-transport-https gpg
# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
# Caddy
if ! command -v caddy >/dev/null; then
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt | sed 's#^deb #deb [signed-by=/usr/share/keyrings/caddy.gpg] #' > /etc/apt/sources.list.d/caddy.list
  apt-get update && apt-get install -y caddy
fi

id linebot >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin linebot
mkdir -p "$APP" "$MNT"
cp -r . "$APP"/ 2>/dev/null || true
cd "$APP" && npm ci --omit=dev
mkdir -p "$APP/spool"
chown -R linebot:linebot "$APP"
[ -f "$APP/.env" ] || { cp "$APP/.env.example" "$APP/.env"; chown linebot:linebot "$APP/.env"; chmod 600 "$APP/.env"; echo ">> แก้ $APP/.env (ใส่ค่า LINE) แล้วรัน: systemctl restart linebot"; }

# ข้อมูลล็อกอิน SMB (ไม่ใส่รหัสผ่านใน fstab ตรงๆ)
printf 'username=%s\npassword=%s\n' "$SMB_USER" "$SMB_PASS" > /root/.smbcred && chmod 600 /root/.smbcred
UID_BOT=$(id -u linebot); GID_BOT=$(id -g linebot)
grep -q " $MNT " /etc/fstab || echo "$SMB_SHARE $MNT cifs vers=1.0,credentials=/root/.smbcred,uid=$UID_BOT,gid=$GID_BOT,iocharset=utf8,_netdev,nofail,x-systemd.automount,x-systemd.idle-timeout=0 0 0" >> /etc/fstab
systemctl daemon-reload

[ -f /etc/wireguard/wg0.conf ] || { install -m 600 deploy/wg0.conf.example /etc/wireguard/wg0.conf; echo ">> แก้ /etc/wireguard/wg0.conf ให้ตรงกับที่บ้าน แล้วรัน: systemctl enable --now wg-quick@wg0"; }

sed "s/bot.example.com/$DOMAIN/" deploy/Caddyfile.example > /etc/caddy/Caddyfile
systemctl restart caddy
install -m 644 deploy/linebot.service /etc/systemd/system/linebot.service
systemctl daemon-reload && systemctl enable linebot
echo
echo "เหลือ 4 ขั้น:"
echo " 1) แก้ /etc/wireguard/wg0.conf แล้ว: systemctl enable --now wg-quick@wg0 ; ping <IP เราเตอร์>"
echo " 2) mount ทดสอบ: mount $MNT && ls $MNT   (แล้ว: mkdir -p $MNT/line-archive && touch $MNT/line-archive/.mounted)"
echo " 3) แก้ $APP/.env (LINE_CHANNEL_SECRET/ACCESS_TOKEN, STORAGE=local, LOCAL_DIR=$MNT/line-archive)"
echo " 4) systemctl restart linebot ; ตั้ง Webhook URL ที่ LINE เป็น https://$DOMAIN/webhook"
