const path = require('path');

/** ตัดอักขระอันตรายออกจากชื่อไฟล์/โฟลเดอร์ที่มาจากผู้ใช้ */
function safeName(s, fallback = 'file') {
  const base = path.basename(String(s || '')).replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '_').slice(0, 100);
  return base && base !== '.' && base !== '..' ? base : fallback;
}

const EXT = { image: 'jpg', video: 'mp4', audio: 'm4a' };

function dateParts(ts) {
  // เวลาไทย (UTC+7)
  const d = new Date(ts + 7 * 3600 * 1000);
  const iso = d.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 19).replace(/:/g, '') };
}

/**
 * สร้าง handler ที่รับ event จาก LINE แล้วเก็บลง store
 * deps: { store, line: { getContent(messageId)->Buffer, getGroupName(id), getMemberName(groupId,userId) }, allowedGroups }
 */
function createHandler({ store, line, allowedGroups = [], log = console }) {
  const groupNames = new Map();

  async function groupFolder(groupId) {
    if (!groupNames.has(groupId)) {
      let name = '';
      try { name = await line.getGroupName(groupId); } catch (e) { log.warn?.('getGroupName:', e.message); }
      groupNames.set(groupId, name);
    }
    const name = groupNames.get(groupId);
    // ใส่ groupId ท้ายชื่อ กันชื่อกลุ่มซ้ำกัน/เปลี่ยนชื่อ
    return `${safeName(name, 'group')}_${groupId.slice(-8)}`;
  }

  return async function handleEvent(ev) {
    if (ev.type !== 'message') return;
    const src = ev.source || {};
    if (src.type !== 'group' && src.type !== 'room') return;
    const groupId = src.groupId || src.roomId;
    if (allowedGroups.length && !allowedGroups.includes(groupId)) return;

    const m = ev.message;
    const { date, time } = dateParts(ev.timestamp);
    const folder = await groupFolder(groupId);

    let sender = '';
    if (src.userId) {
      try { sender = await line.getMemberName(src, src.userId); } catch { /* ไม่มีสิทธิ์/ไม่ได้เป็นเพื่อน ก็ข้ามไป */ }
    }

    const record = {
      ts: new Date(ev.timestamp).toISOString(),
      groupId,
      userId: src.userId || null,
      sender,
      messageId: m.id,
      type: m.type,
    };

    if (m.type === 'text') {
      record.text = m.text;
    } else if (m.type === 'sticker') {
      record.sticker = { packageId: m.packageId, stickerId: m.stickerId };
    } else if (m.type === 'location') {
      record.location = { title: m.title, address: m.address, latitude: m.latitude, longitude: m.longitude };
    } else if (['image', 'video', 'audio', 'file'].includes(m.type)) {
      const buf = await line.getContent(m.id);
      const name = m.type === 'file'
        ? `${time}_${m.id}_${safeName(m.fileName)}`
        : `${time}_${m.id}.${EXT[m.type]}`;
      const rel = `${folder}/${date}/files/${name}`;
      await store.uploadBuffer(rel, buf);
      record.file = rel;
      record.size = buf.length;
    } else {
      return; // ชนิดอื่นที่ไม่รองรับ
    }

    await store.appendText(`${folder}/${date}/messages.jsonl`, JSON.stringify(record) + '\n');
  };
}

module.exports = { createHandler, safeName, dateParts };
