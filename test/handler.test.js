const test = require('node:test');
const assert = require('node:assert');
const FtpServer = require('ftp-srv');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { FtpStore } = require('../src/ftp');
const { createHandler, safeName } = require('../src/handler');

test('safeName กัน path traversal', () => {
  assert.strictEqual(safeName('../../etc/passwd'), 'passwd');
  assert.strictEqual(safeName('รายงาน 1.pdf'), 'รายงาน_1.pdf');
  assert.strictEqual(safeName('..'), 'file');
});

test('เก็บข้อความและไฟล์ขึ้น FTP จริง (เซิร์ฟเวอร์จำลอง)', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ftp-'));
  const server = new FtpServer({ url: 'ftp://127.0.0.1:2121', anonymous: false, pasv_url: '127.0.0.1', pasv_min: 3000, pasv_max: 3010 });
  server.on('login', ({ username, password }, ok, fail) =>
    username === 'u' && password === 'p' ? ok({ root }) : fail(new Error('bad')));
  await server.listen();
  try {
    const store = new FtpStore({ host: '127.0.0.1', port: 2121, user: 'u', password: 'p', baseDir: '/arch' });
    const handle = createHandler({
      store,
      log: { warn() {} },
      line: {
        getContent: async () => Buffer.from('IMGDATA'),
        getGroupName: async () => 'ทีมบัญชี',
        getMemberName: async () => 'สมชาย',
      },
    });
    const src = { type: 'group', groupId: 'Cabcdef12345678', userId: 'U1' };
    const ts = Date.UTC(2026, 11, 18, 3, 0, 0);
    await handle({ type: 'message', timestamp: ts, source: src, message: { id: '1', type: 'text', text: 'สวัสดี' } });
    await handle({ type: 'message', timestamp: ts, source: src, message: { id: '2', type: 'text', text: 'บรรทัดสอง' } });
    await handle({ type: 'message', timestamp: ts, source: src, message: { id: '3', type: 'image' } });
    await handle({ type: 'message', timestamp: ts, source: { type: 'user', userId: 'U1' }, message: { id: '4', type: 'text', text: 'ห้องส่วนตัว ต้องไม่เก็บ' } });

    const dir = path.join(root, 'arch', 'ทีมบัญชี_12345678', '2026-12-18');
    const lines = fs.readFileSync(path.join(dir, 'messages.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.strictEqual(lines.length, 3);
    assert.strictEqual(lines[0].text, 'สวัสดี');
    assert.strictEqual(lines[0].sender, 'สมชาย');
    assert.strictEqual(lines[2].file.endsWith('100000_3.jpg'), true);
    assert.strictEqual(fs.readFileSync(path.join(dir, 'files', '100000_3.jpg'), 'utf8'), 'IMGDATA');
  } finally {
    await server.close();
  }
});
