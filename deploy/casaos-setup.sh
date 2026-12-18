#!/usr/bin/env bash
# เตรียม mount แชร์ SMB1 ของเราเตอร์บนเครื่อง CasaOS (Debian) — รันด้วย root
#   sudo SMB_SHARE=//192.168.1.1/hdd SMB_USER=bot SMB_PASS='xxx' ./deploy/casaos-setup.sh
set -euo pipefail
: "${SMB_SHARE:?ต้องกำหนด SMB_SHARE เช่น //192.168.1.1/hdd}"
: "${SMB_USER:?}"; : "${SMB_PASS:?}"
MNT=/mnt/home-hdd
[ "$(id -u)" = 0 ] || { echo "ต้องรันด้วย root"; exit 1; }

apt-get update && apt-get install -y cifs-utils
mkdir -p "$MNT" /DATA/AppData/amb6-line-bot/spool
chown 1000:1000 /DATA/AppData/amb6-line-bot/spool

printf 'username=%s\npassword=%s\n' "$SMB_USER" "$SMB_PASS" > /root/.smbcred && chmod 600 /root/.smbcred
# uid/gid 1000 = ผู้ใช้ node ใน container
LINE="$SMB_SHARE $MNT cifs vers=1.0,credentials=/root/.smbcred,uid=1000,gid=1000,iocharset=utf8,_netdev,nofail,x-systemd.automount,x-systemd.idle-timeout=0 0 0"
grep -q " $MNT " /etc/fstab || echo "$LINE" >> /etc/fstab
systemctl daemon-reload
systemctl restart mnt-home\\x2dhdd.automount 2>/dev/null || mount "$MNT"

ls "$MNT" >/dev/null && echo "mount สำเร็จ"
mkdir -p "$MNT/line-archive" && touch "$MNT/line-archive/.mounted"
echo "สร้าง $MNT/line-archive/.mounted แล้ว"
echo "ต่อไป: cp .env.example .env → ใส่ค่า LINE → docker compose up -d --build"
