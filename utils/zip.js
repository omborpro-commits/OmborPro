'use strict';
const zlib = require('zlib');

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c;
  }
  return t;
})();

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ buf[i]) & 0xFF];
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function u16(n) { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xFFFF, 0); return b; }
function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0, 0); return b; }

function dosDateTime() {
  const d = new Date();
  return {
    time: ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF,
    date: (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF,
  };
}

/**
 * Minimal ZIP — faqat Node.js built-in zlib, hech qanday npm paket kerak emas.
 * @param {Array<{name: string, data: Buffer}>} files
 * @returns {Buffer}
 */
function buildZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const dt = dosDateTime();

  for (const { name, data } of files) {
    const nameB = Buffer.from(name, 'utf8');
    const compressed = zlib.deflateRawSync(data, { level: 6 });
    const crc = crc32(data);

    const localHeader = Buffer.concat([
      Buffer.from([0x50, 0x4B, 0x03, 0x04]),
      u16(20), u16(0), u16(8),
      u16(dt.time), u16(dt.date),
      u32(crc), u32(compressed.length), u32(data.length),
      u16(nameB.length), u16(0),
      nameB,
    ]);

    centralParts.push(Buffer.concat([
      Buffer.from([0x50, 0x4B, 0x01, 0x02]),
      u16(20), u16(20), u16(0), u16(8),
      u16(dt.time), u16(dt.date),
      u32(crc), u32(compressed.length), u32(data.length),
      u16(nameB.length), u16(0), u16(0),
      u16(0), u16(0), u32(0), u32(offset),
      nameB,
    ]));

    localParts.push(localHeader, compressed);
    offset += localHeader.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.concat([
    Buffer.from([0x50, 0x4B, 0x05, 0x06]),
    u16(0), u16(0),
    u16(files.length), u16(files.length),
    u32(centralDir.length), u32(offset),
    u16(0),
  ]);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

module.exports = { buildZip };
