#!/usr/bin/env bash
# ติดตั้งบอทบนเครื่อง Linux ที่บ้าน (Debian/Ubuntu และอนุพันธ์) — รันด้วย root ในโฟลเดอร์โปรเจกต์
#   sudo SMB_SHARE=//192.168.1.1/hdd SMB_USER=bot SMB_PASS='xxx' ./deploy/home-setup.sh
# ไม่ต้องใช้ WireGuard เพราะอยู่วงเดียวกับเราเตอร์; ส่วน HTTPS สาธารณะดู README หัวข้อ "รันที่บ้าน"
set -euo pipefail
: "${SMB_SHARE:?ต้องกำหนด SMB_SHARE เช่น //192.168.1.1/hdd}"
: "${SMB_USER:?}"; : "${SMB_PASS:?}"
MNT=/mnt/home-hdd
APP=/opt/amb6-line-bot
[ "$(id -u)" = 0 ] || { echo "ต้องรันด้วย root"; exit 1; }

apt-get update
apt-get install -y curl ca-certificates cifs-utils gpg
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

id linebot >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin linebot
mkdir -p "$APP" "$MNT"
cp -r . "$APP"/ 2>/dev/null || true
cd "$APP" && npm ci --omit=dev
mkdir -p "$APP/spool"
chown -R linebot:linebot "$APP"
if [ ! -f "$APP/.env" ]; then
  cp "$APP/.env.example" "$APP/.env"
  sed -i "s#^LOCAL_DIR=.*#LOCAL_DIR=$MNT/line-archive#" "$APP/.env"
  chown linebot:linebot "$APP/.env"; chmod 600 "$APP/.env"
fi

printf 'username=%s\npassword=%s\n' "$SMB_USER" "$SMB_PASS" > /root/.smbcred && chmod 600 /root/.smbcred
UID_BOT=$(id -u linebot); GID_BOT=$(id -g linebot)
grep -q " $MNT " /etc/fstab || echo "$SMB_SHARE $MNT cifs vers=1.0,credentials=/root/.smbcred,uid=$UID_BOT,gid=$GID_BOT,iocharset=utf8,_netdev,nofail,x-systemd.automount,x-systemd.idle-timeout=0 0 0" >> /etc/fstab
systemctl daemon-reload

install -m 644 deploy/linebot.service /etc/systemd/system/linebot.service
systemctl daemon-reload && systemctl enable linebot
echo
echo "เหลือ:"
echo " 1) ทดสอบ mount: mount $MNT && mkdir -p $MNT/line-archive && touch $MNT/line-archive/.mounted && ls -la $MNT/line-archive"
echo " 2) แก้ $APP/.env → LINE_CHANNEL_SECRET, LINE_CHANNEL_ACCESS_TOKEN (STORAGE=local, MOUNT_CHECK_FILE=.mounted)"
echo " 3) systemctl start linebot ; curl localhost:3000   (ต้องตอบ 'AMB6 LINE bot is running')"
echo " 4) ทำ HTTPS สาธารณะตาม README หัวข้อ 'รันที่บ้าน' แล้วตั้ง Webhook URL ที่ LINE"
