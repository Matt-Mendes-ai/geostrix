// TASKS.csv #1639 (review #1497, Lawyers) — a drill-hole location plan for the Layout: collars as symbols, traces as 0.3 mm lines,
// labels that do not overlap, drawn from the collars at a true map scale and independent of what the 3D scene shows. On Lawyers a
// plan of the 446 holes could not be made: at 1:20,000 the traces were 1 px lines under soils and geophysics, with no collar
// symbol or label. Pure functions; the drawing is components/DrillPlanElement.jsx.

import { holeVisibilityNow } from "./holeVisibilityShare.js"; // TASKS.csv #3605
import { plannedTrace, hasDeviation } from "./plannedTrace.js"; // TASKS.csv #3602
import { collarsMatchingList } from "./holeFilter.js"; // TASKS.csv #2141; #3357 — the 3D View's Holes list rules (exact values, OR within a field)
import { PAGE_PX_PER_PAPER_M, pxPerMetre } from "./pagePxScale.js";
import { desurveyHole, normalizeDesurveyMethod, DESURVEY_METHODS, stationsBend } from "./desurvey.js"; // TASKS.csv #3367 (desurvey.js imports nothing)
import { sheetEnglish } from "./sheetText.js"; // #6046
import { fmtSig3 } from "./numberFormat.js"; // TASKS.csv #3382
import { interceptGradeLength } from "./geochem.js"; // TASKS.csv #5130 — an intercept's grade × length over its sampled metres, as Best intercepts ranks it
import { arrMin, arrMax } from "./arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array
export { PAGE_PX_PER_PAPER_M, pxPerMetre } from "./pagePxScale.js"; // TASKS.csv #3159 — moved there for the startup code

// The hole in plan, straight from the collar's azimuth, dip and length (a survey bends it little at plan scale). Dip may be
// stored positive or negative downwards; 90 (or none) is vertical, a point; 0 is horizontal, a line as long as the hole.
// TASKS.csv #5127 (Codex audit 39, GS-464) — `Math.abs(dip) || 90` read a valid 0 as 90 and drew a horizontal hole as a point
export const collarDipDeg = (c) => { const v = c?.dip; if (v == null || v === "") return null; const d = Number(v); return Number.isFinite(d) ? Math.abs(d) : null; };
export function holePlan(c) {
  const az = ((Number(c.azimuth) || 0) * Math.PI) / 180, dip = ((collarDipDeg(c) ?? 90) * Math.PI) / 180;
  const horiz = (Number(c.length) || 0) * Math.cos(dip);
  return { x0: c.x, y0: c.y, x1: c.x + Math.sin(az) * horiz, y1: c.y + Math.cos(az) * horiz };
}

const finite = (c) => Number.isFinite(c?.x) && Number.isFinite(c?.y);

// TASKS.csv #3367 (review #3195, Galore Creek) — every hole was drawn straight from its collar's planned azimuth and dip (holePlan, #1639):
// on a gyro-surveyed project 25 of 70 traces ended more than 10 m from the surveyed toe (two about 60 m), a vertical hole that drifted 20 m
// was a dot, and a top-down viewport on the same page drew the surveyed paths. A hole with survey stations is drawn along its desurveyed
// path (the project's method), projected to plan; a hole with none, and a planned hole, stay straight. -> Map hole_id -> [[x, y], ...]
// (null with no survey), kept per collars array for its survey and method
const planMemo = new WeakMap();
export function planTraces(collars, survey, method) {
  if (!survey?.length || !collars?.length) return null;
  method = method ?? null; // #5705 — the page passes null, the button undefined: each missed the other's traces and desurveyed every hole again
  const kept = planMemo.get(collars);
  if (kept && kept.survey === survey && kept.method === method) return kept.out;
  const by = new Map();
  for (const st of survey) { const k = String(st.hole_id ?? ""); (by.get(k) || by.set(k, []).get(k)).push(st); }
  const out = new Map();
  for (const c of collars) {
    const stations = by.get(String(c.hole_id ?? ""));
    if (!stations?.length || !finite(c)) continue;
    const t = desurveyHole({ ...c, z: Number.isFinite(c.z) ? c.z : 0 }, stations, method);
    if (t.length > 1) { const path = t.map((q) => [q.x, q.y]); Object.defineProperty(path, "mds", { value: t.map((q) => q.md) }); Object.defineProperty(path, "bent", { value: stationsBend(stations) }) /* #4299 — one station is a straight line, whatever the method */; out.set(String(c.hole_id), path); } // mds: #3858 — where an intercept lies along it
  }
  planMemo.set(collars, { survey, method, out });
  return out;
}
// the sheet's line on how the traces were drawn (English: it is printed with the plan, as the grid caption is). surveyed / straight:
// the drilled holes in the frame drawn each way; planned: planned holes shown; method: the project's desurvey method id
// TASKS.csv #4299 (Kendal review) — a hole with ONE survey station is a straight line from it, not a trace 'along the survey': `one` counts those apart from `surveyed` (the holes whose survey bends)
// sheetText (#6046): a sheet's box says it in the reader's language
export function traceCaption({ surveyed = 0, straight = 0, one = 0, planned = 0, plannedDeviated = 0, method = null } = {}, sheetText = sheetEnglish) { // plannedDeviated: #3602
  const m = sheetText(DESURVEY_METHODS.find((x) => x.id === normalizeDesurveyMethod(method))?.label || "Minimum curvature").toLowerCase();
  const parts = [];
  const noSurvey = sheetText("{n} hole(s) with no survey straight from the collar azimuth and dip", { n: straight }), oneStation = sheetText("{n} hole(s) with one survey station straight from it", { n: one });
  if (surveyed) parts.push([sheetText("Traces along the downhole surveys ({method})", { method: m }), ...(one ? [oneStation] : []), ...(straight ? [noSurvey] : [])].join("; "));
  else if (one) parts.push([oneStation, ...(straight ? [noSurvey] : [])].join("; "));
  else if (straight) parts.push(sheetText("Traces straight from each collar's azimuth and dip (no downhole surveys)"));
  // TASKS.csv #3602 — a planned hole with lift or drift is drawn along its planned trace (as the 3D view, sections and the rig export have it), not straight
  if (planned) parts.push(plannedDeviated >= planned ? sheetText("planned holes along their planned trace (lift / drift)") : plannedDeviated ? sheetText("planned holes along their planned trace where they have lift or drift, else straight from their design") : sheetText("planned holes straight from their design"));
  return parts.join("; ");
}
// TASKS.csv #2141 (review #2013) — a program's location plan in two clicks: the filter takes collar fields too ('year=2024', 'project=Woodjam'),
// the hole-filter grammar of the hole list (#1504); a plain term still matches the hole id ('24-' kept Redgold's RG24-15 22 km north)
// TASKS.csv #3601 (Fireweed rehearsal, Macpass) — a planned hole has no collar fields, so any 'field=value' term dropped every planned hole from
// the plan (the Tom West plan printed without E-A, E-B, E-C). Planned holes (isPlanned) skip the field terms; an id term still picks them.
// TASKS.csv #3605 — vis: the 3D View's checked holes ({ hole_id: false } = hidden), when the element follows them; planned holes are not in it.
export const filterHoles = (collars, filter, vis = null) => {
  let ok = (collars || []).filter(finite);
  if (vis) ok = ok.filter((c) => c.isPlanned || vis[c.hole_id] !== false);
  const f = String(filter || "").trim();
  if (!f) return ok;
  if (!f.includes("=") || !ok.some((c) => c.isPlanned)) return collarsMatchingList(ok, filter);
  const idOnly = f.split(/[,\s]+/).filter((t) => t && !t.includes("=")).join(" ");
  const real = ok.filter((c) => !c.isPlanned), planned = ok.filter((c) => c.isPlanned);
  return [...collarsMatchingList(real, filter), ...(idOnly ? collarsMatchingList(planned, idOnly) : planned)];
};
// TASKS.csv #3601 — 'prospect=Tom West' is read as the field term 'prospect=Tom' and the hole-id term 'West': 0 holes, no word why. When a field
// term followed by a stray word would match holes with a space for the underscore, say so. -> 'prospect=Tom_West' | null
export function filterSuggestion(collars, filter) {
  const toks = String(filter || "").trim().split(/[,\s]+/).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    if (!toks[i].includes("=")) continue;
    let joined = toks[i];
    for (let j = i + 1; j < toks.length && !toks[j].includes("="); j++) {
      joined += "_" + toks[j];
      if (collarsMatchingList((collars || []).filter(finite), joined).length) return joined;
    }
  }
  return null;
}

// The scale (from `presets`, smallest first) and centre that show every hole (collar and trace) inside a w x h px frame with a margin.
// traces: planTraces' Map (#3367) — a surveyed hole is framed along its path
export function fitDrillPlan(collars, w, h, presets = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000], traces = null) {
  const cs = (collars || []).filter(finite);
  if (!cs.length) return null;
  let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
  for (const c of cs) {
    const t = c.isPlanned ? c.planPath : traces?.get(String(c.hole_id)), p = t ? null : holePlan(c); // TASKS.csv #5129 — a planned hole is framed along its planned path (plannedAsCollars), never by a drilled hole's trace of the same id
    for (const [x, y] of t || [[p.x0, p.y0], [p.x1, p.y1]]) { if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
  }
  const spanX = Math.max(1, xmax - xmin), spanY = Math.max(1, ymax - ymin);
  // TASKS.csv #3181 (#3028 (6), review #2876) — the margin each side is 6 % of the frame or 5 mm (about two label heights), whichever is less:
  // 6 % of a 201 x 127 mm frame (12 mm a side) sent a field that 1:150,000 holds with 9 % to spare to 1:200,000
  const marginPx = (5 * PAGE_PX_PER_PAPER_M) / 1000, avail = (side) => side - 2 * Math.min(0.06 * side, marginPx);
  const need = Math.max(spanX / avail(w), spanY / avail(h)) * PAGE_PX_PER_PAPER_M; // the 1:N that just fits
  const scale = presets.find((s) => s >= need) || Math.ceil(need / 1000) * 1000;
  return { scale, centre: { x: (xmin + xmax) / 2, y: (ymin + ymax) / 2 } };
}

// TASKS.csv #2305 (review #2174, WA gold) — a north-south block fitted into a landscape frame printed 36 x 61 mm in a 201 x 127 mm frame at
// 1:20,000, while the same frame turned would hold it at 1:10,000. -> the turned frame's fit when it is a larger scale (a smaller 1:N), else null
export function turnedFrameFit(collars, w, h, presets, traces = null) { // traces: #3367
  const now = fitDrillPlan(collars, w, h, presets, traces), turned = fitDrillPlan(collars, h, w, presets, traces);
  return now && turned && turned.scale < now.scale ? { ...turned, w: h, h: w, from: now.scale } : null;
}

// TASKS.csv #2611 — the corner of a w x h frame for a kw x kh key with the fewest holes under it (top left on a tie; bottom right sits above
// the grid caption). holes: drillPlanGeometry's (ax, ay in frame px). -> { x, y }
// points (TASKS.csv #3376): what the key must not hide, planPoints' collars and traces; without it the collars. -> { x, y, under }: under, the
// holes whose collar or trace lies under the key in that corner (0: none)
// bottomClear: TASKS.csv #3864 (Scottie Gold review) — the plan's own captions (the traces line, the unlabelled-holes note) are printed along the bottom right, and the key taking that corner
// was drawn over them (its last row through 'Traces along the downhole surveys ...'): the key's bottom stops this far above the frame's foot (22 px before, for the grid's labels)
export function emptiestCorner(holes, w, h, kw, kh, points = null, { bottomClear = 22, leftClear = 6 /* #6092 — above the scale's box */ } = {}) {
  const corners = [[6, 6], [w - kw - 6, 6], [6, h - kh - leftClear], [w - kw - 6, h - kh - Math.max(22, bottomClear)]];
  const pts = points || (holes || []).map((hh) => ({ id: hh.id, x: hh.ax, y: hh.ay }));
  const under = ([x, y]) => new Set(pts.filter((p) => p.x >= x && p.x <= x + kw && p.y >= y && p.y <= y + kh).map((p) => p.id)).size;
  const [[x, y], n] = corners.map((c) => [c, under(c)]).sort((a, b) => a[1] - b[1])[0];
  return { x: Math.max(0, x), y: Math.max(0, y), under: n };
}
// TASKS.csv #3376 (review #3195) — the frame points of each hole the key must keep clear of: its collar, its toe, its trace's mid-point and
// every few points of a surveyed path (#3367). -> [{ id, x, y }]
export function planPoints(holes) {
  const out = [];
  for (const hh of holes || []) {
    if (hh.inside === false) continue;
    out.push({ id: hh.id, x: hh.ax, y: hh.ay });
    if (Number.isFinite(hh.bx) && Number.isFinite(hh.by)) out.push({ id: hh.id, x: hh.bx, y: hh.by }, { id: hh.id, x: (hh.ax + hh.bx) / 2, y: (hh.ay + hh.by) / 2 });
    const p = hh.path || [], step = Math.max(1, Math.floor(p.length / 12));
    for (let i = step; i < p.length - 1; i += step) out.push({ id: hh.id, x: p[i][0], y: p[i][1] });
  }
  return out;
}
// TASKS.csv #3376 — a key line wrapped to maxPx (charPx: the width of a character at its size): at '; ' first, then between words.
// The 'Best intercept' key's note set its width at 503 px in a 480 px frame. -> lines
export function wrapKeyText(text, maxPx, charPx) {
  const t = String(text || "").trim();
  if (!t) return [];
  const fits = (s) => s.length * charPx <= maxPx;
  const out = [];
  for (const part of t.split(/;\s+/).map((s, i, a) => (i < a.length - 1 ? `${s};` : s))) {
    let line = "";
    for (const word of part.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next) || !line) line = next;
      else { out.push(line); line = word; }
    }
    if (line) out.push(line);
  }
  return out;
}

// A hole's series: its id without the trailing number (21CCDD042 -> 21CCDD; 21AGBDD043B -> 21AGBDD), the year / prospect / type prefix drill programs use.
// A letter after the number (a re-drill, 21AGBDD043B) stays in its series.
// TASKS.csv #3026 (review #2876, WA iron) — and after a separator too: RHRCMET_0005_A, RHRCMET_0009_A ... were each their own series (125 of
// them on the plan's key); they are RHRCMET.
export const holeSeries = (id) => String(id ?? "").replace(/[-_ ]?\d+(?:[-_ ]?[A-Za-z])?$/, "") || String(id ?? "");
// TASKS.csv #3026 — a key no taller than the frame: the rows that fit (keyLines: its title / note lines; extra: rows listed under it, the
// shapes), the last one saying how many were left out. key: [{ label, ... }] -> the same, or capped with { label, note: true }
export function capPlanKey(key, { frameH, rowPx, keyLines = 0, extra = 0, moreLabel = (n) => `+ ${n} more` }) {
  const fit = Math.floor((frameH - 18) / rowPx) - keyLines - extra;
  if (key.length <= Math.max(fit, 1)) return key;
  const keep = Math.max(fit - 1, 1);
  return [...key.slice(0, keep), { label: moreLabel(key.length - keep), note: true }];
}

// Labels placed greedily (right, left, above, below the collar), each kept only when it overlaps no label already placed and stays
// inside the frame. points: [{ id, x, y }] in frame px. -> { placed: [{ id, x, y, anchor }], skipped }
// TASKS.csv #2686 (split from #2473) — a symbol shape by a collar field (the hole type), together with the colour by grade: the field's
// three commonest values get a square, a triangle and a diamond; every other value, and a hole without the field, keeps the circle, so a
// circle never means two things. -> { shapeOf(holeId) -> shape, key: [{ label, shape, n }] } (key empty when the field is not set)
const SHAPES = ["square", "triangle", "diamond"];
export function drillPlanShapes(collars, field, holeIds = null) {
  if (!field) return { shapeOf: () => "circle", key: [] };
  const want = holeIds ? new Set(holeIds) : null;
  const valueOf = new Map(), counts = new Map();
  for (const c of collars || []) {
    if (want && !want.has(c.hole_id)) continue;
    const v = String(c?.attrs?.[field] ?? "").trim();
    valueOf.set(c.hole_id, v);
    if (v) counts.set(v, (counts.get(v) || 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { numeric: true }));
  const shapeOfValue = new Map(ranked.slice(0, SHAPES.length).map(([v], i) => [v, SHAPES[i]]));
  const key = ranked.slice(0, SHAPES.length).map(([v, n], i) => ({ label: v, shape: SHAPES[i], n }));
  const others = [...valueOf.values()].filter((v) => !shapeOfValue.has(v)).length;
  if (others) key.push({ label: ranked.length > SHAPES.length ? "other / not recorded" : "not recorded", shape: "circle", n: others });
  return { shapeOf: (id) => shapeOfValue.get(valueOf.get(id)) || "circle", key };
}
// the outline of a symbol of radius r at (cx, cy), as an SVG path (the circle is drawn as a <circle>)
// TASKS.csv #3375 — the '×' inside a 'not assayed' ring (or shape), its arms at 0.7 of the radius
export const crossPath = (cx, cy, r) => { const k = r * 0.7; return `M${cx - k},${cy - k}L${cx + k},${cy + k}M${cx - k},${cy + k}L${cx + k},${cy - k}`; };
export function symbolPath(shape, cx, cy, r) {
  if (shape === "square") { const s = r * 0.9; return `M${cx - s},${cy - s}h${2 * s}v${2 * s}h${-2 * s}z`; }
  if (shape === "triangle") { const s = r * 1.25; return `M${cx},${cy - s}L${cx + s * 0.866},${cy + s * 0.5}L${cx - s * 0.866},${cy + s * 0.5}z`; }
  if (shape === "diamond") { const s = r * 1.25; return `M${cx},${cy - s}L${cx + s},${cy}L${cx},${cy + s}L${cx - s},${cy}z`; }
  return null;
}

// TASKS.csv #2738 (split from #1871) — the white box behind a label, in place of a stroked halo: a halo is drawn as a second, outlined
// copy of the text, so a PDF reader copied or searched every label twice. Width estimated as placeLabels does (0.56 em a character);
// anchor: the text's textAnchor; y is the text's baseline. -> { x, y, w, h }
export function labelBackdrop(text, x, y, fontPx, anchor = "start", pad = 1) {
  const w = String(text ?? "").length * fontPx * 0.56 + 2 * pad, h = fontPx + pad;
  const left = anchor === "end" ? x - w + pad : anchor === "middle" ? x - w / 2 : x - pad;
  return { x: left, y: y - fontPx + 1, w, h };
}

// TASKS.csv #3415 (#3382) — the key's lines are the plan's own wording ('< 111 m × %', 'assayed, no Cu intercept at the cut-off'), and a
// legend's rows can be rewritten: el.keyEdits = { title, note, rows: { [the line as the plan words it]: your text } }. An empty or blank
// text is no edit, so clearing a box goes back to the plan's wording, and an edit follows its line when the plan's other classes change.
// applyKeyEdits(colouring, edits) -> the colouring with those lines replaced (the same object when there are none)
export function applyKeyEdits(colouring, edits) {
  if (!edits || !colouring) return colouring;
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null), rows = edits.rows || {};
  const key = (colouring.key || []).map((k) => (text(rows[k.label]) ? { ...k, label: text(rows[k.label]) } : k));
  return { ...colouring, title: colouring.title ? (text(edits.title) ?? colouring.title) : colouring.title, note: colouring.note ? (text(edits.note) ?? colouring.note) : colouring.note, key };
}

// TASKS.csv #3412 (#3376) — a key that takes the top edge hides the easting labels under it (they run along the top). The hidden lines are
// not left unlabelled: each is labelled along the BOTTOM edge instead, where it does not touch a caption or another label.
// hiddenEastings(xs, keyBox, fontPx): the grid's easting entries under the key ({ px, label }), by the rule the top labels use
export function hiddenEastings(xs, keyBox, fontPx) {
  if (!keyBox || !(keyBox.y < fontPx + 2)) return [];
  return (xs || []).filter((t) => t.px + 2 < keyBox.x + keyBox.w && t.px + 2 + String(t.label).length * fontPx * 0.5 > keyBox.x);
}
// bottomEastings(hidden, { gf, w, h, inset, boxes }) -> [{ label, x, y, anchor }]: gf the label size, inset the frame margin, boxes the backdrops
// ({ x, y, w, h }) of the captions along the bottom edge; a label that would touch one of them, or another bottom label, is left out
// corner (#6092): the scale's box, lower left: a label in its place stands above it instead
export function bottomEastings(hidden, { gf, w, h, inset = 6, boxes = [], corner = null } = {}) {
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const out = [], taken = [...boxes, ...(corner ? [corner] : [])];
  for (const t of hidden || []) {
    const end = t.px + 2 + String(t.label).length * gf * 0.55 > w - inset, x = end ? t.px - 2 : t.px + 2, anchor = end ? "end" : "start";
    const at = (y) => ({ y, b: labelBackdrop(t.label, x, y, gf, anchor) }), low = at(h - inset), { y, b } = corner && hit(low.b, corner) ? at(corner.y - 4) : low;
    if (b.x < 0 || b.x + b.w > w || taken.some((o) => hit(b, o))) continue;
    taken.push(b); out.push({ label: t.label, x, y, anchor });
  }
  return out;
}

// TASKS.csv #5705 — a name's width in the sheet's font (Exo 2, ems a character): one figure for every character put MM22-WW a third short, and
// names ran into each other
const EM = { 0: 0.6, 1: 0.4, 5: 0.54, 7: 0.51, 8: 0.61, I: 0.26, J: 0.34, L: 0.51, M: 0.88, N: 0.71, W: 0.95, f: 0.38, i: 0.25, j: 0.25, l: 0.3, m: 0.88, r: 0.4, t: 0.38, w: 0.82, "-": 0.45, _: 0.44, ".": 0.23, " ": 0.22, "(": 0.36, ")": 0.36 };
export const nameWidth = (text, fontPx) => { let em = 0; for (const c of String(text ?? "")) em += EM[c] ?? (c >= "A" && c <= "Z" ? 0.62 : 0.56); return em * fontPx; };

// avoid: boxes no label may overlap (the key, #2473)
// TASKS.csv #2611 — the boxes sit in a uniform grid of CELL px cells, so avoiding every collar of a 2,248-hole plan stays a few ms
// TASKS.csv #3858 (Scottie Gold review) — leaders: a label with no room beside its collar is set further out (2, 3.5, 5.5 and 8 label heights, in eight
// directions, nearest first) with a leader line back to the collar, after every hole that fits beside its own collar has its label (so a leader never
// takes a close spot). A pad of three holes round one dot got three ids with nothing tying an id to a trace; a fan of 33 at the fitted scale lost six.
// -> { placed: [{ id, x, y, anchor, leader? }], skipped, missed: [ids] }
export function placeLabels(points, { fontPx = 9, w, h, gap = 5, avoid = [], leaders = false, widthOf = null, space = 0, lines = null, lineRoom = 0.8, maxLeader = 0 } = {}) {
  const placed = [], CELL = 48, grid = new Map();
  // the taken boxes by 48 px cell, the cell's key a number (#5705: a string made for every try was most of the time on a crowded plan)
  const add = (b) => {
    for (let cx = Math.floor(b.x0 / CELL), x1 = Math.floor(b.x1 / CELL); cx <= x1; cx++)
      for (let cy = Math.floor(b.y0 / CELL), y1 = Math.floor(b.y1 / CELL); cy <= y1; cy++) { let a = grid.get(cx * 65536 + cy); if (!a) grid.set(cx * 65536 + cy, (a = [])); a.push(b); }
  };
  avoid.forEach(add);
  const wide = (id) => (widthOf ? widthOf(id, fontPx) : String(id).length * fontPx * 0.56);
  const keep = (b) => add(space ? { ...b, x0: b.x0 - space, x1: b.x1 + space } : b); // a name's box, with the room the next name leaves beside it
  let skipped = 0;
  const waiting = []; // #3858 — no room beside the collar: a leader, after the others
  const hit = (b) => {
    for (let cx = Math.floor(b.x0 / CELL), x1 = Math.floor(b.x1 / CELL); cx <= x1; cx++)
      for (let cy = Math.floor(b.y0 / CELL), y1 = Math.floor(b.y1 / CELL); cy <= y1; cy++) {
        const a = grid.get(cx * 65536 + cy);
        if (a) for (let i = 0; i < a.length; i++) { const o = a[i]; if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) return true; }
      }
    return false;
  };
  // TASKS.csv #5732 — the traces, a segment at a time in the same cells: a name has a white box behind it, and one over a trace hid the hole and
  // its results. white: that box, as the element draws it
  const segs = new Map();
  for (const line of lines || []) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], x0 = Math.min(ax, bx) - lineRoom, x1 = Math.max(ax, bx) + lineRoom, y0 = Math.min(ay, by) - lineRoom, y1 = Math.max(ay, by) + lineRoom;
    if (x1 < 0 || x0 > w || y1 < 0 || y0 > h || Math.abs(bx - ax) + Math.abs(by - ay) < 0.5) continue;
    for (let cx = Math.floor(Math.max(0, x0) / CELL), n = Math.floor(Math.min(w, x1) / CELL); cx <= n; cx++)
      for (let cy = Math.floor(Math.max(0, y0) / CELL), m = Math.floor(Math.min(h, y1) / CELL); cy <= m; cy++) { let a = segs.get(cx * 65536 + cy); if (!a) segs.set(cx * 65536 + cy, (a = [])); a.push(line[i - 1], line[i]); }
  }
  const onLine = (b) => {
    for (let cx = Math.floor(b.x0 / CELL), x1 = Math.floor(b.x1 / CELL); cx <= x1; cx++)
      for (let cy = Math.floor(b.y0 / CELL), y1 = Math.floor(b.y1 / CELL); cy <= y1; cy++) {
        const a = segs.get(cx * 65536 + cy);
        if (a) for (let i = 0; i < a.length; i += 2) if (segmentOnBox(a[i], a[i + 1], b, lineRoom)) return true;
      }
    return false;
  };
  // may the name stand here? b: the room its words take; x, y, anchor: where it is written
  const free = (b, x, y, anchor, tw) => {
    if (!(b.x0 >= 0 && b.x1 <= w && b.y0 >= 0 && b.y1 <= h)) return false;
    if (!lines) return !hit(b);
    const left = anchor === "end" ? x - tw - 1 : anchor === "middle" ? x - tw / 2 - 1 : x - 1, white = { x0: left, x1: left + tw + 2, y0: y - fontPx + 1, y1: y + 2 };
    // (its 1 px of padding is empty: a collar's margin may meet it)
    return !hit({ x0: Math.min(b.x0, white.x0 + 1), x1: Math.max(b.x1, white.x1 - 1), y0: Math.min(b.y0, white.y0 + 1), y1: Math.max(b.y1, white.y1 - 1) }) && !onLine(white);
  };
  for (const p of points) {
    const tw = wide(p.id), th = fontPx;
    const tries = [
      { anchor: "start", x: p.x + gap, y: p.y + th * 0.35, b: { x0: p.x + gap, x1: p.x + gap + tw, y0: p.y - th / 2, y1: p.y + th / 2 } },
      { anchor: "end", x: p.x - gap, y: p.y + th * 0.35, b: { x0: p.x - gap - tw, x1: p.x - gap, y0: p.y - th / 2, y1: p.y + th / 2 } },
      { anchor: "middle", x: p.x, y: p.y - gap - 1, b: { x0: p.x - tw / 2, x1: p.x + tw / 2, y0: p.y - gap - th, y1: p.y - gap } },
      { anchor: "middle", x: p.x, y: p.y + gap + th, b: { x0: p.x - tw / 2, x1: p.x + tw / 2, y0: p.y + gap, y1: p.y + gap + th } },
    ];
    const ok = (lines ? awayFirst(tries, p.dx, p.dy) : tries).find((t) => free(t.b, t.x, t.y, t.anchor, tw));
    if (ok) { keep(ok.b); placed.push({ id: p.id, x: ok.x, y: ok.y, anchor: ok.anchor }); } else waiting.push(p);
  }
  const missed = [], steps = maxLeader ? [...LEADER_STEPS.filter((k) => k * fontPx < maxLeader), maxLeader / fontPx] : LEADER_STEPS; // #5732: a capped leader
  for (const p of waiting) {
    const tw = wide(p.id), th = fontPx;
    let got = null;
    if (leaders) {
      for (const k of steps) {
        for (const [ux, uy] of lines ? MORE_DIRS : LEADER_DIRS) {
          const d = k * th, cx = p.x + ux * d, cy = p.y + uy * d; // the label's near end
          const anchor = ux > 0.3 ? "start" : ux < -0.3 ? "end" : "middle";
          const x0 = anchor === "start" ? cx : anchor === "end" ? cx - tw : cx - tw / 2, y0 = cy - th / 2;
          const b = { x0: x0 - 1, x1: x0 + tw + 1, y0, y1: y0 + th };
          if (free(b, cx, cy + th * 0.35, anchor, tw)) { got = { b, x: cx, y: cy + th * 0.35, anchor, leader: { x1: p.x, y1: p.y, x2: cx - ux * 1.5, y2: cy - uy * 1.5 } }; break; }
        }
        if (got) break;
      }
    }
    if (got) { keep(got.b); placed.push({ id: p.id, x: got.x, y: got.y, anchor: got.anchor, leader: got.leader }); } else { skipped++; missed.push(p.id); }
  }
  return { placed, skipped, missed };
}
const LEADER_STEPS = [2, 3.5, 5.5, 8];
// does the segment a-b come within `room` px of the box?
export function segmentOnBox([ax, ay], [bx, by], box, room = 0) {
  const dx = bx - ax, dy = by - ay;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, ax - (box.x0 - room)], [dx, box.x1 + room - ax], [-dy, ay - (box.y0 - room)], [dy, box.y1 + room - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r;
    if (!(t0 < t1)) return false;
  }
  return true;
}
// #5732 — the side the hole does not run to first, then above / below (away from it first), then the side it runs to
function awayFirst(tries, dx = 0, dy = 0) {
  const [right, left, above, below] = tries, upright = dy > 0 ? [above, below] : [below, above];
  if (Math.abs(dx) >= 3) return dx > 0 ? [left, ...upright, right] : [right, ...upright, left];
  return Math.abs(dy) >= 3 ? [right, left, ...upright] : tries;
}
// the holes' traces as polylines in frame px, a vertex every 3 px or so
export const planLines = (holes) => holes.map((h) => {
  if (!h.path) return [[h.ax, h.ay], [h.bx, h.by]];
  const out = [h.path[0]];
  let [lx, ly] = h.path[0];
  for (let i = 1; i < h.path.length; i++) { const [x, y] = h.path[i]; if (i === h.path.length - 1 || Math.abs(x - lx) > 3 || Math.abs(y - ly) > 3) { out.push(h.path[i]); lx = x; ly = y; } }
  return out;
});
const LEADER_DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1], [0.71, -0.71], [-0.71, -0.71], [0.71, 0.71], [-0.71, 0.71]];
// #5732 — between the traces of a pad there is room the eight ways miss
const MORE_DIRS = [...LEADER_DIRS, ...[[0.92, -0.38], [-0.92, -0.38], [0.92, 0.38], [-0.92, 0.38], [0.38, -0.92], [-0.38, -0.92], [0.38, 0.92], [-0.38, 0.92]]];

// Everything the element draws, in frame px (north up, centre of the frame = el.centre). Holes wholly outside are left out.
// traces (#3367): planTraces' Map; a hole in it carries `path` (frame px from the collar to the toe) and surveyed: true
export function drillPlanGeometry(el, collars, traces = null) {
  const w = el.w || 600, h = el.h || 400, ppm = pxPerMetre(el.scale), cx = el.centre?.x ?? 0, cy = el.centre?.y ?? 0;
  const toPx = (x, y) => [w / 2 + (x - cx) * ppm, h / 2 - (y - cy) * ppm];
  const holes = [];
  for (const c of filterHoles(collars, el.holeFilter, el.onlyChecked ? holeVisibilityNow() : null)) { // onlyChecked: #3605
    const t = traces?.get(String(c.hole_id));
    let ax, ay, bx, by, path = null;
    if (t) {
      path = t.map(([x, y]) => toPx(x, y));
      [ax, ay] = toPx(c.x, c.y); [bx, by] = path[path.length - 1];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of path) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0 || x0 > w || y1 < 0 || y0 > h) continue;
    } else {
      const p = holePlan(c);
      [ax, ay] = toPx(p.x0, p.y0); [bx, by] = toPx(p.x1, p.y1);
      if (Math.max(ax, bx) < 0 || Math.min(ax, bx) > w || Math.max(ay, by) < 0 || Math.min(ay, by) > h) continue;
    }
    holes.push({ id: String(c.hole_id ?? ""), series: holeSeries(c.hole_id), ax, ay, bx, by, path, mds: t?.mds || null, length: Number(c.length) || 0 /* #3858 */, surveyed: !!t, bent: !!t?.bent /* #4299 */, inside: ax >= 0 && ax <= w && ay >= 0 && ay <= h });
  }
  return { w, h, ppm, holes };
}

// TASKS.csv #2259 (review #2174, WA gold) — a drill plan is what a program is approved and staked from, and it showed the drilled collars only:
// the planned holes (drawn in the planned colour in the 3D view and on sections) are on it too, unless the element's 'Show the planned holes'
// is off. planned: the project's plannedHoles ({ name, x, y, azimuth, dip, length }); the hole filter reads a planned hole's name as its id.
// TASKS.csv #5129 (Codex audit 39, GS-466) — the one path of a planned hole with lift or drift (the 3D view's trace, #3602), [[x, y], ...] or null: the drawing
// and 'Fit the holes' both read it, so the frame holds what is printed. plannedAsCollars carries it as `planPath`.
export function plannedPlanPath(p) {
  if (!hasDeviation(p) || !Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return null;
  const t = plannedTrace(p);
  return t.length > 1 ? t.map((q) => [q.x, q.y]) : null;
}
export const plannedAsCollars = (planned) => (planned || []).map((p) => { const planPath = plannedPlanPath(p); return { ...p, hole_id: p.name || p.id, isPlanned: true, ...(planPath ? { planPath } : {}) }; }); // isPlanned: #3601
export const showsPlanned = (el) => el?.showPlanned !== false;
// -> frame-px holes as drillPlanGeometry's, each with planned: true ([] when off or none)
export function drillPlanPlanned(el, planned) {
  if (!showsPlanned(el) || !planned?.length) return [];
  const tr = new Map(), cs = plannedAsCollars(planned); // TASKS.csv #3602 — a hole with lift or drift is drawn along its planned trace
  for (const c of cs) if (c.planPath) tr.set(String(c.hole_id), c.planPath);
  return drillPlanGeometry(el, cs, tr.size ? tr : null).holes.map((h) => ({ ...h, planned: true, deviated: !!h.surveyed }));
}
// the holes a 'Fit the holes' frames: the collars, and the planned holes when the plan shows them
export const holesToFit = (el, collars, planned) => /* the fit's traces: #3367, passed beside */ filterHoles([...(collars || []), ...(showsPlanned(el) ? plannedAsCollars(planned) : [])], el?.holeFilter, el?.onlyChecked ? holeVisibilityNow() : null);

// TASKS.csv #2301 (review #2174, WA gold) — the location plan had no coordinates at all. A grid at a round spacing (el.gridM, else about five
// lines across the frame: 1 / 2 / 2.5 / 5 x 10^n m; 0 = no grid), with easting labels along the top and northing labels down the left, in the
// project's own metres. -> { spacing, xs: [{ px, label }], ys: [{ px, label }] } or null
export function drillPlanGrid(el) {
  const w = el.w || 600, h = el.h || 400, ppm = pxPerMetre(el.scale), cx = el.centre?.x ?? 0, cy = el.centre?.y ?? 0;
  if (el.gridM === 0 || !(ppm > 0)) return null;
  let spacing = Number(el.gridM);
  if (!(spacing > 0)) { const raw = w / ppm / 5, mag = 10 ** Math.floor(Math.log10(raw)); spacing = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw); }
  const x0 = cx - w / 2 / ppm, x1 = cx + w / 2 / ppm, y0 = cy - h / 2 / ppm, y1 = cy + h / 2 / ppm;
  const fmt = (v) => (Math.round(v) || 0).toLocaleString("en-US"); // #3412 — a line a hair west of 0 read "-0 E"
  const xs = [], ys = [];
  for (let x = Math.ceil(x0 / spacing) * spacing; x <= x1 && xs.length < 200; x += spacing) xs.push({ px: w / 2 + (x - cx) * ppm, label: `${fmt(x)} E` });
  for (let y = Math.ceil(y0 / spacing) * spacing; y <= y1 && ys.length < 200; y += spacing) ys.push({ px: h / 2 - (y - cy) * ppm, label: `${fmt(y)} N` });
  return { spacing, xs, ys };
}

// TASKS.csv #2473 (review #2325, WA uranium) — the plan of a flat deposit drilled with vertical holes is a collar map coloured by what
// each hole found, and the drill plan could only colour by series. el.colourBy: "none" | "series" | "attr:<collar field>" |
// "max:<element>" (the hole's highest result) | "gt:<element>" (grade x length summed over the hole's assayed metres). A plan saved
// with the older bySeries tick keeps its series colours.
export const drillPlanColourBy = (el) => el?.colourBy || (el?.bySeries ? "series" : "none");
export function colourByKind(by) {
  const s = String(by || "none"), i = s.indexOf(":");
  return i < 0 ? { kind: s, key: "" } : { kind: s.slice(0, i), key: s.slice(i + 1) };
}

// A hole's value for a grade choice, from resolved assay segments (geochem.js resolvedSegments: [{ hole_id, from, to, value }], each
// metre counted once, overlaps and zero-length QC inserts already out). kind "max" | "gt". -> Map(hole_id -> number)
export function holeGradeValues(segs, kind) {
  const out = new Map();
  for (const s of segs || []) {
    const v = Number(s.value), len = Number(s.to) - Number(s.from);
    if (!Number.isFinite(v)) continue;
    const id = String(s.hole_id ?? ""), was = out.get(id);
    if (kind === "gt") { if (len > 0) out.set(id, (was || 0) + v * len); } else if (was == null || v > was) out.set(id, v);
  }
  return out;
}

// TASKS.csv #2685 (split from #2473) — each hole's best intercept as grade × length, from Best intercepts' own rule (geochem.js
// computeBestIntercepts: a cut-off, an internal dilution and a minimum length): the composites -> Map(hole_id -> the largest
// length × grade). The whole-hole sum ('gt') stays beside it.
export function bestInterceptGT(composites) {
  const out = new Map();
  for (const c of composites || []) {
    const v = interceptGradeLength(c), id = String(c.hole_id ?? ""); // #5130 — over the sampled metres: 4 m @ 3 with 2 m unsampled is 6, not 12
    if (!Number.isFinite(v)) continue;
    if (!out.has(id) || v > out.get(id)) out.set(id, v);
  }
  return out;
}
// TASKS.csv #3858 — the same best intercept as a row (its length, grade, from and to), for the label 'DH-12 3.70 m @ 12.3 g/t Au' and the mark on the
// trace: the composite with the largest length × grade of each hole -> Map(hole_id -> { from, to, length, grade })
export function bestInterceptRows(composites) {
  const out = new Map(), best = new Map();
  for (const c of composites || []) {
    const v = interceptGradeLength(c), id = String(c.hole_id ?? ""); // #5130 — the colour and the label's winning row rank the same way
    if (!Number.isFinite(v)) continue;
    if (!best.has(id) || v > best.get(id)) { best.set(id, v); out.set(id, { from: Number(c.from), to: Number(c.to), length: Number(c.length), grade: Number(c.avgGrade) }); }
  }
  return out;
}
// the label's text: '3.70 m @ 12.3 g/t Au' (length to two decimals, the grade to three figures)
export function interceptLabel(row, unit, symbol) {
  if (!row || !Number.isFinite(row.length) || !Number.isFinite(row.grade)) return "";
  return `${row.length.toFixed(2)} m @ ${fmtSig3(row.grade)} ${unit ? `${unit} ` : ""}${symbol || ""}`.trim();
}
// the part of a hole's plan trace (frame px) between two downhole depths: along the surveyed path by its depths, else along the straight
// line by length (a vertical hole is a point: no segment). hole: drillPlanGeometry's -> [[x, y], ...] (empty when it cannot be placed)
export function traceBetween(hole, from, to) {
  if (!(to > from)) return [];
  if (hole.path && hole.mds && hole.mds.length === hole.path.length) {
    const at = (md) => { const m = hole.mds; if (md <= m[0]) return hole.path[0]; for (let i = 1; i < m.length; i++) if (md <= m[i]) { const f = (md - m[i - 1]) / ((m[i] - m[i - 1]) || 1); const a = hole.path[i - 1], b = hole.path[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } return hole.path[hole.path.length - 1]; };
    const pts = [at(from)];
    for (let i = 0; i < hole.mds.length; i++) if (hole.mds[i] > from && hole.mds[i] < to) pts.push(hole.path[i]);
    pts.push(at(to));
    return pts;
  }
  const L = hole.length;
  if (!(L > 0) || (Math.abs(hole.bx - hole.ax) < 0.01 && Math.abs(hole.by - hole.ay) < 0.01)) return [];
  const f0 = Math.max(0, Math.min(1, from / L)), f1 = Math.max(0, Math.min(1, to / L));
  return [[hole.ax + (hole.bx - hole.ax) * f0, hole.ay + (hole.by - hole.ay) * f0], [hole.ax + (hole.bx - hole.ax) * f1, hole.ay + (hole.by - hole.ay) * f1]];
}

// TASKS.csv #5705 — a framed plan's results along the traces: the element the 3D View shows first, in its classes and colours.
// state: the 3D View's saved state -> { sym, breaks: [{ max, color }], minCutoff? } | null (none chosen, hidden or without classes)
export function planResultsChoice(state) {
  const sym = state && state.assayVisible !== false ? state.assayDisplayElements?.[0] : null, style = sym ? state.assayStyle?.[sym] : null;
  if (!style?.breaks?.length) return null;
  return { sym, breaks: style.breaks.map(({ max, color }) => ({ max, color })), ...(Number.isFinite(style.minCutoff) ? { minCutoff: style.minCutoff } : {}) };
}
const byHole = new WeakMap(); // segments -> Map hole_id -> that hole's, down the hole
// the marks, one path per class, low classes first: a value takes the first class it is no higher than, one above them all the last (as the 3D View
// colours it); intervals of one class that touch are one mark. holes: drillPlanGeometry's; segs: resolvedSegments' -> [{ colour, d }]
export function planResultPaths(results, holes, segs) {
  if (!results?.breaks?.length || !segs?.length) return [];
  let of = byHole.get(segs);
  if (!of) {
    of = new Map();
    for (const s of segs) { const k = String(s.hole_id); (of.get(k) || of.set(k, []).get(k)).push(s); }
    for (const list of of.values()) list.sort((a, b) => a.from - b.from);
    byHole.set(segs, of);
  }
  const { breaks, minCutoff } = results, paths = breaks.map(() => "");
  const mark = (hole, m) => {
    const pts = traceBetween(hole, m.from, m.to);
    if (pts.length > 1) paths[m.cls] += `M${pts.map(([x, y]) => `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`).join("L")}`;
  };
  for (const hole of holes) {
    let open = null;
    for (const s of of.get(hole.id) || []) {
      const v = Number(s.value);
      if (!Number.isFinite(v) || (Number.isFinite(minCutoff) && v < minCutoff)) continue;
      let cls = breaks.findIndex((b) => v <= b.max);
      if (cls < 0) cls = breaks.length - 1;
      if (open && open.cls === cls && s.from - open.to < 1e-6) { open.to = Math.max(open.to, s.to); continue; }
      if (open) mark(hole, open);
      open = { cls, from: s.from, to: s.to };
    }
    if (open) mark(hole, open);
  }
  return breaks.map((b, i) => ({ colour: b.color, d: paths[i] })).filter((p) => p.d);
}

// the cut-off a plan opens on when none is typed: the 90th percentile of the element's positive results rounded to one figure, the
// suggestion Best intercepts makes (so the two tools agree until the user picks one). -> number or null
export function p90Cutoff(values) {
  const v = [...(values || [])].map(Number).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const p = v[Math.floor(0.9 * (v.length - 1))], mag = 10 ** Math.floor(Math.log10(p));
  return Number((Math.round(p / mag) * mag).toPrecision(1));
}

// Up to four classes cut at the 50th, 75th and 90th percentile of the holes' own values: no grade is assumed for any deposit or
// element. A cut equal to the lowest value or to another cut (many holes at one value) is dropped. -> ascending breaks, [] for none
export function gradeBreaks(values) {
  const v = [...values].filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return [];
  const q = (p) => v[Math.min(v.length - 1, Math.max(0, Math.ceil(p * v.length) - 1))];
  const raw = [...new Set([0.5, 0.75, 0.9].map(q).filter((b) => b > v[0]))];
  // TASKS.csv #3382 (review #3195) — two percentiles that nearly coincide (within 5 % of the bound: '514,406 – 518,514') are one class, not a
  // sliver: a break that close to the one below it (or to the lowest value), or the top break that close to the highest value, is dropped
  const near = (a, b) => Math.abs(b - a) < 0.05 * Math.max(Math.abs(a), Math.abs(b));
  const out = [];
  for (const b of raw) if (!near(out.length ? out[out.length - 1] : v[0], b)) out.push(b);
  if (out.length && near(out[out.length - 1], v[v.length - 1]) && out[out.length - 1] !== v[v.length - 1]) out.pop();
  return out;
}
export const classOf = (value, breaks) => { let i = 0; while (i < breaks.length && value >= breaks[i]) i++; return i; };
export const fmtClassNumber = (x) => fmtSig3(x); // TASKS.csv #3382 — three significant figures everywhere ('1,530,000', was '1,531,044')
export const GRADE_COLOURS = ["#8a9bb0", "#2b83ba", "#f08a24", "#c8102e"]; // low to high, each readable on the white sheet (no yellow: #2611)
export const GRADE_RADIUS_MM = [0.6, 0.8, 1.05, 1.35]; // larger for higher classes, so the classes still read in a black-and-white print
const NONE_COLOUR = "#9aa3ad";
const rampIndex = (i, n) => (n <= 1 ? GRADE_COLOURS.length - 1 : Math.round((i * (GRADE_COLOURS.length - 1)) / (n - 1)));

// How each hole is drawn, and the key. holes: drillPlanGeometry's; opts: { segs (for max / gt), unit, palette (categorical), ink }.
// -> { by, title, note, breaks, styleOf(holeId, series) -> { colour, rMm, hollow }, key: [{ label, colour, rMm, hollow }] }
// assayed (TASKS.csv #3375): for 'bi', the holes with a result for the element; the others are 'not assayed' (a crossed ring), apart from the
// assayed holes with no interval at the cut-off (a hollow ring): 24 geotechnical / condemnation holes with no assay at all shared the key row
// 'no Cu intercept' with 16 assayed holes below the cut-off, and a hole that was never assayed is not a barren hole.
export function drillPlanColouring(el, holes, collars, { segs = null, unit = "", palette = [], ink = "#1a2028", perHole = null, biRule = "", assayed = null } = {}) { // perHole / biRule: #2685
  const by = drillPlanColourBy(el), { kind, key } = colourByKind(by);
  const dot = (colour, rMm = 0.8, hollow = false) => ({ colour, rMm, hollow });
  if (kind === "series") {
    const series = [...new Set(holes.map((h) => h.series))];
    const colour = (s) => palette[series.indexOf(s) % palette.length] || ink;
    return { by, title: "", note: "", breaks: [], styleOf: (id, s) => dot(colour(s)), key: series.map((s) => ({ label: s, ...dot(colour(s)) })) };
  }
  if (kind === "attr" && key) {
    const byId = new Map((collars || []).map((c) => [String(c.hole_id ?? ""), String(c?.attrs?.[key] ?? "").trim()]));
    const vals = [...new Set(holes.map((h) => byId.get(h.id) || ""))].filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const colour = (v) => palette[vals.indexOf(v) % palette.length] || ink;
    const blank = holes.some((h) => !byId.get(h.id));
    return {
      by, title: key, note: "", breaks: [],
      styleOf: (id) => { const v = byId.get(id); return v ? dot(colour(v)) : dot(NONE_COLOUR, 0.8, true); },
      key: [...vals.map((v) => ({ label: v, ...dot(colour(v)) })), ...(blank ? [{ label: "not recorded", ...dot(NONE_COLOUR, 0.8, true) }] : [])],
    };
  }
  if ((kind === "max" || kind === "gt" || kind === "bi") && key) {
    const per = kind === "bi" ? perHole || new Map() : holeGradeValues(segs, kind); // bi: the best intercept's grade × length (#2685)
    // the classes come from every hole the plan takes (its hole filter), not only those in the frame, so panning keeps them
    const shown = filterHoles(collars, el.holeFilter, el.onlyChecked ? holeVisibilityNow() : null).map((c) => per.get(String(c.hole_id ?? ""))).filter((v) => v != null);
    const breaks = gradeBreaks(shown), n = breaks.length + 1, u = kind === "gt" || kind === "bi" ? `m × ${unit || "grade"}` : unit;
    const withUnit = (t) => (u ? `${t} ${u}` : t);
    const key2 = [];
    if (shown.length) {
      if (!breaks.length) key2.push({ label: withUnit(fmtClassNumber(shown[0]) === fmtClassNumber(arrMax(shown)) ? fmtClassNumber(shown[0]) : `${fmtClassNumber(arrMin(shown))} – ${fmtClassNumber(arrMax(shown))}`), ...dot(GRADE_COLOURS[rampIndex(0, 1)], GRADE_RADIUS_MM[rampIndex(0, 1)]) });
      else for (let i = 0; i < n; i++) {
        const lo = i ? breaks[i - 1] : null, hi = i < breaks.length ? breaks[i] : null, c = rampIndex(i, n);
        key2.push({ label: withUnit(lo == null ? `< ${fmtClassNumber(hi)}` : hi == null ? `≥ ${fmtClassNumber(lo)}` : `${fmtClassNumber(lo)} – ${fmtClassNumber(hi)}`), ...dot(GRADE_COLOURS[c], GRADE_RADIUS_MM[c]) });
      }
    }
    const blank = holes.some((h) => !per.has(h.id));
    const apart = kind === "bi" && assayed instanceof Set; // #3375
    const notAssayed = (id) => apart && !per.has(id) && !assayed.has(id);
    const anyNot = apart && holes.some((h) => notAssayed(h.id)), anyNone = holes.some((h) => !per.has(h.id) && !notAssayed(h.id));
    const blankKey = !blank ? [] : apart
      ? [...(anyNone ? [{ label: `assayed, no ${key} intercept at the cut-off`, ...dot(NONE_COLOUR, 0.6, true), trace: "solid" /* #3599 (reopened) — the key shows the trace style too */ }] : []), ...(anyNot ? [{ label: `no ${key} assays`, ...dot(NONE_COLOUR, 0.8, true), cross: true, trace: "dashed" }] : [])]
      : [{ label: kind === "bi" ? `no ${key} intercept` : `no ${key} result`, ...dot(NONE_COLOUR, 0.6, true), trace: "solid" }];
    return {
      by, breaks,
      title: kind === "bi" ? `${key} best intercept, grade × length` : kind === "gt" ? `${key} grade × length, whole hole` : `Highest ${key} in the hole`,
      note: [kind === "bi" ? biRule : "", breaks.length ? "classes: 50th / 75th / 90th percentile of the plan's holes" : ""].filter(Boolean).join("; "),
      styleOf: (id) => { const v = per.get(id); if (v == null) return notAssayed(id) ? { ...dot(NONE_COLOUR, 0.8, true), cross: true } : dot(NONE_COLOUR, 0.6, true); const c = rampIndex(classOf(v, breaks), n); return dot(GRADE_COLOURS[c], GRADE_RADIUS_MM[c]); },
      key: [...key2, ...blankKey],
    };
  }
  return { by: "none", title: "", note: "", breaks: [], styleOf: () => dot(ink), key: [] };
}

// TASKS.csv #2473 — a top-down capture draws a hole steeper than this as a point. True when every hole in `ids` is (a hole with no
// dip, or none recorded, is drawn vertical), so the viewport's sidebar can point to the drill plan for a collar map.
export const STEEP_DIP = 80;
export function allHolesSteep(collars, ids, minDip = STEEP_DIP) {
  if (!ids || !ids.size) return false;
  let n = 0;
  for (const c of collars || []) {
    if (!ids.has(c.hole_id)) continue;
    n++;
    const d = collarDipDeg(c); // #5127 — a dip of 0 is a horizontal hole, a line on a top-down capture; a missing dip is drawn vertical
    if (d != null && d < minDip && Number(c.length) > 0) return false;
  }
  return n > 0;
}
