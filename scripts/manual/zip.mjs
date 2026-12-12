// TASKS.csv #4329 — a store-only ZIP, byte for byte repeatable (fixed dates, sorted names), for the tutorials' practice files (website/help/files/).
// Used by scripts/build-manual.mjs (writes it; --check compares it) and by test/manual4321.test.mjs (reads it back).
import zlib from "node:zlib";

const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1, DOS_TIME = 0; // 2026-01-01 00:00:00
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };

// files: [{ name, data: Buffer }] -> Buffer
export function makeZip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const f of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const name = Buffer.from(f.name, "utf8"), crc = zlib.crc32(f.data);
    const local = Buffer.concat([u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(DOS_TIME), u16(DOS_DATE), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), name]);
    parts.push(local, f.data);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(DOS_TIME), u16(DOS_DATE), u32(crc), u32(f.data.length), u32(f.data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]));
    offset += local.length + f.data.length;
  }
  const cd = Buffer.concat(central);
  return Buffer.concat([...parts, cd, u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(cd.length), u32(offset), u16(0)]);
}

// Buffer -> [{ name, data }] (store-only archives, as makeZip writes them)
export function readZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < n; i++) {
    const size = buf.readUInt32LE(p + 24), nameLen = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32), at = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const dataAt = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
    out.push({ name, data: buf.subarray(dataAt, dataAt + size) });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}
