// TASKS.csv #5357 — a cross-section as DXF, one layer per kind. Two files from one drawing: "section" is the flat profile (X along the line from A,
// Y elevation or grid RL, metres, 1:1); "3d" is the same drawing stood on the section line in project coordinates (all three axes in the project's
// own units). Both are projections onto the section plane. Input: the section window's data (hidden ribbons already out), its drawn contacts, its
// label switches, grade-label mode and hole numbers (#5356). Export file text is English. $INSUNITS (#5752): all three axes share one unit here, so it is true and the file says it; NOTES says it too.
import { buildDXF, dxfCrs, sanitizeLayerName } from "./dxf.js";
import { resultText } from "./detectionLimit.js";
import { gradeText } from "./gradeText.js";
import { labelShow } from "./sectionLabelKinds.js";
import { numberChoice } from "./sectionNumbers.js";
import { sectionIntercepts, sectionAssayRows } from "./sectionIntercepts.js";
import { localDate } from "./localDate.js"; // TASKS.csv #5871

export const MAX_BLOCK_OUTLINES = 20000; // past this a block model is left out whole and NOTES says so: a part of one would read as all of it
const US_FT = 1200 / 3937, INT_FT = 0.3048;
const PREFIX = { litho: "LITH", alt: "ALT", vein: "VEIN", breccia: "BRECCIA", weath: "WEATH", formation: "FORMATION", structzone: "STRUCTZONE",
  geotech: "RQD", recovery: "RECOVERY", sg: "SG", litho_gc: "LITH_GC", alt_gc: "ALT_GC", mnlgy: "MNLGY", magsusc: "MAGSUSC" };
const D2R = Math.PI / 180;
// a row with no code or value draws nothing (its label reads "Lithology: undefined")
const blank = (v) => v == null || ["", "null", "undefined"].includes(String(v).trim());

// TASKS.csv #5752 — DXF's code for the file's one unit: metres, US survey foot (21) or international foot (2); none for any other
const insUnitsOf = (u) => (u === 1 ? 6 : Math.abs(u - US_FT) < 1e-10 ? 21 : Math.abs(u - INT_FT) < 1e-10 ? 2 : null);
const unitsName = (u) => (u === 1 ? "metres" : Math.abs(u - US_FT) < 1e-10 ? "US survey feet" : Math.abs(u - INT_FT) < 1e-10 ? "international feet" : `map units of ${u} m`);
const niceStep = (span, n) => { const raw = span / n || 1, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw); };

// the point at a depth along a hole's trace [{ x, y, z, md }]; null outside it
function traceAt(trace, md) {
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1], b = trace[i];
    if (md >= a.md - 1e-9 && md <= b.md + 1e-9) { const f = b.md > a.md ? (md - a.md) / (b.md - a.md) : 0; return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, md }; }
  }
  return null;
}
function traceBetween(trace, from, to) {
  if (!trace?.length) return [];
  const lo = Math.max(from, trace[0].md), hi = Math.min(to, trace[trace.length - 1].md);
  if (!(hi > lo)) return [];
  return [traceAt(trace, lo), ...trace.filter((p) => p.md > lo && p.md < hi), traceAt(trace, hi)];
}

// a line of [l, z] points cut to lo <= l <= hi, as the pieces inside
function withinL(pts, lo, hi) {
  const out = [];
  let run = null;
  for (let i = 1; i < pts.length; i++) {
    const [l0, z0] = pts[i - 1], [l1, z1] = pts[i];
    let t0 = 0, t1 = 1;
    if (l0 === l1) { if (l0 < lo || l0 > hi) { run = null; continue; } } else {
      const a = (lo - l0) / (l1 - l0), b = (hi - l0) / (l1 - l0);
      t0 = Math.max(0, Math.min(a, b)); t1 = Math.min(1, Math.max(a, b));
      if (t0 > t1) { run = null; continue; }
    }
    const at = (t) => [l0 + (l1 - l0) * t, z0 + (z1 - z0) * t];
    if (!run || t0 > 0) out.push((run = [at(t0)]));
    run.push(at(t1));
    if (t1 < 1) run = null;
  }
  return out;
}

// segments [l0, z0, l1, z1] joined end to end into lines
export function chainSegments(segs) {
  const key = (l, z) => `${Math.round(l * 1000)},${Math.round(z * 1000)}`, ends = new Map(), used = new Array(segs.length).fill(false);
  segs.forEach((s, i) => { for (const k of [key(s[0], s[1]), key(s[2], s[3])]) (ends.get(k) || ends.set(k, []).get(k)).push(i); });
  const lines = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const line = [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]];
    for (const side of ["push", "unshift"]) {
      for (;;) {
        const [l, z] = side === "push" ? line[line.length - 1] : line[0], k = key(l, z);
        const j = (ends.get(k) || []).find((n) => !used[n]);
        if (j == null) break;
        used[j] = true;
        const s = segs[j];
        line[side](key(s[0], s[1]) === k ? [s[2], s[3]] : [s[0], s[1]]);
      }
    }
    lines.push(line);
  }
  return lines;
}

// distance along the section <-> plan position, and the way the drawing faces there: the one place a section along a bent line (#3678) replaces
export function sectionLine(s) {
  const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1, ux = (s.bx - s.ax) / len, uy = (s.by - s.ay) / len;
  return {
    length: len,
    along: (x, y) => (x - s.ax) * ux + (y - s.ay) * uy,
    planAt: (l) => [s.ax + ux * l, s.ay + uy * l],
    normalAt: () => [uy, -ux, 0], // towards the reader, who has A on the left
    azimuth: Number(s.azimuth ?? (Math.atan2(ux, uy) / D2R + 360) % 360),
  };
}

const signed = (v) => `${Math.round(v) > 0 ? "+" : ""}${Math.round(v) || 0}`;

export function sectionDxf(input, { mode = "section", contacts = [], labels = null, gradeLabels = null, numberKeep = null, numbersOmitted = 0, date = new Date() } = {}) {
  const side = input.compare?.[0], data = side ? { ...input, ...side.draw } : input; // Compare draws A over B: side A is the file
  const s = data.section, u = s.unitM || 1; // metres in one map unit: distances along the line are map units, depths and elevations metres
  const plan = sectionLine(s), { along } = plan, len = plan.length;
  const show = labelShow(labels, (data.holes || []).length), nameAt = labels?.mode || "collar"; // the window's Labels menu
  const flat = mode !== "3d", rl = flat ? data.rlOffset || 0 : 0;
  const metres = flat ? 1 : u; // metres in one unit of the file
  const at = flat ? (l, z) => [l * u, z + rl] : (l, z) => [...plan.planAt(l), z / u];
  const h = Math.max((len * u) / 250, 0.5); // text height, metres
  const height = +(h / metres).toFixed(3);

  const holes = data.holes || [], byId = new Map(holes.map((o) => [o.hole_id, o]));
  const runsOf = (o) => o.runs || (o.trace.length ? [[o.trace[0].md, o.trace[o.trace.length - 1].md]] : []);
  const lz = (p) => [along(p.x, p.y), p.z];
  // the frame, as the window has it: A to B, widened to the holes' runs inside the buffer unless a length was typed
  let lo = 0, hi = len;
  if (!(s.lengthM > 0)) {
    for (const o of holes) for (const [a, b] of runsOf(o)) for (const p of traceBetween(o.trace, a, b)) { const l = along(p.x, p.y); lo = Math.min(lo, l); hi = Math.max(hi, l); }
    const m = 0.02 * (hi - lo); if (lo < 0) lo -= m; if (hi > len) hi += m;
  }

  const features = [], layers = new Map(), taken = new Set();
  // a layer keeps its name as typed (sanitizeLayerName, TASKS.csv #1946); two that would come out the same, capitals aside, are kept apart
  const layer = (wanted) => {
    if (layers.has(wanted)) return layers.get(wanted);
    const base = sanitizeLayerName(wanted);
    let name = base;
    for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${base.slice(0, 250)}_${k}`;
    taken.add(name.toLowerCase()); layers.set(wanted, name);
    return name;
  };
  let zMin = Infinity, zMax = -Infinity;
  const seen = (z) => { zMin = Math.min(zMin, z); zMax = Math.max(zMax, z); };
  const line = (name, pts, color = null) => {
    for (const piece of withinL(pts, lo, hi)) {
      piece.forEach(([, z]) => seen(z));
      features.push({ geometry: piece.map(([l, z]) => at(l, z)), attributes: { layer: layer(name), color } });
    }
  };
  const put = (name, l, z, text, color = null, extra = null) => features.push({ geometry: [at(l, z)], text, height, normal: flat ? null : plan.normalAt(l), ...extra, attributes: { layer: layer(name), color } });
  const inFrame = (l) => l >= lo - 1e-9 && l <= hi + 1e-9;
  const label = (name, l, z, text, color, extra) => { if (inFrame(l)) { seen(z); put(name, l, z, text, color, extra); } };
  const wide = (text) => String(text).length * 0.7 * h; // metres a text takes: what stands beside a hole is set out past what is already there
  const reach = new Map(), reachTo = (hole, side, m) => { const k = `${side}|${hole}`; if (m > (reach.get(k) || 0)) reach.set(k, m); };

  // ground, split where the terrain has a gap
  const ground = data.elevationProfile || [];
  if (ground.length > 1) {
    const steps = ground.slice(1).map((p, i) => p.d - ground[i].d).sort((a, b) => a - b), usual = steps[steps.length >> 1];
    let piece = [];
    for (const p of ground) {
      if (piece.length && p.d - piece[piece.length - 1][0] > 1.5 * usual) { line("GROUND", piece); piece = []; }
      piece.push([p.d, p.z]);
    }
    line("GROUND", piece);
    const last = ground[ground.length - 1];
    if (show.ground) label("GROUND", Math.min(last.d, hi), last.z + h, data.groundSource ? `Ground surface (${data.groundSource})` : "Ground surface", null, { right: true });
  }

  for (const o of holes) {
    const pieces = runsOf(o).map(([a, b]) => traceBetween(o.trace, a, b)).filter((p) => p.length);
    pieces.forEach((pts) => line("HOLE_TRACE", pts.map(lz)));
    const inside = pieces.flat().filter((p) => inFrame(along(p.x, p.y)));
    if (!inside.length) continue;
    const first = inside[0], last = inside[inside.length - 1], l0 = along(first.x, first.y), l1 = along(last.x, last.y);
    const atEnd = last.md >= o.trace[o.trace.length - 1].md - 1e-6;
    if (show.ids && nameAt !== "end") label("HOLE_NAME", l0, first.z + h, String(o.hole_id));
    if (show.offsets && o.minOffset != null) {
      const a = o.minOffset * u, b = o.maxOffset * u;
      label("HOLE_NAME", l0, first.z + 2.6 * h, `${Math.abs(b - a) < 0.5 ? signed(a) : `${signed(a)} to ${signed(b)}`} m off the line`);
    }
    if (show.ids && nameAt !== "collar") label("HOLE_NAME", l1, last.z - 1.5 * h, String(o.hole_id));
    if (show.eoh && atEnd) label("HOLE_NAME", l1, last.z - 3 * h, `EOH ${Math.round(last.md)} m`);
    if (show.ticks) {
      for (let md = 50; md < o.trace[o.trace.length - 1].md - 5; md += 50) {
        const p = traceAt(o.trace, md);
        if (!p || !(o.runs || [[0, Infinity]]).some(([a, b]) => md >= a && md <= b)) continue;
        const l = along(p.x, p.y);
        line("HOLE_TRACE", [[l - (0.5 * h) / u, p.z], [l + (0.5 * h) / u, p.z]]);
        label("HOLE_TRACE", l - (0.8 * h) / u, p.z, String(md), null, { right: true });
      }
    }
  }

  const across = (h * 0.6) / u; // beside the trace, in map units
  for (const iv of data.intervals || []) {
    const pts = traceBetween(byId.get(iv.hole_id)?.trace, iv.from, iv.to);
    const shown = String(iv.label || ""), cut = shown.indexOf(": ");
    const code = "code" in iv ? iv.code : cut >= 0 ? shown.slice(cut + 2) : shown;
    if (!pts.length || blank(code)) continue;
    const log = PREFIX[iv.layer] || (cut >= 0 ? shown.slice(0, cut) : String(iv.layer || "LOG"));
    const numeric = Number.isFinite(Number(code)); // a number is a reading, not a code: one layer for the log
    const name = numeric ? log : `${log}_${code}`;
    line(name, pts.map(lz), iv.color);
    const mid = traceAt(byId.get(iv.hole_id).trace, Math.max(byId.get(iv.hole_id).trace[0].md, (iv.from + iv.to) / 2));
    if (mid) { label(name, along(mid.x, mid.y) + across, mid.z, String(code), iv.color); reachTo(iv.hole_id, 1, 0.6 * h + wide(code)); }
  }

  // assays: a lane per element beside the trace towards B, a bar to the highest value here and every shown value as text, or (the window's
  // other grade label) the best intercepts
  const points = data.points || [], assayBelow = data.assayBelow || [];
  const intercepts = gradeLabels?.mode === "intercepts" ? sectionIntercepts(sectionAssayRows(data), { cutoffs: gradeLabels.cutoffs || {}, holes: data.holes }) : [];
  const valueText = (a) => `${resultText({ values: { [a.sym]: a.value }, qualifiers: a.q ? { [a.sym]: a.q } : undefined }, a.sym, gradeText)}${a.u ? ` ${a.u}` : ""}${a.pxrf ? " (pXRF)" : ""}`;
  const top = new Map(), widest = []; // per element: the value of the longest bar (6 text heights); per lane: its widest text
  const laneOf = new Map();
  for (const p of points) {
    if (!p.assay) continue;
    const a = p.assay, idx = a.idx || 0;
    laneOf.set(a.sym, idx);
    if (a.value > (top.get(a.sym) || 0)) top.set(a.sym, a.value);
    if (show.grades && !intercepts.length) widest[idx] = Math.max(widest[idx] || 0, wide(valueText(a)) + 0.6 * h);
  }
  if (show.grades) for (const c of intercepts) widest[laneOf.get(c.sym) || 0] = Math.max(widest[laneOf.get(c.sym) || 0] || 0, wide(c.outside ? `${c.text} (part outside the section)` : c.text) + 1.6 * h);
  const lanes = [...laneOf.values()].reduce((n, i) => Math.max(n, i + 1), 0);
  const laneStart = []; // metres from the trace
  for (let i = 0, at0 = 0; i < lanes; i++) { laneStart[i] = at0; at0 += 6 * h + (widest[i] || 0) + 1.5 * h; }
  // across a piece of trace, towards B (side 1) or A (-1): the unit normal in metres, and a point that far out
  const across2 = (pts, mid, side) => {
    const tl = along(pts[pts.length - 1].x, pts[pts.length - 1].y) - along(pts[0].x, pts[0].y), tz = pts[pts.length - 1].z - pts[0].z, tn = Math.hypot(tl * u, tz) || 1;
    let nl = -tz / tn, nz = (tl * u) / tn;
    if (nl * side < 0 || (Math.abs(nl) < 1e-9 && side < 0)) { nl = -nl; nz = -nz; }
    const l = along(mid.x, mid.y);
    return (m) => [l + (nl * m) / u, mid.z + nz * m];
  };
  for (const p of points) {
    const trace = byId.get(p.hole_id)?.trace;
    if (!trace?.length) continue;
    if (p.assay) {
      const a = p.assay, mid = traceAt(trace, (a.from + a.to) / 2), pts = traceBetween(trace, a.from, a.to);
      if (!mid || !pts.length || a.value == null) continue;
      const name = `ASSAY_${a.sym}`, out = across2(pts, mid, 1), start = laneStart[a.idx || 0];
      const frac = a.f != null ? a.f : Math.max(0, a.value) / (top.get(a.sym) || 1), bar = 6 * h * frac;
      if (bar > 0) line(name, [out(start), out(start + bar)], p.color);
      reachTo(p.hole_id, 1, start + bar);
      if (show.grades && !intercepts.length) {
        const [l, z] = out(start + bar + 0.6 * h);
        label(name, l, z, valueText(a), p.color);
        reachTo(p.hole_id, 1, start + bar + 0.6 * h + wide(valueText(a)));
      }
    } else {
      const mid = traceAt(trace, p.md), shown = String(p.label || ""), cut = shown.indexOf(": "), text = cut >= 0 ? shown.slice(cut + 2) : shown;
      if (!mid || blank(text)) continue;
      label(PREFIX[p.layer] || (cut >= 0 ? shown.slice(0, cut) : "LOG"), along(mid.x, mid.y) + across, mid.z, text, p.color);
      reachTo(p.hole_id, 1, 0.6 * h + wide(text));
    }
  }
  for (const c of intercepts) {
    const from = c.shownFrom ?? c.from, to = c.shownTo ?? c.to; // #5691: the part inside
    const trace = byId.get(c.hole_id)?.trace, pts = traceBetween(trace, from, to), mid = pts.length ? traceAt(trace, (from + to) / 2) : null;
    if (!mid) continue;
    const name = `ASSAY_${c.sym}`, off = (laneStart[laneOf.get(c.sym) || 0] || 0) + 7 * h, end = (p) => across2(pts, p, 1);
    const a = end(pts[0]), b = end(pts[pts.length - 1]);
    line(name, [a(off - 0.6 * h), a(off), b(off), b(off - 0.6 * h)]);
    if (show.grades) { const [l, z] = end(mid)(off + 0.6 * h); const said = c.outside ? `${c.text} (part outside the section)` : c.text; label(name, l, z, said, null); reachTo(c.hole_id, 1, off + 0.6 * h + wide(said)); }
  }

  // the 3D view's mineral bars, where the window draws them: towards A, a lane each
  for (const b of data.mineralBars?.bars || []) {
    const trace = byId.get(b.hole_id)?.trace, lane = data.mineralBars.lanes[b.lane], pts = traceBetween(trace, b.from, b.to);
    if (!lane || !pts.length) continue;
    const out = across2(pts, traceAt(trace, (b.from + b.to) / 2), -1), start = b.lane * 7 * h;
    line(`BARS_${lane.label}`, [out(start), out(start + 6 * h * b.f)], lane.colour);
    reachTo(b.hole_id, -1, start + 6 * h * b.f);
  }

  // TASKS.csv #5356's numbers: the columns chosen in the window and only the values it shows there (numberKeep: its "key|hole|index" ids)
  const chosen = numberChoice(labels), logs = new Map((data.numberLogs || []).map((l) => [l.key, l]));
  for (const [side, keys] of [[-1, chosen.left], [1, chosen.right]]) {
    const used = new Map(); // hole -> metres taken by the inner column
    for (const key of keys) {
      const log = logs.get(key);
      if (!log) continue;
      const byHole = new Map();
      for (const r of log.rows) (byHole.get(r.hole_id) || byHole.set(r.hole_id, []).get(r.hole_id)).push(r);
      for (const [hole, rows] of byHole) {
        const trace = byId.get(hole)?.trace;
        if (!trace?.length) continue;
        const kept = rows.map((r, i) => ({ r, p: traceAt(trace, r.md), id: `${key}|${hole}|${i}` })).filter((c) => c.p && (!numberKeep || numberKeep.has(c.id)) && inFrame(along(c.p.x, c.p.y)));
        if (!kept.length) continue;
        const off = (reach.get(`${side}|${hole}`) || 0) + 1.5 * h + (used.get(hole) || 0), w = kept.reduce((m, c) => Math.max(m, wide(c.r.text)), 0);
        used.set(hole, (used.get(hole) || 0) + w + h);
        for (const c of kept) label("HOLE_NUMBERS", along(c.p.x, c.p.y) + (side * off) / u, c.p.z, String(c.r.text), null, side < 0 ? { right: true } : null);
        const top0 = trace[0];
        label("HOLE_NUMBERS", along(top0.x, top0.y) + (side * (off + w / 2)) / u, top0.z + 4 * h, String(log.head), null, { angle: 90 });
      }
    }
  }

  const tick = 3 * h; // metres either side of the trace
  let noTick = 0; // no orientation, or a plane lying along the section: the window draws a ring
  for (const pl of data.planes || []) {
    const trace = byId.get(pl.hole_id)?.trace, mid = trace?.length ? traceAt(trace, pl.depth) : null;
    const dip = Number.isFinite(pl.apparentDip) ? pl.apparentDip : Number.isFinite(pl.likely) ? pl.likely : null;
    if (!mid) continue;
    if (dip == null) { noTick++; continue; }
    const l = along(mid.x, mid.y), dl = (Math.cos(dip * D2R) * tick) / u, dz = Math.sin(dip * D2R) * tick;
    line(Number.isFinite(pl.apparentDip) ? "STRUCTURE" : "STRUCTURE_ALPHA_ONLY", [[l - dl, mid.z + dz], [l + dl, mid.z - dz]], pl.color);
  }

  // drawn strings on the same layers as the strings DXF (#1057): an outline on its name, the rest on name_kind
  for (const c of contacts) {
    const kind = c.kind || (c.isUpperContact === false ? "string" : "contact");
    const pts = (c.points || []).filter((p) => [p.x, p.y, p.z].every(Number.isFinite)).map(lz);
    if (kind === "outline" && pts.length >= 3) pts.push(pts[0]);
    if (pts.length >= 2) line(kind === "outline" ? c.unit || "unnamed" : `${c.unit || "unnamed"}_${kind}`, pts);
  }

  for (const t of data.surfaceTraces || []) {
    const chains = chainSegments(t.segs || []), name = `SURFACE_${t.name}`;
    chains.forEach((pts) => line(name, pts, t.color));
    const longest = chains.sort((a, b) => b.length - a.length)[0];
    if (show.surfaces && longest) label(name, longest[0][0], longest[0][1] + 0.6 * h, String(t.name), t.color);
  }

  for (const ph of data.plannedHoles || []) {
    if (!ph.trace?.length) continue;
    line("PLANNED", ph.trace.map(lz));
    const end = ph.trace[ph.trace.length - 1];
    if (show.ids) label("PLANNED", along(ph.trace[0].x, ph.trace[0].y), ph.trace[0].z + h, String(ph.name));
    if (show.eoh) label("PLANNED", along(end.x, end.y), end.z - 1.5 * h, `planned EOH ${Math.round(end.md)} m`);
    if (show.surfaces) for (const q of ph.pierces || []) label("PLANNED", along(q.x, q.y) + across, q.z, `${q.name} ${q.md.toFixed(1)} m`);
  }

  const notes = [], leftOut = []; // leftOut: the block models too big to outline, for the window to say
  let outlines = 0;
  for (const slice of data.voxelSlices || []) {
    // cells of one column at different distances off the line fall on the same rectangle: the last one drawn is the one seen
    const cells = new Map();
    for (const r of slice.rects || []) cells.set([r.l0, r.l1, r.z0, r.z1].map((v) => Math.round(v * 100)).join(), r);
    if (outlines + cells.size > MAX_BLOCK_OUTLINES) { leftOut.push(slice.name); notes.push(`Block model "${slice.name}": ${cells.size} cells on this section, left out (more than ${MAX_BLOCK_OUTLINES} outlines).`); continue; }
    outlines += cells.size;
    for (const r of cells.values()) line(`BLOCKS_${slice.name}`, [[r.l0, r.z0], [r.l1, r.z0], [r.l1, r.z1], [r.l0, r.z1], [r.l0, r.z0]], r.color);
  }

  // the grid: elevation (or RL) lines and distance ticks, in round numbers of the file's units
  if (!Number.isFinite(zMin)) { zMin = 0; zMax = 100; }
  const unit = metres === 1 ? "m" : "ft";
  const level = (z) => (z + rl) / metres, height0 = (v) => v * metres - rl;
  const step = niceStep(level(zMax) - level(zMin), 6);
  const bottom = Math.floor(level(zMin) / step) * step, topLevel = Math.ceil(level(zMax) / step) * step;
  for (let v = bottom; v <= topLevel + step / 2; v += step) {
    line("GRID", [[lo, height0(v)], [hi, height0(v)]]);
    put("GRID", lo - (8 * h) / u, height0(v), rl ? `RL ${+v.toFixed(3)}` : `${+v.toFixed(3)} ${unit}`);
  }
  const perUnit = u / metres; // file units in one map unit of distance
  const dStep = niceStep((hi - lo) * perUnit, 8);
  for (let d = Math.ceil((lo * perUnit) / dStep) * dStep; d <= hi * perUnit + 1e-9; d += dStep) {
    const l = d / perUnit;
    line("GRID", [[l, height0(bottom)], [l, height0(bottom) - h]]);
    put("GRID", l, height0(bottom) - 2.5 * h, `${+d.toFixed(3)} ${unit}`);
  }

  const fileUnits = flat ? "metres" : unitsName(u);
  const az = plan.azimuth, crs = dxfCrs(data.project), credit = data.project?.dataCredit ? [`Data credit: ${String(data.project.dataCredit).replace(/\s+/g, " ")}`] : [];
  const end = (x, y) => `E ${x.toFixed(2)}, N ${y.toFixed(2)}`;
  const text = [
    String(data.title || "Cross-section"),
    `GeoStrix cross-section, ${localDate(date)}`,
    flat ? "Flat section drawing: X is the distance along the line from A, Y is elevation. Scale 1:1, no vertical exaggeration."
      : "Section stood on its line in project coordinates. EVERYTHING IS PROJECTED ONTO THE SECTION PLANE: these are not true hole positions.",
    `A: ${end(s.ax, s.ay)}    B: ${end(s.bx, s.by)}`,
    `Azimuth ${az.toFixed(1)} deg, looking ${((az + 270) % 360).toFixed(1)} deg`,
    `Buffer +/- ${+((s.corridor || 0) * u).toFixed(2)} m each side of the line`,
    `CRS: ${crs}${u === 1 ? "" : ` (map units: ${unitsName(u)})`}`,
    `Units: ${fileUnits}${flat && u !== 1 ? " on both axes" : ""}`,
    ...(rl ? [`Y is grid RL = elevation + ${rl}`] : []),
    ...(data.groundSource ? [`Ground: ${data.groundSource}`] : []),
    ...(side ? [`Compare was open: this is side A, ${side.name}.`] : []),
    ...(assayBelow.length ? ["Results under the display minimum are not drawn."] : []),
    ...(numbersOmitted > 0 ? [`Hole numbers left out on screen for lack of room, not in this file either: ${numbersOmitted}.`] : []),
    ...(noTick ? [`Structures with no dip to draw on this section (no orientation, or parallel to it), not drawn: ${noTick}.`] : []),
    "Not in this file: section pictures, the model backdrop, map bands, geophysics points and surface samples.",
    ...notes,
    ...credit,
  ];
  // R12 text is at most 255 characters: a long data credit runs on
  text.flatMap((t) => t.match(/.{1,240}(?:\s|$)|.{1,240}/g) || []).forEach((t, i) => put("NOTES", lo, height0(bottom) - (6 + 1.8 * i) * h, t.trim()));

  const dxf = buildDXF({
    features, geomType: "line", layerOf: (f) => f.attributes.layer, colorOf: (f) => f.attributes.color,
    comment: [`GeoStrix cross-section | units: ${fileUnits} | CRS: ${crs}`, ...credit],
    insUnits: flat ? 6 : insUnitsOf(u), // #5752
  });
  return { dxf, leftOut };
}
