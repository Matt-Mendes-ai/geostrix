// TASKS.csv #4620 — Surpac DTM solids and surfaces (.dtm, text). A .dtm holds only triangles; its points are in the string file (.str) named
// on its first line, which Surpac saves beside it. Read here as GeoStrix reads Surpac strings (#4081):
//   .dtm line 1: the header record; its first field names the string file ("pit1.str" or "pit1")
//   .dtm line 2: the axis record (0, ...), not a triangle
//   then:        OBJECT, n        a solid (or a surface)
//                TRISOLATION, n, neighbours=..., validated=..., closed=...   one shell of that object
//                triangle number, point 1, point 2, point 3, neighbour 1, 2, 3, ...
//                END
//   point numbers count every record of the .str after its two header records, from 1, null records (string number 0, a segment end) included:
//   Surpac's file format notes, Appendix D (TASKS.csv #5376, reported by Michael Headlam, GitHub issue 28). The END record is not a point.
//   A triangle's points are read 1, 3, 2: the file gives Y before X, and going to east, north turns the facing round (outward stays outward).
// Binary .dtm / .str files (Surpac can save either) are refused with the way out. Pure: text in, the solid parts importSolidFile takes out
// ({ parts: [{ layer, positions: Float64Array (world E, N, Z), indices: Uint32Array }], triangleCount, vertexCount, format, note }).

import { t as tr } from "./i18n.js"; // TASKS.csv #5891
const isBinary = (text) => /\u0000/.test(String(text || "").slice(0, 4096));

// the string file the .dtm names (with .str added when the header leaves it off); null when the header names none
export function surpacDtmStrName(text) {
  const first = String(text || "").split(/\r\n|\r|\n/, 1)[0] || "";
  const f = first.split(",")[0].trim().replace(/^.*[\\/]/, "");
  if (!f) return null;
  return /\.str$/i.test(f) ? f : `${f}.str`;
}

// a .dtm by name and content: an axis record on line 2, then OBJECT / TRISOLATION or triangle records
export const isSurpacDtm = (text, name = "") => {
  if (!/\.dtm$/i.test(name) || isBinary(text)) return false;
  const lines = String(text || "").slice(0, 4000).split(/\r\n|\r|\n/);
  return lines.length >= 3 && /^\s*0\s*,/.test(lines[1] || "");
};

// -> { strName, objects: [{ id, shells: [{ id, closed, faces: number[] (1-based point numbers, three a triangle) }] }], skipped }
export function parseSurpacDtm(text) {
  if (isBinary(text)) throw new Error(tr("binary file: save it as text in Surpac"));
  const lines = String(text || "").split(/\r\n|\r|\n/);
  const objects = [];
  let obj = null, shell = null, skipped = 0;
  const newObj = (id) => { obj = { id, shells: [] }; objects.push(obj); shell = null; };
  const newShell = (id, closed) => { if (!obj) newObj(1); shell = { id, closed, faces: [] }; obj.shells.push(shell); };
  for (let i = 2; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    const f = l.split(",").map((s) => s.trim());
    const key = f[0].toUpperCase();
    if (key === "END") break;
    if (key === "OBJECT") { newObj(Number(f[1]) || objects.length + 1); continue; }
    if (key === "TRISOLATION") {
      const closed = f.slice(2).find((v) => /^closed\s*=/i.test(v));
      newShell(Number(f[1]) || (obj ? obj.shells.length + 1 : 1), closed ? /=\s*(yes|true)/i.test(closed) : null);
      continue;
    }
    const a = Number(f[1]), b = Number(f[2]), c = Number(f[3]);
    if (!Number.isInteger(a) || !Number.isInteger(b) || !Number.isInteger(c) || a < 1 || b < 1 || c < 1) { skipped++; continue; }
    if (!shell) newShell(1, null); // a plain DTM surface with no OBJECT / TRISOLATION records
    shell.faces.push(a, b, c);
  }
  return { strName: surpacDtmStrName(text), objects: objects.filter((o) => o.shells.some((s) => s.faces.length)), skipped };
}

// the .str's points in file order -> Float64Array (E, N, Z); a string record is: string number, Y (northing), X (easting), Z, descriptions
export function surpacStrPoints(text) {
  if (isBinary(text)) throw new Error(tr("binary file: save it as text in Surpac"));
  const lines = String(text || "").split(/\r\n|\r|\n/);
  const out = [];
  for (let i = 2; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    const f = l.split(",");
    const sn = Number(f[0]);
    if (sn === 0 && f.some((v) => /^\s*END\s*$/i.test(v))) break;
    // #5376 — a null or unreadable record is no point a triangle can use, but it takes its number
    if (!Number.isFinite(sn) || sn === 0) { out.push(NaN, NaN, NaN); continue; }
    const y = Number(f[1]), x = Number(f[2]), z = Number(f[3]);
    // an unreadable point still takes its number, so the triangles after it keep pointing at the right points
    out.push(Number.isFinite(x) ? x : NaN, Number.isFinite(y) ? y : NaN, f[3]?.trim() && Number.isFinite(z) ? z : NaN); // #5686 — a missing elevation is not 0
  }
  return Float64Array.from(out);
}

// a parsed .dtm + its .str text -> the parts importSolidFile adds (one per object, its shells together)
export function surpacDtmSolid(dtm, strText, baseName = "Surpac DTM") {
  const pts = surpacStrPoints(strText), nPts = pts.length / 3;
  if (!dtm.objects.length) throw new Error(tr("no triangles in the DTM"));
  let bad = 0, noZ = 0, flat = 0, maxRef = 0;
  const parts = dtm.objects.map((o) => {
    const map = new Map(), local = [], idx = [];
    for (const s of o.shells) {
      for (let k = 0; k + 2 < s.faces.length; k += 3) {
        const tri = [s.faces[k], s.faces[k + 2], s.faces[k + 1]]; // #5376 — facing, see the header
        if (tri[0] === tri[1] || tri[1] === tri[2] || tri[0] === tri[2]) { flat++; continue; }
        if (tri.some((p) => p > nPts || !Number.isFinite(pts[3 * (p - 1)]))) { bad++; maxRef = Math.max(maxRef, ...tri); continue; }
        if (tri.some((p) => !Number.isFinite(pts[3 * (p - 1) + 2]))) { noZ++; continue; } // #5686
        for (const p of tri) {
          let j = map.get(p);
          if (j === undefined) { j = local.length / 3; map.set(p, j); local.push(pts[3 * (p - 1)], pts[3 * (p - 1) + 1], pts[3 * (p - 1) + 2]); }
          idx.push(j);
        }
      }
    }
    return { layer: dtm.objects.length > 1 ? `object ${o.id}` : baseName, positions: Float64Array.from(local), indices: Uint32Array.from(idx), shells: o.shells.length };
  }).filter((p) => p.indices.length);
  // every triangle pointing past the string file's points: the wrong .str, or one saved again after the DTM
  if (!parts.length && noZ) throw new Error(tr("no elevations in its string file")); // #5686
  if (!parts.length) throw new Error(tr("not this DTM's string file ({b} points, {a} needed)", { a: maxRef, b: nPts }));
  const triangleCount = parts.reduce((s, p) => s + p.indices.length / 3, 0);
  const shells = parts.reduce((s, p) => s + p.shells, 0);
  // one wording for one or many (#1116: no plural endings glued on)
  const note = [`objects: ${parts.length}, trisolations: ${shells}`,
    bad ? `triangles skipped (points missing from the string file): ${bad}` : "",
    noZ ? `triangles skipped (a corner with no elevation): ${noZ}` : "",
    flat ? `triangles left out (a corner repeated): ${flat}` : "",
    dtm.skipped ? `unreadable records: ${dtm.skipped}` : ""].filter(Boolean).join(", ");
  return { parts: parts.map(({ shells: _s, ...p }) => p), triangleCount, vertexCount: parts.reduce((s, p) => s + p.positions.length / 3, 0), format: "Surpac DTM", note, skippedTriangles: bad + noZ };
}
