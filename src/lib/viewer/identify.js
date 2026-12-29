// TASKS.csv #1324 — the Identify tool: what is under a click in the 3D view, nearest first, for everything a click can land on. Hover tooltips only ever answered for
// drillhole layers; a block model, a raster or a map layer said nothing. Runs on a click only, loaded with the first one: nothing here costs anything until then.
import { gridRlOf } from "../localGridDatum.js"; // TASKS.csv #2809
import * as THREE from "three";
import { b64ToF32 } from "../inversion.js";
import { pointInRings, STRUCTURE_CLASS_LABELS, layerCategoryValue } from "../mapLayers.js"; // labels: TASKS.csv #2271; layerCategoryValue: #4773
import { hitsInSlice } from "./sliceHits.js"; // TASKS.csv #4770
import { objectDrawn } from "./drawnObject.js"; // TASKS.csv #4774
import { t as tr } from "../i18n.js";
import { sampleIdentifyFields, orderedElements } from "./sampleTip.js"; // TASKS.csv #1821; orderedElements: #2520
import { gradeText } from "../gradeText.js"; // TASKS.csv #2515
import { LAYER_META } from "../layers.js"; // TASKS.csv #3529 — a layer's unit
import { rasterUnitOf } from "../rasterMethod.js"; // TASKS.csv #2747
import { blockExtremesAt } from "../gridMeans.js"; // TASKS.csv #2879
import { reportedLimit } from "../detectionLimit.js"; // TASKS.csv #4168
import { qualifierOf } from "../assayFlags.js"; // TASKS.csv #6017
import { codeMeaning } from "./codeMeaning.js"; // TASKS.csv #2816
import { leadCommodity, BULK_COMMODITIES } from "../preferredElement.js"; // TASKS.csv #2938
import { valueIn } from "../geochem.js"; // #2938 — each value in ppm, as useLeadCommodity reads them
import { setMembersOf } from "../estimateSet.js"; // TASKS.csv #3178
import { setJoin } from "../setLimits.js"; // #3178
import { blockModelLattice } from "../estimationMeta.js"; // #3178
import { gradeUnitLabel } from "../geochemColumns.js"; // #3178
import { floorOf } from "../floorShare.js"; // TASKS.csv #3773 — the same half-limit floor Grade statistics reads
import { derivedValue } from "../blockModelExport.js"; // TASKS.csv #3523
import { assumedSpanAt } from "./unsurveyedTail.js"; // TASKS.csv #3761
import { terrainGroundAt } from "./geomath.js"; // TASKS.csv #4177
import { dipPrinted } from "../dipText.js"; // TASKS.csv #4197
import { depthOnTrace } from "./traceDepth.js"; // moved for the hover: TASKS.csv #5775
export { depthOnTrace };
import { logsShown, gapFields } from "../mineralLog/hover.js"; // #5775
import { barItemAt, inFrontOfBar } from "./barPick.js"; // TASKS.csv #4298 — a click on a custom layer's bar lane

const num = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString(undefined, { maximumFractionDigits: d }) : String(v ?? ""));
const metres = (v) => `${num(v, 2)} m`;
const SKIP = new Set(["hole_id", "from", "to", "depth", "value", "values", "extra", "modelColor", "catValue", "tip", "id"]);

// TASKS.csv #2271 (review #2174) — an outcrop measurement and a surface sample as a geologist reads them: no internal keys (cls, zFlat,
// zDraped, zOutside), the class by its label, and the elevation the row RECORDED (the clicked point on a disc is not it), or how it was placed
const PLACEMENT_KEYS = new Set(["x", "y", "z", "zFlat", "zDraped", "zOutside", "zBuried", "zOwn", "cls"]);
export function recordedElevationField(row) {
  if (row?.zDraped) return [tr("Elevation"), tr("{z} m, from the terrain (no elevation in the file)", { z: num(row.z, 1) })];
  if (row?.zBuried) return [tr("Elevation (recorded)"), tr("{z} m, under the terrain: drawn on it at {g} m", { z: num(row.zOwn, 1), g: num(row.z, 1) })]; // TASKS.csv #4235
  if (row?.zFlat) return [tr("Elevation"), tr("none in the file: drawn flat at {z} m", { z: num(row.z, 1) })];
  return Number.isFinite(row?.z) ? [tr("Elevation (recorded)"), metres(row.z)] : [tr("Elevation"), tr("none in the file")];
}
export function structureIdentifyFields(r) {
  const named = { type: tr("Type"), station: tr("Station"), comment: tr("Comment"), strike: tr("Strike") };
  return [[tr("Dip"), `${num(r.dip, 0)}°`], [tr("Dip direction"), r.horizontal ? tr("none (horizontal)") /* #2958 */ : `${num(r.dipDir, 0)}°`],
    ...(r.cls ? [[tr("Class"), tr(STRUCTURE_CLASS_LABELS[r.cls] || r.cls)]] : []),
    ...attributeFields(r, new Set(["dip", "dipDir", "horizontal", ...PLACEMENT_KEYS])).map(([k, v]) => [named[k] || k, k === "strike" ? `${v}°` : v]),
    recordedElevationField(r)];
}

// A logged row or a feature's attributes as [name, value] pairs: only what a person can read
// TASKS.csv #3761 — a position on an unsurveyed stretch of a hole (below its last survey station, or between two stations over 100 m apart) is an
// assumption, said where it is read: [label, text], or null
export function assumedPositionField(span, m = (v) => num(v, 1)) {
  if (!span) return null;
  return [tr("Position"), span.kind === "tail"
    ? tr("assumed: beyond the last survey station ({m} m)", { m: m(span.from) }) /* #4174 words: the Position line is enough */
    : tr("assumed: no survey station between {a} m and {b} m", { a: m(span.from), b: m(span.to) })];
}
const SURVEY_METHOD = new Set(["survey method"]);
// TASKS.csv #3955 — where a collar's elevation came from, when it is not the file's own: taken from the terrain on request (z_source), or a guess made at import (zAssumed) -> [label, value] | null
export function elevationSourceField(c) {
  if (typeof c?.z_source === "string" && c.z_source) return [tr("Elevation source"), c.z_source];
  const how = { median: tr("assumed: median"), zero: tr("assumed: 0 m"), terrain: tr("assumed: terrain") }[c?.zAssumed];
  return how ? [tr("Elevation source"), how] : null;
}
// TASKS.csv #4256 (5) — a field named like an identifier (Sample_ID, Station No) is a label, not a quantity: 60010605, not 60,010,605
const ID_KEY = /(^|[^a-z])(id|no|num|number)$/i;
export function attributeFields(row, skip = SKIP) {
  const out = [];
  for (const [k, v] of Object.entries(row || {})) {
    if (skip.has(k) || k.startsWith("_") || v == null || v === "" || typeof v === "object" || typeof v === "function") continue;
    out.push([k, typeof v === "number" ? (Number.isInteger(v) && (Math.abs(v) < 100000 || ID_KEY.test(k)) ? String(v) /* #3689 — a year, a hole number, an EPSG code: 1984, not 1,984 */ : num(v, 4)) : String(v)]);
  }
  return out;
}

// TASKS.csv #3178 (split from #3014 part c) — a block of an estimation set: the other elements' values at the same block, each by one lattice
// lookup (the set shares one lattice: #3014). The members' lookups are built on the first click on that model and kept while its cells and theirs
// are the same arrays. -> 'Mn (%) 0.456 · LOI (%) 5.51' (4 significant figures; '—' where a member has no block), or null when not a set.
const setJoins = new WeakMap(); // the clicked model's cells -> { members (cells arrays), join }
export function setValuesAt(model, cell, members) {
  if (!members?.length || !cell) return null;
  let e = setJoins.get(model.cells);
  if (!e || e.members.length !== members.length || e.members.some((cs, i) => cs !== members[i].cells)) {
    const lat = blockModelLattice(model);
    if (!lat) return null;
    e = { members: members.map((x) => x.cells), join: setJoin(lat, members.map((x) => ({ element: x.params?.element || x.name, unit: x.params?.unit, name: x.name, cells: x.cells }))) };
    setJoins.set(model.cells, e);
  }
  return e.join.members.map((mb, i) => {
    const v = e.join.valueAt(cell, i), u = mb.unit ? ` (${gradeUnitLabel(mb.element, mb.unit)})` : "";
    return `${mb.element}${u} ${Number.isFinite(v) ? num(+v.toPrecision(4), 6) : "—"}`;
  }).join(" · ");
}

// TASKS.csv #3523 (from #3164's check) — a block's value said with what it is: an estimate or a calculated model gave "Value 20.04" though its
// record holds the element and unit ("Calcined Fe (%) 20.04"; "Au (g/t)" for a precious metal in ppm, as the set members' line). The
// model's own property name wins (#1811); a support index or kriging variance stays "Value", with its unit when it has one (squared).
export function blockValueLabel(m) {
  if (m?.property) return m.property;
  const d = derivedValue(m);
  if (d) return d.unit ? `${tr("Value")} (${d.unit})` : tr("Value");
  const el = m?.params?.element, u = m?.params?.unit;
  if (el && u) return `${el} (${gradeUnitLabel(el, u)})`;
  return u ? `${tr("Value")} (${u})` : tr("Value");
}
// The block a point on a model falls in (world coordinates). A point on a face sits on the boundary of two blocks, so the caller nudges it along the ray first.
export function voxelCellAt(model, x, y, z) {
  let best = null, bestD = Infinity;
  for (const c of model?.cells || []) {
    const hx = (c.dx ?? model.dx ?? 0) / 2, hy = (c.dy ?? model.dy ?? 0) / 2, hz = (c.dz ?? model.dz ?? 0) / 2;
    if (Math.abs(x - c.x) <= hx && Math.abs(y - c.y) <= hy && Math.abs(z - c.z) <= hz) return c;
    const d = Math.hypot(x - c.x, y - c.y, z - c.z);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

// The feature of a map layer at a point: inside a polygon, or within tol of a line or point. Layers drape as one image, so the mesh answers for its whole box.
// TASKS.csv #4773 (Codex audit 17, GS-135) — a polygon's rings are tested together, even-odd, as the map fills them (drawMapLayer): a click in a
// hole is not the polygon around it, and an island in the hole is found. The feature drawn last is on top, so polygons are tried from the
// last; a hidden category is not drawn, so it is not identified.
export function mapFeatureAt(layer, x, y, tol) {
  const feats = layer?.features || [];
  const cats = layer?.styleField ? new Map((layer.categories || []).map((c) => [c.value, c])) : null;
  const shown = (f) => !cats || cats.get(layerCategoryValue(layer, f))?.visible !== false;
  if (layer?.geomType === "polygon") {
    for (let i = feats.length - 1; i >= 0; i--) if (shown(feats[i]) && pointInRings([x, y], feats[i].parts || [])) return feats[i];
    return null;
  }
  let best = null, bestD = Infinity;
  for (const f of feats) {
    if (!shown(f)) continue;
    for (const part of f.parts || []) {
      const pts = typeof part[0] === "number" ? [part] : part;
      if (pts.length === 1) { const d = Math.hypot(pts[0][0] - x, pts[0][1] - y); if (d <= tol && d < bestD) { bestD = d; best = f; } continue; }
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
        const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
        const d = Math.hypot(ax + t * dx - x, ay + t * dy - y);
        if (d <= tol && d < bestD) { bestD = d; best = f; }
      }
    }
  }
  return best;
}

// A raster's value at a point, or null: outside the grid, or no data there. grid: { nx, ny, x0, yTop, dx, dy, values } (base64 or an array).
export function rasterCellAt(grid, x, y) {
  if (!grid?.values) return null;
  const col = Math.round((x - grid.x0) / grid.dx), row = Math.round((grid.yTop - y) / grid.dy);
  return col < 0 || row < 0 || col >= grid.nx || row >= grid.ny ? null : { col, row };
}
export function rasterValueAt(grid, x, y) {
  const c = rasterCellAt(grid, x, y);
  if (!c) return null;
  const v = (typeof grid.values === "string" ? b64ToF32(grid.values) : grid.values)[c.row * grid.nx + c.col];
  return Number.isFinite(v) ? v : null;
}

// TASKS.csv #2879 (#2831) — a grid kept as f x f block means (raster.js, over 512 nodes a side) printed the mean as if it were the value:
// Identify now says so, with the block's highest and lowest node where the import kept them (gridMeans.js blockExtremesAt).
export function rasterValueText(grid, x, y, v, unit = "") {
  const val = unit ? `${num(v, 4)} ${unit}` : num(v, 4);
  if (!(grid?.averagedBy > 1)) return val;
  const c = rasterCellAt(grid, x, y), ex = c ? blockExtremesAt(grid, c.col, c.row) : null;
  return ex ? tr("{v} (mean of {f} × {f} nodes; highest in this cell {max}, lowest {min})", { v: val, f: grid.averagedBy, max: num(ex.max, 4), min: num(ex.min, 4) })
    : tr("{v} (mean of {f} × {f} nodes)", { v: val, f: grid.averagedBy });
}


const fromTip = (tip) => (tip ? String(tip).split("\n") : []);
// #2520 — one element's value as reported: '<0.01 %' for a below-detection result (stored at half the limit), '>10 %' at its ceiling
export function assayValueText(row, sym, unit = "") {
  const v = row?.values?.[sym], q = qualifierOf(row, sym); // over: #6017
  if (v == null) return "";
  const shown = q === "<" ? `<${num(reportedLimit(v), 6)}` : q === ">" ? `>${num(v, 4)}` : num(v, 4);
  return `${shown} ${unit || ""}`.trim();
}

// TASKS.csv #3773 — a value on the column's floor (half a detection limit substituted in the file, the lowest value and the commonest: Au 0.0025 g/t on 19 % of a project's samples) is said so in the card, as Grade
// statistics says it ('On the floor %'): -> text | ''. `floor`: floorOf's { share, floor } for the element, or null
export const FLOOR_MIN_SHARE = 0.05;
export function floorWord(value, floor, tr2 = tr) {
  if (!floor || !(floor.floor > 0) || !(floor.share >= FLOOR_MIN_SHARE) || !(Math.abs(Number(value) - floor.floor) <= floor.floor * 1e-9)) return "";
  return " (" + tr2("the column's lowest and commonest value, {pct} % of its samples: likely half a detection limit", { pct: Math.round(floor.share * 100) }) + ")";
}
const floorCache = new WeakMap(); // assays array -> Map(symbol -> floorOf | null): worked out on the first click of an element, kept per table
export function floorOfElement(assays, sym, units = {}) {
  if (!Array.isArray(assays) || !assays.length) return null;
  let m = floorCache.get(assays); if (!m) floorCache.set(assays, (m = new Map()));
  if (!m.has(sym)) m.set(sym, floorOf(assays, sym, units?.[sym] || "ppm", units || {}));
  return m.get(sym);
}

function describe(hit, ctx) {
  const o = hit.object, p = hit.point, { x: ox, y: oy, z: oz } = ctx.origin;
  const world = { e: p.x + ox, n: oy - p.z, z: p.y + oz };
  const rl = gridRlOf(world.z, ctx.rlOffset); // #2809
  if (rl != null) world.rl = rl;
  const tipLines = fromTip(o.userData?.tip);
  const base = { point: p, world, hole: null };
  // a drillhole layer, custom layer, assay or point survey
  const group = ctx.layerOf(o);
  if (group) {
    const row = o.userData?.row;
    const collar = tipLines[1] === "collar";
    const hole = row?.hole_id || o.userData?.holeId /* #2041 — a trace line: its hole and the depth at the click */ || (ctx.isHole(tipLines[0]) ? tipLines[0] : null);
    const fields = [];
    if (hole) fields.push([tr("Hole"), hole]);
    // TASKS.csv #1504 — a collar's own record: position, orientation, length and the columns kept from its file
    const c = o.userData?.collar;
    if (collar) {
      // TASKS.csv #2809 — on a mine grid with an RL datum the collar's grid RL follows its elevation (z)
      const own = c ? attributeFields(c, new Set([...SKIP, "z_source", "zAssumed", "z_before_snap"])) : [], rl = gridRlOf(c?.z, ctx.rlOffset), at = own.findIndex(([k]) => k === "z");
      const zSrc = c ? elevationSourceField(c) : null; // #3955 — said in words, not as the raw z_source / zAssumed keys
      if (rl != null && at >= 0) own.splice(at + 1, 0, [tr("RL (grid)"), num(rl, 4)]);
      { const di = own.findIndex(([k]) => k === "dip"); if (di >= 0 && Number.isFinite(Number(c.dip))) own[di] = ["dip", `${dipPrinted(c.dip, { downPositive: true })}°`]; } // TASKS.csv #4197 (#4191 (10)) — 'dip 58' for a file's -58: printed as every hole's dip is (#3878)
      if (zSrc && at >= 0) own.splice(at + 1, 0, zSrc);
      // TASKS.csv #4177 (Kendal review) — the terrain under the collar and the difference, signed: collars floated above it or sat inside it,
      // and Identify listed 'z 497' with no word of the ground
      const g = c && Number.isFinite(c.z) ? ctx.groundAt?.(c.x, c.y) : null;
      if (Number.isFinite(g) && at >= 0) { const dz = c.z - g; own.splice(at + 1, 0, [tr("Terrain here"), Math.abs(dz) < 0.5 ? `${num(g, 1)} m` : tr(dz > 0 ? "{g} m, collar {d} m above" : "{g} m, collar {d} m below", { g: num(g, 1), d: num(Math.abs(dz), 1) })]); }
      return { ...base, collar: true, layer: tr("Collars"), title: hole, hole, fields: c ? [...fields, ...own, ...attributeFields(c.attrs, new Set())] : fields };
    }
    // #1821 — a surface sample: the element it is coloured by and its class first, every element, its own fields
    if (o.userData?.units && row?.medium != null) return { ...base, layer: group, title: tipLines[0] || group, hole: null, fields: [...sampleIdentifyFields(row, o.userData.mapped, o.userData.units), ...attributeFields(row, new Set([...SKIP, "attrs", ...PLACEMENT_KEYS])), recordedElevationField(row)] }; // placement: #2271
    // TASKS.csv #4188 — split at the LAST ': ': a layer whose own name held a colon was cut there
    const cut = tipLines[1]?.lastIndexOf(": ") >= 0 ? tipLines[1].lastIndexOf(": ") : tipLines[1]?.indexOf(":") ?? -1;
    const nameLine = cut >= 0 ? tipLines[1].slice(cut + 1).trim() : null;
    // TASKS.csv #3536 (Fireweed rehearsal) — the line's own name is its label when the card's layer does not already say it: an assay bar's
    // "Ag: 0.25–1.8 ppm over …" said "Value" with two elements on show, now "Ag"; a Lithology line on the Lithology card stays "Value"
    const nameKey = nameLine ? tipLines[1].slice(0, cut).trim() : "";
    if (nameLine) fields.push([nameKey && nameKey.length <= 40 && nameKey !== group ? nameKey : tr("Value"), nameLine]);
    else if (row?.value != null) { const unit = LAYER_META[ctx.layerKeyOf?.(o)]?.unit; fields.push([tr("Value"), gradeText(row.value) + (unit ? " " + unit : "")]); } // #2515; the unit of a density: #3529
    const meaning = ctx.meaningOf?.(o, o.userData?.catValue ?? row?.value, nameLine || ""); // #2816 — the project's code dictionary
    if (meaning) fields.push([tr("Meaning"), meaning]);
    if (row?.from != null && row?.to != null) { fields.push([tr("From"), metres(row.from)], [tr("To"), metres(row.to)], [tr("Length"), metres(row.to - row.from)]); } else if (row?.depth != null) fields.push([tr("Depth"), metres(row.depth)]);
    // TASKS.csv #3761 — an interval or a point on an unsurveyed stretch says so (the tube was drawn as if measured)
    const rowMd = row?.from != null && row?.to != null ? (Number(row.from) + Number(row.to)) / 2 : row?.depth != null ? Number(row.depth) : null;
    const rowSpan = hole && rowMd != null ? assumedSpanAt(ctx.assumedSpansOf?.(hole), rowMd) : null;
    if (rowSpan) fields.push(assumedPositionField(rowSpan));
    // TASKS.csv #2520 (review #2486) — every element (the card scrolls), the one this bar shows first, then the commodities; a '<' result as
    // the lab wrote it (twice the stored half-limit), a '>' as its ceiling. It listed the first 16 in the lab file's column order: Cs never showed
    if (row?.values) {
      const shownSym = tipLines[1]?.includes(":") ? tipLines[1].slice(0, tipLines[1].indexOf(":")).trim() : null;
      for (const sym of orderedElements(row.values, [...(shownSym ? [shownSym] : []), ...(ctx.leadFirst?.() || [])])) fields.push([sym, assayValueText(row, sym, ctx.units?.[sym] ? gradeUnitLabel(sym, ctx.units[sym]) : "") + (row.qualifiers?.[sym] || row.bdl?.includes?.(sym) ? "" : floorWord(row.values[sym], ctx.floorOf?.(sym)))]); // lead: #2938; g/t for a precious metal stored in ppm: #3573
    }
    if (row) { fields.push(...attributeFields(row)); if (row.values && row.attrs && typeof row.attrs === "object") fields.push(...attributeFields(row.attrs, new Set())); } // TASKS.csv #3755 — an assay interval's kept sample fields (Zone, Target ...)
    else for (const line of tipLines.slice(hole ? 2 : 1)) fields.push(["", line]);
    const trace = hole && ctx.traceOf(hole);
    let traceSpan = null;
    if (trace && !(row?.from != null) && row?.depth == null) { const md = depthOnTrace(trace, p); if (md != null) { fields.push([tr("Depth at this point"), metres(md)]); traceSpan = hole ? assumedSpanAt(ctx.assumedSpansOf?.(hole), md) : null; if (traceSpan) fields.push(assumedPositionField(traceSpan)); } } // #3761
    // TASKS.csv #3572 (4) — a click on the bare trace of a hole listed only its name and depth; the collar's own record (type, year, prospect,
    // length...) was in the card only for the collar dot. Beneath the depth, under the same names.
    if (hole && !row && o.userData?.holeId) { const cc = ctx.collarOf?.(hole); if (cc) fields.push(...(Number.isFinite(cc.length) ? [[tr("Length"), metres(cc.length)]] : []), ...attributeFields(cc.attrs, traceSpan ? SURVEY_METHOD /* #3761 — not 'measured' where the position is assumed */ : new Set())); }
    const at = row?.from != null && row?.to != null ? `${num(row.from, 2)}–${num(row.to, 2)} m` : row?.depth != null ? `${num(row.depth, 2)} m` : null; // #2520 — told apart in 'Under this click'
    // TASKS.csv #2041 — a layer's drawn batch (no row, no hole, no tip) says nothing: 'bare', dropped when the layer has a real entry here
    const bare = !row && !hole && !tipLines.length && !fields.length;
    return { ...base, layer: group, title: hole || tipLines[0] || group, hole, fields, ...(at ? { at } : {}), ...(bare ? { bare: true } : {}) };
  }
  // a block model: the block under the click
  if (o.userData?.srcModel) {
    const m = o.userData.srcModel, d = ctx.rayDirection, step = 0.01 * Math.min(m.dx || 1, m.dy || 1, m.dz || 1, 1);
    const c = voxelCellAt(m, world.e + d.x * step, world.n - d.z * step, world.z + d.y * step);
    const fields = [];
    if (c) {
      // #1811 — the model's property and unit name the value ('Chargeability (mV/V): 12.09'), to 4 significant figures
      fields.push([blockValueLabel(m), m.valueLabels?.[c.value] ?? (Number.isFinite(c.value) ? num(+c.value.toPrecision(4), 6) : String(c.value))]);
      if (c.unmeasured) fields.push([tr("Extrapolated"), tr("yes")]); // #5863
      fields.push([tr("Block size"), `${num(c.dx ?? m.dx, 1)} × ${num(c.dy ?? m.dy, 1)} × ${num(c.dz ?? m.dz, 1)} m`]);
      fields.push([tr("Block centre"), `${num(c.x, 1)} E, ${num(c.y, 1)} N, ${num(c.z, 1)} m`]);
      const set = setValuesAt(m, c, ctx.setMembersOf?.(m)); // #3178
      if (set) fields.push([tr("Set"), set]);
    }
    return { ...base, backdrop: true, layer: tr("Block models"), title: m.name, fields };
  }
  const rs = ctx.rasterOf(o);
  if (rs) {
    const v = rasterValueAt(rs.grid, world.e, world.n), fields = [];
    const unit = rasterUnitOf(rs); // #2747 — the value's unit, where the raster says it
    if (v != null) fields.push([tr("Value"), rasterValueText(rs.grid, world.e, world.n, v, unit)]); // block means said: #2879
    else if (!rs.grid) fields.push([tr("Values"), tr("Picture only: colours, no values")]); // #2747 — a picture (no value grid), said
    else fields.push([tr("Value"), tr("No data at this point")]); // TASKS.csv #2871 — a blank cell said nothing about its value
    if (rs.params?.tool) fields.push([tr("Made with"), rs.params.tool]);
    fields.push([tr("Drape"), rs.drapeMode === "terrain" ? tr("On the terrain") : rs.drapeMode === "collars" ? tr("On the ground between the collars") /* #2447 */ : tr("Flat at {z} m", { z: num(rs.elevation ?? 0, 1) })]);
    return { ...base, backdrop: true, layer: tr("Rasters"), title: rs.name, fields };
  }
  const ml = ctx.mapLayerOf(o);
  if (ml) {
    const f = mapFeatureAt(ml, world.e, world.n, ctx.tolerance(hit));
    if (!f) return null; // the layer's image covers its whole box: nothing of it here
    return { ...base, backdrop: ml.geomType === "polygon", layer: tr("Map layers"), title: ml.name, fields: attributeFields(f.attributes, new Set()) };
  }
  const set = ctx.structureSetOf(o);
  if (set) {
    if (hit.instanceId == null) return null;
    const r = set.rows?.[hit.instanceId];
    return { ...base, layer: tr("Surface structures"), title: set.name, fields: r ? structureIdentifyFields(r) : [] }; // #2271
  }
  if (o === ctx.terrainMesh) return { ...base, backdrop: true, layer: tr("Terrain"), title: tr("Terrain"), fields: [] };
  const kind = ctx.kindOf(o);
  if (!kind && !tipLines.length) return null;
  return { ...base, layer: kind || tr("3D view"), title: tipLines[0] || kind, fields: tipLines.slice(1).map((l) => ["", l]) };
}

// hits: three.js intersections, any order. Nearest first, one entry per object: a ray goes through a block model many times, and that is one answer.
// A block model, raster, map layer or terrain is behind nearly every click, translucent or not: a hole seen through one is what was clicked, so those backdrops come last.
export function describeHits(hits, ctx, max = 20) {
  const seen = new Set(), out = [];
  const backdrop = (d) => d.backdrop === true;
  for (const h of [...hits].sort((a, b) => a.distance - b.distance)) {
    if (seen.has(h.object) || !objectDrawn(h.object)) continue; // #4774 — its material too, as the cursor checks
    const d = describe(h, ctx);
    if (!d) continue;
    seen.add(h.object);
    out.push(d);
    if (out.length >= max) break;
  }
  // #2041 — 'Lithology: Lithology' with no hole, value or depth beside the interval itself: the same tube's batch mesh
  const real = new Set(out.filter((d) => !d.bare).map((d) => d.layer));
  const kept = out.filter((d) => !d.bare || !real.has(d.layer));
  return [...kept.filter((d) => !backdrop(d)), ...kept.filter(backdrop)];
}

// TASKS.csv #4775 (Codex audit 17, GS-137) — px screen pixels at a hit, in metres. A perspective camera: at the hit's distance, through the
// field of view. An orthographic one (the flat map view, which also carries the perspective fov, orthoTop.js): its frustum height over its zoom,
// the same at every depth; the perspective formula made the reach grow with the hit's depth.
export function pickTolerance(camera, distance, cssHeight, px = 6) {
  if (camera?.isOrthographicCamera) return (px * (camera.top - camera.bottom)) / ((camera.zoom || 1) * cssHeight);
  return (px * 2 * distance * Math.tan(((camera?.fov || 45) * Math.PI) / 360)) / cssHeight;
}
export { clickPoint } from "./clickPoint.js"; // TASKS.csv #2796 (moved for #2803)

// One click: the ray, everything it meets, described. r: the view's refs and data (useIdentify). { items, point of the first, camera distance }.
export function identifyAt(r, clientX, clientY) {
  const rect = r.mountRef.current.getBoundingClientRect(), camera = r.cameraRef.current;
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
  const hits = [...r.pickHits(rc)];
  // what hover never looks at: map layers and surface structures
  hits.push(...hitsInSlice(rc.intersectObjects([r.mapLayerGroupRef.current, r.surfStructGroupRef.current].filter(Boolean), true), r.slicePlanesRef?.current)); // #4770 — as pickHits
  const byObject = (ref) => new Map(Object.entries(ref.current).map(([id, m]) => [m, id]));
  const rasterIds = byObject(r.rasterMeshesRef), mapIds = byObject(r.mapLayerMeshesRef), setIds = byObject(r.surfStructObjsRef);
  const groups = new Map(Object.entries(r.layerGroupsRef.current).map(([k, g]) => [g, k]));
  const kinds = r.kinds.map(([ref, label]) => [ref.current, label]);
  const barItem = barItemAt(r.sceneRef?.current?.getObjectByName("trace_bars"), camera, rect, clientX, clientY, r.originRef.current, r.rlOffset, gridRlOf, r.slicePlanesRef?.current); // #4298 — a bar is placed in the shader: no ray finds it
  const items = describeHits(hits, {
    origin: r.originRef.current,
    rlOffset: r.rlOffset, // TASKS.csv #2809 — the mine grid's RL datum, when the project has one
    rayDirection: rc.ray.direction,
    units: r.units,
    meaningOf: (o, v, shown) => (r.codeDictionary ? codeMeaning(r.codeDictionary, groups.get(o.parent), v, shown) : null), // #2816
    leadFirst: () => leadFirst(r.assays, r.units), // #2938
    floorOf: (sym) => floorOfElement(r.assays, sym, r.units), // #3773
    setMembersOf: (m) => setMembersOf(m, r.voxelModels || []), // #3178
    isHole: (id) => r.tracesRef.current.some((t) => t.hole_id === id),
    traceOf: (id) => r.tracesRef.current.find((t) => t.hole_id === id)?.pts,
    assumedSpansOf: (id) => r.tracesRef.current.find((t) => t.hole_id === id)?.assumed || null, // #3761 — the stretches with no survey station
    collarOf: (id) => (r.collars || []).find((c) => c.hole_id === id) || null, // #3572 (4)
    layerOf: (o) => { const k = groups.get(o.parent); return k == null ? null : r.layerLabel(k); },
    layerKeyOf: (o) => groups.get(o.parent) ?? null, // #3529
    rasterOf: (o) => { const id = rasterIds.get(o); return id == null ? null : r.rasters.find((x) => String(x.id) === id); },
    mapLayerOf: (o) => { const id = mapIds.get(o); return id == null ? null : r.mapLayers.find((x) => String(x.id) === id); },
    structureSetOf: (o) => { const id = setIds.get(o.parent); return id == null ? null : r.surfaceStructures.find((x) => String(x.id) === id); },
    terrainMesh: r.terrainMeshRef.current,
    groundAt: r.terrain ? (x, y) => terrainGroundAt(r.terrain, x, y) : null, // #4177
    kindOf: (o) => { for (let n = o.parent; n; n = n.parent) { const k = kinds.find(([g]) => g === n); if (k) return k[1]; } return null; },
    tolerance: (h) => pickTolerance(camera, h.distance, rect.height), // 6 screen pixels at the hit, in metres (#4775: an orthographic view's too)
  });
  const logs = logsShown(r.layerGroupsRef.current); // #5775 — a mineral log's length that is not drawn: no mineral, or no reading
  if (logs.length) for (const it of items) if (it.hole && !it.collar) it.fields.push(...gapFields(logs, it.hole, it.point, r.tracesRef.current));
  if (!barItem) return items;
  const first = items.findIndex((it) => !inFrontOfBar(barItem, it, camera, rect.height)); // #5813: after what stands in front of it
  return first < 0 ? [...items, barItem] : [...items.slice(0, first), barItem, ...items.slice(first)];
}

// TASKS.csv #2938 (review #2876, WA iron) — an assay's elements came in sampleTip's fixed metal order (Cu, Au, Ag, Zn, Pb ...), so on an
// iron-ore sample Identify listed eight trace metals before Si, Al, P and LOI. The project's lead commodity from its own analyses
// (#2908's leadCommodity) now comes first, and with an iron, manganese or bauxite lead the major elements that make or spoil that grade
// follow it, before the metals. Worked out on the first click, from at most ~5,000 rows (every k-th), and kept per assay table.
const MAJORS = ["Fe", "Mn", "Al", "Si", "P", "LOI", "S", "Ti", "Ca", "Mg", "K", "Na"];
const leadCache = new WeakMap();
export function leadFirst(assays, units = {}) {
  if (!Array.isArray(assays) || !assays.length) return [];
  let out = leadCache.get(assays);
  if (out) return out;
  const k = Math.max(1, Math.ceil(assays.length / 5000)), rows = k === 1 ? assays : assays.filter((_, i) => i % k === 0);
  const f = {}, per = (sym) => (f[sym] ??= valueIn({ values: { [sym]: 1 } }, sym, "ppm", units || {}) ?? 1); // a unit is a factor: once per element
  const lead = leadCommodity(rows, (s, sym) => { const v = s.values[sym]; return v == null ? null : Number(v) * per(sym); });
  out = !lead ? [] : BULK_COMMODITIES.has(lead) ? [lead, ...MAJORS.filter((s) => s !== lead)] : [lead];
  leadCache.set(assays, out);
  return out;
}

export const identifyText = (it) => [it.layer, it.title, ...it.fields.map(([k, v]) => (k ? `${k}: ${v}` : v)), `${num(it.world.e, 1)} E, ${num(it.world.n, 1)} N, ${num(it.world.z, 1)} m${it.world.rl != null ? `, grid RL ${num(it.world.rl, 1)} m` : ""}`].join("\n"); // grid RL: #2809
