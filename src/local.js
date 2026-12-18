const fs = require('fs/promises');
const path = require('path');

/**
 * เก็บลงโฟลเดอร์ในเครื่อง (เช่น แชร์ SMB ที่ mount ไว้ผ่าน VPN)
 * - mountCheckFile: ไฟล์ที่ต้องมีอยู่ใน baseDir ถ้าไม่เจอ = ยังไม่ได้ mount → ไม่เขียน
 *   (กันเขียนลงดิสก์เครื่องตัวเองแทนที่จะลงฮาร์ดดิสก์จริง)
 * - เขียนไม่สำเร็จ (VPN หลุด/ยังไม่ mount) → พักไว้ใน spoolDir แล้วส่งตามทีหลังอัตโนมัติ
 */
class LocalStore {
  constructor({ baseDir, spoolDir, mountCheckFile = '', flushIntervalMs = 60_000, log = console }) {
    this.baseDir = path.resolve(baseDir);
    this.spoolDir = path.resolve(spoolDir || './spool');
    this.mountCheckFile = mountCheckFile;
    this.log = log;
    this.flushing = false;
    if (flushIntervalMs > 0) {
      this.timer = setInterval(() => this.flush().catch((e) => log.error('flush:', e.message)), flushIntervalMs);
      this.timer.unref();
    }
  }

  async _assertReady() {
    if (this.mountCheckFile) await fs.access(path.join(this.baseDir, this.mountCheckFile));
    else await fs.access(this.baseDir);
  }

  _resolve(root, rel) {
    const p = path.resolve(root, rel);
    if (!p.startsWith(root + path.sep)) throw new Error('path ไม่ปลอดภัย: ' + rel);
    return p;
  }

  async _writeDirect(rel, data, mode) {
    await this._assertReady();
    const dest = this._resolve(this.baseDir, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (mode === 'append') await fs.appendFile(dest, data);
    else await fs.writeFile(dest, data);
  }

  async _spool(rel, data, mode) {
    const dest = this._resolve(this.spoolDir, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (mode === 'append') await fs.appendFile(dest, data);
    else await fs.writeFile(dest, data);
  }

  async _write(rel, data, mode) {
    try {
      await this._writeDirect(rel, data, mode);
    } catch (e) {
      this.log.warn?.(`เขียนปลายทางไม่ได้ (${e.code || e.message}) → พักใน spool: ${rel}`);
      await this._spool(rel, data, mode);
    }
  }

  uploadBuffer(rel, buffer) { return this._write(rel, buffer, 'write'); }
  appendText(rel, text) { return this._write(rel, Buffer.from(text, 'utf8'), 'append'); }

  /** ย้ายของที่พักไว้ใน spool ไปปลายทางจริง */
  async flush() {
    if (this.flushing) return 0;
    this.flushing = true;
    let moved = 0;
    try {
      try { await this._assertReady(); } catch { return 0; }
      for (const rel of await listFiles(this.spoolDir)) {
        const src = path.join(this.spoolDir, rel);
        const data = await fs.readFile(src);
        const dest = this._resolve(this.baseDir, rel);
        await fs.mkdir(path.dirname(dest), { recursive: true });
        // ไฟล์ log ต่อท้าย, ไฟล์อื่นเขียนใหม่
        if (rel.endsWith('.jsonl')) await fs.appendFile(dest, data);
        else await fs.writeFile(dest, data);
        await fs.unlink(src);
        moved++;
      }
    } finally {
      this.flushing = false;
    }
    if (moved) this.log.log?.(`flush spool: ย้าย ${moved} ไฟล์`);
    return moved;
  }
}

async function listFiles(dir, base = '') {
  let out = [];
  let entries;
  try { entries = await fs.readdir(path.join(dir, base), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const rel = path.join(base, e.name);
    if (e.isDirectory()) out = out.concat(await listFiles(dir, rel));
    else out.push(rel);
  }
  return out;
}

module.exports = { LocalStore };
