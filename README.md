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
