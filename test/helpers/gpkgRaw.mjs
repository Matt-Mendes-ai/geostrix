// TASKS.csv #4794 / #4796 — GeoPackage files GeoStrix's writer does not make (2D, M, mixed geometry types): written with the writer, then
// their geometry blobs replaced with hand-made ones
import initSqlJs from "sql.js";

// type: the ISO WKB code (1 point, 2 line, 3 polygon, 5 multi-line; +1000 Z, +2000 M, +3000 ZM)
export function blob(type, coords, srsId = 26910) {
  const bytes = [];
  const u8 = (v) => bytes.push(v);
  const num = (v, n, set) => { const d = new DataView(new ArrayBuffer(n)); d[set](0, v, true); bytes.push(...new Uint8Array(d.buffer)); };
  const u32 = (v) => num(v, 4, "setUint32"), f64 = (v) => num(v, 8, "setFloat64");
  const pts = (list) => { u32(list.length); list.forEach((p) => p.forEach(f64)); };
  const geom = (t, c) => {
    u8(1); u32(t);
    if (t % 1000 === 1) c.forEach(f64);
    else if (t % 1000 === 2) pts(c);
    else if (t % 1000 === 3) { u32(c.length); c.forEach(pts); }
    else { u32(c.length); c.forEach((part) => geom(t - 3, part)); }
  };
  u8(0x47); u8(0x50); u8(0); u8(1); num(srsId, 4, "setInt32");
  geom(type, coords);
  return Uint8Array.from(bytes);
}

// bytes: a written .gpkg; blobs: one per row of `table`, in fid order
export async function withBlobs(bytes, table, blobs) {
  const db = new (await initSqlJs()).Database(bytes);
  blobs.forEach((b, i) => db.run(`UPDATE "${table}" SET geom = ? WHERE fid = ?;`, [b, i + 1]));
  const out = db.export();
  db.close();
  return out;
}
