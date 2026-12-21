// TASKS.csv #5298 — point clouds from phone scanning apps (and other tools) saved as PLY: ASCII or binary little-endian, a vertex element with x, y, z
// and optional red, green, blue. Read in lidar.worker.js a slice at a time, 1 point in keepEvery kept (the budget the lidar import offers), never the
// whole file in memory. Faces, normals and other elements are skipped. Written from the public PLY description (Greg Turk, 1994). Pure.
// A phone scan is in its own frame (gravity-aligned, metres, no coordinate system): placeCloud sets it into the project.

export const PLY_SAMPLE_RECORDS = 4096; // points read by inspectPly for the cloud's size before the import (spread over a binary file; the first ones of an ASCII one)
const SLICE = 4 << 20;
const HEAD_MAX = 1 << 16;
const TYPES = { char: ["Int8", 1], int8: ["Int8", 1], uchar: ["Uint8", 1], uint8: ["Uint8", 1], short: ["Int16", 2], int16: ["Int16", 2], ushort: ["Uint16", 2],
  uint16: ["Uint16", 2], int: ["Int32", 4], int32: ["Int32", 4], uint: ["Uint32", 4], uint32: ["Uint32", 4], float: ["Float32", 4], float32: ["Float32", 4],
  double: ["Float64", 8], float64: ["Float64", 8] };
const COLOUR = { red: 0, r: 0, diffuse_red: 0, green: 1, g: 1, diffuse_green: 1, blue: 2, b: 2, diffuse_blue: 2 };

export const isPly = (bytes) => bytes.length >= 4 && bytes[0] === 0x70 && bytes[1] === 0x6c && bytes[2] === 0x79 && (bytes[3] === 0x0a || bytes[3] === 0x0d);

// the header -> { format, version, elements, headerBytes, vertexCount, vertexIndex, props (the vertex's), stride (binary), skipBytes (binary: the
// elements before the vertices), skipLines (ASCII), xyz: [index x3], colour: [index x3] | null, colourScale, hasColour, comments }
export function parsePlyHeader(bytes) {
  if (!isPly(bytes)) throw new Error("This is not a PLY file (it does not start with \"ply\").");
  const n = Math.min(bytes.length, HEAD_MAX);
  let end = -1;
  for (let i = 0; i + 10 <= n; i++) if (bytes[i] === 0x65 && String.fromCharCode(...bytes.subarray(i, i + 10)) === "end_header") { end = i; break; }
  if (end < 0) throw new Error("The PLY header has no end_header in its first 64 kB.");
  let headerBytes = end + 10;
  if (bytes[headerBytes] === 0x0d) headerBytes++;
  if (bytes[headerBytes] === 0x0a) headerBytes++;
  const lines = new TextDecoder().decode(bytes.subarray(0, end)).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let format = null, version = null;
  const elements = [], comments = [];
  for (const l of lines.slice(1)) {
    const w = l.split(/\s+/);
    if (w[0] === "format") { format = w[1]; version = w[2]; }
    else if (w[0] === "comment" || w[0] === "obj_info") comments.push(l.slice(w[0].length + 1));
    else if (w[0] === "element") elements.push({ name: w[1], count: Number(w[2]), props: [] });
    else if (w[0] === "property") {
      const el = elements[elements.length - 1];
      if (!el) throw new Error("The PLY header has a property before any element.");
      if (w[1] === "list") el.props.push({ name: w[4], list: true, countType: w[2], type: w[3] });
      else if (!TYPES[w[1]]) throw new Error(`The PLY header has a property of an unknown type: ${w[1]}.`);
      else el.props.push({ name: w[2], type: w[1] });
    }
  }
  if (format === "binary_big_endian") throw new Error("This PLY file is binary big-endian, which GeoStrix does not read: save it as binary little-endian or ASCII.");
  if (format !== "ascii" && format !== "binary_little_endian") throw new Error(`The PLY format "${format}" is not one GeoStrix reads.`);
  const vertexIndex = elements.findIndex((e) => e.name === "vertex");
  if (vertexIndex < 0) throw new Error("The PLY file has no vertex element: no points to read.");
  const v = elements[vertexIndex], props = v.props;
  if (props.some((p) => p.list)) throw new Error("The PLY vertices have a list property, which GeoStrix does not read.");
  const xyz = ["x", "y", "z"].map((k) => props.findIndex((p) => p.name === k));
  if (xyz.some((k) => k < 0)) throw new Error("The PLY vertices need x, y and z.");
  const colour = [-1, -1, -1];
  props.forEach((p, k) => { const c = COLOUR[p.name]; if (c !== undefined && colour[c] < 0) colour[c] = k; });
  const hasColour = colour.every((k) => k >= 0);
  const ct = hasColour ? props[colour[0]].type : null;
  const colourScale = !hasColour ? 1 : ct === "float" || ct === "float32" || ct === "double" || ct === "float64" ? 255 : ct === "ushort" || ct === "uint16" ? 1 / 257 : 1;
  let stride = 0, skipBytes = 0, skipLines = 0;
  const offsets = [];
  for (const p of props) { offsets.push(stride); stride += TYPES[p.type][1]; }
  for (const e of elements.slice(0, vertexIndex)) {
    if (format === "ascii") { skipLines += e.count; continue; }
    if (e.props.some((p) => p.list)) throw new Error(`The PLY element "${e.name}" before the vertices has a list property: its size is unknown, so the vertices cannot be found.`);
    skipBytes += e.count * e.props.reduce((s, p) => s + TYPES[p.type][1], 0);
  }
  return { format, version, elements, comments, headerBytes, vertexIndex, vertexCount: v.count, props, offsets, stride, skipBytes, skipLines, xyz, colour: hasColour ? colour : null, colourScale, hasColour };
}

const getter = (dv, type) => { const [k] = TYPES[type]; return (o) => dv[`get${k}`](o, true); };
const packRgb = (r, g, b, s) => (Math.max(0, Math.min(255, Math.round(r * s))) << 16) | (Math.max(0, Math.min(255, Math.round(g * s))) << 8) | Math.max(0, Math.min(255, Math.round(b * s)));

function boxOf() { return { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }; }
function grow(b, x, y, z) {
  if (x < b.min[0]) b.min[0] = x; if (x > b.max[0]) b.max[0] = x;
  if (y < b.min[1]) b.min[1] = y; if (y > b.max[1]) b.max[1] = y;
  if (z < b.min[2]) b.min[2] = z; if (z > b.max[2]) b.max[2] = z;
}

// the points of a PLY, one at a time: each(x, y, z, rgb | -1) for record i in [from, to); stops early when each returns false. ASCII files are read from the
// start (a line has no fixed size). src: { size, read(a, b) -> Uint8Array }
async function forEachPoint(src, h, each, { from = 0, to = h.vertexCount, onProgress = null } = {}) {
  const [ix, iy, iz] = h.xyz, col = h.colour;
  if (h.format === "binary_little_endian") {
    const start = h.headerBytes + h.skipBytes, R = h.stride, per = Math.max(1, Math.floor(SLICE / R));
    const ox = h.offsets[ix], oy = h.offsets[iy], oz = h.offsets[iz];
    const tx = h.props[ix].type, ty = h.props[iy].type, tz = h.props[iz].type, tc = col ? h.props[col[0]].type : null, oc = col ? col.map((k) => h.offsets[k]) : null;
    for (let i = from; i < to; i += per) {
      const m = Math.min(per, to - i), u = await src.read(start + i * R, start + (i + m) * R);
      if (u.length < m * R) throw new Error("The PLY file ends before its last point: it may be cut short.");
      const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), gx = getter(dv, tx), gy = getter(dv, ty), gz = getter(dv, tz), gc = tc ? getter(dv, tc) : null;
      for (let k = 0; k < m; k++) {
        const o = k * R, rgb = gc ? packRgb(gc(o + oc[0]), gc(o + oc[1]), gc(o + oc[2]), h.colourScale) : -1;
        if (each(gx(o + ox), gy(o + oy), gz(o + oz), rgb) === false) return;
      }
      onProgress?.((i + m) / h.vertexCount);
    }
    return;
  }
  const dec = new TextDecoder();
  let rest = "", line = 0, i = 0;
  const handle = (l) => {
    if (line++ < h.skipLines) return true;
    if (i >= to) return false;
    const w = l.trim().split(/\s+/);
    if (w.length < h.props.length) return true; // a blank or short line
    const ok = i >= from ? each(Number(w[ix]), Number(w[iy]), Number(w[iz]), col ? packRgb(Number(w[col[0]]), Number(w[col[1]]), Number(w[col[2]]), h.colourScale) : -1) : true;
    i++;
    return ok !== false;
  };
  for (let p = h.headerBytes; p < src.size; p += SLICE) {
    const text = rest + dec.decode(await src.read(p, Math.min(src.size, p + SLICE)), { stream: p + SLICE < src.size });
    const ls = text.split("\n");
    rest = ls.pop();
    for (const l of ls) if (!handle(l)) return;
    onProgress?.(Math.min(1, i / h.vertexCount));
  }
  if (rest.trim()) handle(rest);
}

// the header and a sample of the points (their box: the cloud's size, shown before the import) -> { kind: "PLY", header, sampleBox, sampled }
export async function inspectPly(src) {
  const h = parsePlyHeader(await src.read(0, Math.min(src.size, HEAD_MAX)));
  const box = boxOf();
  let sampled = 0;
  const add = (x, y, z) => { if (x === x && y === y && z === z) { grow(box, x, y, z); sampled++; } };
  if (h.format === "binary_little_endian" && h.vertexCount > PLY_SAMPLE_RECORDS) {
    const runs = 64, per = Math.floor(PLY_SAMPLE_RECORDS / runs);
    for (let r = 0; r < runs; r++) { const from = Math.floor((r * (h.vertexCount - per)) / (runs - 1)); await forEachPoint(src, h, add, { from, to: from + per }); }
  } else await forEachPoint(src, h, add, { to: Math.min(h.vertexCount, PLY_SAMPLE_RECORDS) });
  return { kind: "PLY", header: h, sampleBox: box, sampled };
}

// every point, 1 in keepEvery kept so at most `target` remain -> { cloud: { n, x, y, z, rgb (packed 0xRRGGBB, Uint32Array) | null }, seen, keepEvery, box }
// (the box of every point read). info: inspectPly's (read again when null)
export async function readPly(src, info, { target = 100000 } = {}, { onProgress = null } = {}) {
  const h = (info || (await inspectPly(src))).header;
  const keepEvery = Math.max(1, Math.ceil(h.vertexCount / Math.max(1, target)));
  const cap = Math.ceil(h.vertexCount / keepEvery);
  const x = new Float64Array(cap), y = new Float64Array(cap), z = new Float64Array(cap), rgb = h.hasColour ? new Uint32Array(cap) : null;
  const box = boxOf();
  let n = 0, seen = 0, k = 0;
  await forEachPoint(src, h, (px, py, pz, c) => {
    if (!(px === px && py === py && pz === pz)) return; // a NaN coordinate: skipped
    grow(box, px, py, pz); seen++;
    if (k++ % keepEvery === 0 && n < cap) { x[n] = px; y[n] = py; z[n] = pz; if (rgb) rgb[n] = c; n++; }
  }, { onProgress });
  return { cloud: { n, x: x.subarray(0, n), y: y.subarray(0, n), z: z.subarray(0, n), rgb: rgb ? rgb.subarray(0, n) : null }, seen, keepEvery, box };
}

// ---- into the project ----------------------------------------------------------------------------------------------------------------------------
// placement: "phone-y" (a phone scan, Y up: x east, y up, -z the scan's north), "phone-z" (Z up: x east, y north, z up), "as-is" (in the project's
// coordinates already). The scan's east / north / up, from its own frame
function enu(placement, x, y, z) { return placement === "phone-y" ? [x, -z, y] : [x, y, z]; }

// the cloud's size along east, north and up (metres in the file), from a box in the file's frame
export function cloudSize(box, placement) {
  const a = enu(placement, box.min[0], box.min[1], box.min[2]), b = enu(placement, box.max[0], box.max[1], box.max[2]);
  return [0, 1, 2].map((k) => Math.abs(b[k] - a[k]));
}

// a cloud (readPly's) into the project -> { n, x, y, z } (new arrays). A phone scan: its box centre goes to `centre` (project coordinates), turned by
// headingDeg (the true bearing of the scan's north axis; 0 = taken as true north). unitFactor: the file's metres into the project's linear unit.
export function placeCloud(cloud, box, { placement = "phone-y", centre = { x: 0, y: 0, z: 0 }, headingDeg = 0, unitFactor = 1 } = {}) {
  const n = cloud.n, X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
  if (placement === "as-is") {
    for (let i = 0; i < n; i++) { X[i] = cloud.x[i] * unitFactor; Y[i] = cloud.y[i] * unitFactor; Z[i] = cloud.z[i] * unitFactor; }
    return { n, x: X, y: Y, z: Z };
  }
  const lo = enu(placement, box.min[0], box.min[1], box.min[2]), hi = enu(placement, box.max[0], box.max[1], box.max[2]);
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  const t = (headingDeg * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t);
  for (let i = 0; i < n; i++) {
    const [e0, n0, u0] = enu(placement, cloud.x[i], cloud.y[i], cloud.z[i]), e = e0 - c[0], no = n0 - c[1];
    X[i] = centre.x + (e * cs + no * sn) * unitFactor;
    Y[i] = centre.y + (-e * sn + no * cs) * unitFactor;
    Z[i] = centre.z + (u0 - c[2]) * unitFactor;
  }
  return { n, x: X, y: Y, z: Z };
}

// TASKS.csv #5298 — where a phone scan goes by default when the 3D view has not been open this session (it gives its own centre then, lib/viewCentreShare.js):
// about the view's centre, from the camera saved with the project (viewerUiState.camera.target, in scene coordinates about the view's origin, which is the
// collars' mean to within 50 m, #2797); with no holes, the terrain's centre; else null (the box shows 0). Only a starting value: the box shows it to edit
export function plyCentre(target, collars, terrain) {
  const cs = (collars || []).filter((c) => Number.isFinite(c.x + c.y + c.z));
  if (target && cs.length && Number.isFinite(target.x + target.y + target.z)) {
    const m = (k) => cs.reduce((a, c) => a + c[k], 0) / cs.length;
    return { x: m("x") + target.x, y: m("y") - target.z, z: m("z") + target.y };
  }
  const b = terrain?.bbox;
  if (!b) return null;
  const z = terrain.elevations?.[(terrain.gridH >> 1) * terrain.gridW + (terrain.gridW >> 1)];
  return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, z: Number.isFinite(z) ? z : 0 };
}
