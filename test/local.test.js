const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { LocalStore } = require('../src/local');

const quiet = { warn() {}, log() {}, error() {} };

test('mount ไม่อยู่ → พักใน spool แล้ว flush ตามเมื่อ mount กลับมา', async () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-'));
  const base = path.join(t, 'mnt'); const spool = path.join(t, 'spool');
  fs.mkdirSync(base); // โฟลเดอร์มี แต่ยังไม่มี .mounted
  const s = new LocalStore({ baseDir: base, spoolDir: spool, mountCheckFile: '.mounted', flushIntervalMs: 0, log: quiet });

  await s.appendText('g/2026-12-18/messages.jsonl', 'a\n');
  await s.uploadBuffer('g/2026-12-18/files/x.jpg', Buffer.from('IMG'));
  assert.ok(!fs.existsSync(path.join(base, 'g')), 'ห้ามเขียนลงโฟลเดอร์ที่ยังไม่ mount');
  assert.ok(fs.existsSync(path.join(spool, 'g/2026-12-18/messages.jsonl')));

  assert.strictEqual(await s.flush(), 0); // ยังไม่ mount

  fs.writeFileSync(path.join(base, '.mounted'), '');
  await s.appendText('g/2026-12-18/messages.jsonl', 'b\n'); // เขียนตรงได้แล้ว
  assert.strictEqual(await s.flush(), 2);
  // บรรทัดที่พักไว้จะต่อท้ายหลังบรรทัดที่เขียนตรง (ลำดับในไฟล์อาจสลับ แต่ทุกบรรทัดมี ts ให้เรียงใหม่ได้)
  assert.strictEqual(fs.readFileSync(path.join(base, 'g/2026-12-18/messages.jsonl'), 'utf8'), 'b\na\n');
  assert.strictEqual(fs.readFileSync(path.join(base, 'g/2026-12-18/files/x.jpg'), 'utf8'), 'IMG');
  assert.ok(!fs.existsSync(path.join(spool, 'g/2026-12-18/files/x.jpg')));
});

test('กัน path traversal', async () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-'));
  const s = new LocalStore({ baseDir: t, spoolDir: path.join(t, 'sp'), flushIntervalMs: 0, log: quiet });
  await assert.rejects(() => s._writeDirect('../evil.txt', 'x', 'write'), /ไม่ปลอดภัย/);
});
