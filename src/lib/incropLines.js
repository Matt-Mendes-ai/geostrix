// TASKS.csv #5202 (user-sourced: a Minex 6.5 user, via #5157's coal check) — incrop lines: where each modelled top meets the ground, as
// one Maps line layer. The only incrop view was the predicted geological map, a picture of cells of at least 25 m, where a 1-2 m seam is
// a cell or missing. Here the top's own mesh is contoured at (top - ground) = 0 by marching triangles, so the line is as fine as the
// surface (the layer-cake grid, a GemPy mesh, a faulted piece): no regridding. The layer has a 'unit' field coloured by seam, so the
// Layout legend lists each seam (legendGroups.mapLayerLegendGroups) and the DXF / shapefile / KML exports carry it (overlayExport).
// Loaded on demand by the modelling run. Pure.

export const INCROP_TOOL = "Incrop lines"; // provenance.tool: a rerun replaces its own

const vkey = (v) => `${v[0]},${v[1]},${v[2]}`;
const before = (a, b) => (a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2]);

// vertices: [[x, y, z]] in project coordinates (z up), faces: [[a, b, c]], groundAt(x, y) -> the ground's elevation (NaN off the terrain).
// -> polylines [[[x, y, z], ...]] where the surface crosses the ground (a closed ring repeats its first point). A node exactly on the
// ground counts as above it; a triangle with any node off the terrain is skipped.
export function incropLines(vertices, faces, groundAt) {
  const d = vertices.map((v) => { const g = groundAt(v[0], v[1]); return Number.isFinite(g) && Number.isFinite(v[2]) ? v[2] - g : NaN; });
  const pts = new Map();
  // the crossing on edge a-b (opposite sides), keyed so both triangles sharing the edge (or a node on the ground) get the same key
  const cross = (a, b) => {
    let p = vertices[a], q = vertices[b], dp = d[a], dq = d[b];
    if (!before(p, q)) { [p, q] = [q, p]; [dp, dq] = [dq, dp]; } // the same arithmetic whichever triangle asks
    const t = dp / (dp - dq);
    const key = t <= 0 ? `v${vkey(p)}` : t >= 1 ? `v${vkey(q)}` : `${vkey(p)}|${vkey(q)}`;
    if (!pts.has(key)) pts.set(key, t <= 0 ? [...p] : t >= 1 ? [...q] : [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]);
    return key;
  };
  const segs = [];
  for (const f of faces) {
    const [a, b, c] = f;
    if (!(Number.isFinite(d[a]) && Number.isFinite(d[b]) && Number.isFinite(d[c]))) continue;
    const s = [d[a] >= 0, d[b] >= 0, d[c] >= 0];
    if (s[0] === s[1] && s[1] === s[2]) continue;
    const ks = [];
    if (s[0] !== s[1]) ks.push(cross(a, b));
    if (s[1] !== s[2]) ks.push(cross(b, c));
    if (s[2] !== s[0]) ks.push(cross(c, a));
    if (ks.length === 2 && ks[0] !== ks[1]) segs.push(ks);
  }
  // join the segments where their keys meet
  const at = new Map();
  segs.forEach((s, i) => { for (const k of s) (at.get(k) || at.set(k, []).get(k)).push(i); });
  const used = new Uint8Array(segs.length), lines = [];
  const next = (k) => { for (const j of at.get(k) || []) if (!used[j]) { used[j] = 1; return segs[j][0] === k ? segs[j][1] : segs[j][0]; } return null; };
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const line = [...segs[i]];
    for (let k = next(line[line.length - 1]); k != null; k = line[line.length - 1] === line[0] ? null : next(line[line.length - 1])) line.push(k);
    if (line[line.length - 1] !== line[0]) for (let k = next(line[0]); k != null; k = next(line[0])) line.unshift(k);
    lines.push(line.map((k) => pts.get(k)));
  }
  return lines;
}

const r3 = (v) => Math.round(v * 1000) / 1000;

// entries: [{ unit, color, lines }] (youngest first) -> a Maps line layer, or null when no top has a line. Project data: English.
export function incropLayer(entries, { name }) {
  const withLines = (entries || []).filter((e) => e.lines?.length);
  if (!withLines.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const features = [];
  for (const e of withLines) for (const l of e.lines) {
    let len = 0;
    l.forEach(([x, y], i) => {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (i) len += Math.hypot(x - l[i - 1][0], y - l[i - 1][1]);
    });
    const line = l.map(([x, y, z]) => [r3(x), r3(y), r3(z)]);
    features.push({ geometry: line, parts: [line], attributes: { unit: e.unit, length_m: Math.round(len * 10) / 10 } });
  }
  return {
    name, sourceName: name, geomType: "polyline", hasZ: true, features, fields: ["unit", "length_m"], styleField: "unit", lineWidth: 3, // #5230: Thick, so a first look reads
    categories: withLines.map((e) => ({ value: e.unit, label: e.unit, color: e.color, outline: null, visible: true, count: e.lines.length })),
    color: withLines[0].color, opacity: 1, visible: true, drapeMode: "terrain", elevation: 0, bbox: [x0, y0, x1, y1],
    provenance: { tool: INCROP_TOOL }, crsNote: "the project CRS (made in GeoStrix: where each modelled top meets the ground)",
  };
}
// TASKS.csv #5246 — the newest incrop layer of a project's map layers (a rerun replaces its own, so normally the only one), else null
export const latestIncrop = (mapLayers) => [...(mapLayers || [])].reverse().find((l) => l?.provenance?.tool === INCROP_TOOL) || null;
