require('dotenv').config();
const express = require('express');
const line = require('@line/bot-sdk');
const { FtpStore } = require('./ftp');
const { LocalStore } = require('./local');
const { createHandler } = require('./handler');

const need = (k) => {
  if (!process.env[k]) { console.error(`ต้องตั้งค่า ${k} ใน .env`); process.exit(1); }
  return process.env[k];
};

const lineConfig = {
  channelSecret: need('LINE_CHANNEL_SECRET'),
  channelAccessToken: need('LINE_CHANNEL_ACCESS_TOKEN'),
};
const client = new line.messagingApi.MessagingApiClient({ channelAccessToken: lineConfig.channelAccessToken });
const blob = new line.messagingApi.MessagingApiBlobClient({ channelAccessToken: lineConfig.channelAccessToken });

// STORAGE=local → เขียนลงโฟลเดอร์ (เช่น แชร์ SMB ที่ mount ผ่าน VPN), STORAGE=ftp → ส่งขึ้น FTP
const store = (process.env.STORAGE || 'ftp') === 'local'
  ? new LocalStore({
      baseDir: need('LOCAL_DIR'),
      spoolDir: process.env.SPOOL_DIR || './spool',
      mountCheckFile: process.env.MOUNT_CHECK_FILE || '',
    })
  : new FtpStore({
      host: need('FTP_HOST'),
      port: process.env.FTP_PORT || 21,
      user: need('FTP_USER'),
      password: need('FTP_PASSWORD'),
      secure: process.env.FTP_SECURE === 'true',
      baseDir: process.env.FTP_BASE_DIR || '/line-archive',
    });

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks);
}

const handle = createHandler({
  store,
  allowedGroups: (process.env.ALLOWED_GROUP_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
  line: {
    getContent: async (id) => streamToBuffer(await blob.getMessageContent(id)),
    getGroupName: async (id) => (await client.getGroupSummary(id)).groupName,
    getMemberName: async (src, userId) => {
      const p = src.type === 'group'
        ? await client.getGroupMemberProfile(src.groupId, userId)
        : await client.getRoomMemberProfile(src.roomId, userId);
      return p.displayName;
    },
  },
});

const app = express();
app.get('/', (_req, res) => res.send('AMB6 LINE bot is running'));

// middleware ของ LINE ตรวจ signature ให้ (ต้องมาก่อน express.json)
app.post('/webhook', line.middleware(lineConfig), (req, res) => {
  res.sendStatus(200); // ตอบ LINE ทันที แล้วประมวลผลต่อเบื้องหลัง
  for (const ev of req.body.events) {
    handle(ev).catch((e) => console.error('handle error:', ev.message?.id, e.message));
  }
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`listening on :${port}`));
