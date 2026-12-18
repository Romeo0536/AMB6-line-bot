const { Client } = require('basic-ftp');
const { Readable } = require('stream');

/**
 * ตัวอัปโหลด FTP — ทำงานทีละคิว (serial) เพื่อไม่ให้เปิดหลายการเชื่อมต่อพร้อมกัน
 * และต่อใหม่ทุกงาน (ง่ายและทนต่อ connection หลุด)
 */
class FtpStore {
  constructor({ host, port = 21, user, password, secure = false, baseDir = '/' }) {
    this.opts = { host, port: Number(port), user, password, secure };
    this.baseDir = baseDir;
    this.queue = Promise.resolve();
  }

  _run(task) {
    const p = this.queue.then(() => this._withClient(task));
    // คิวไม่พังต่อเมื่อมีงานก่อนหน้า error
    this.queue = p.catch(() => {});
    return p;
  }

  async _withClient(task) {
    const client = new Client(30_000);
    try {
      await client.access({
        host: this.opts.host,
        port: this.opts.port,
        user: this.opts.user,
        password: this.opts.password,
        secure: this.opts.secure,
      });
      return await task(client);
    } finally {
      client.close();
    }
  }

  /** อัปโหลด Buffer เป็นไฟล์ใหม่ (relPath เช่น "groupA/2026-12-18/img.jpg") */
  uploadBuffer(relPath, buffer) {
    return this._run(async (c) => {
      const { dir, file } = split(this.baseDir, relPath);
      await c.ensureDir(dir);
      await c.uploadFrom(Readable.from(buffer), file);
    });
  }

  /** ต่อท้ายไฟล์ (สร้างถ้ายังไม่มี) — ใช้กับ log รายวัน */
  appendText(relPath, text) {
    return this._run(async (c) => {
      const { dir, file } = split(this.baseDir, relPath);
      await c.ensureDir(dir);
      await c.appendFrom(Readable.from(Buffer.from(text, 'utf8')), file);
    });
  }
}

function split(baseDir, relPath) {
  const full = `${baseDir}/${relPath}`.replace(/\/+/g, '/');
  const i = full.lastIndexOf('/');
  return { dir: full.slice(0, i) || '/', file: full.slice(i + 1) };
}

module.exports = { FtpStore, split };
