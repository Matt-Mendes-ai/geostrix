// TASKS.csv #5705 — the cross-section a sheet draws itself, in the section window's Report look (SectionReport's sheet mode): what the window
// sends with its picture, which way the sheet looks, how the drawing fills its frame at a round scale, and the key of what is drawn.
// Pure. Page text is English, as the other sheet items.
import { sectionAssayRows } from "./sectionIntercepts.js";
import { reportIntercepts, sectionAzimuth } from "./sectionReport.js";
import { LAYER_META } from "./layers.js";
import { M_PER_PAGE_PX } from "./captureScale.js";
import { colors } from "./theme.js";
import { sheetEnglish } from "./sheetText.js"; // #6046
import { rgbToLab, hexToRgb, labToRgb, rgbToHex } from "./colorRamp.js";
import { rampColour } from "./gradeRamp.js";
import { savedEdits } from "./callouts.js"; // #6063

export const SHEET_TEXT = 0.72; // SectionReport's text size on a sheet: its figures print at about 7 pt
export const SHEET_PAD = { x: 4, top: 30, bottom: 6 }; // round the plot, in the figure's px: the marks along the top stand above it
export const SHEET_SIDE = 42; // px kept free of holes at each side of the frame, for the elevations

const labOf = (hex) => rgbToLab(hexToRgb(hex));
// two class colours a reader tells apart on paper: clearly lighter and darker, or clearly another colour
export function classStep(a, b) {
  const p = labOf(a), q = labOf(b);
  return Math.abs(p[0] - q[0]) >= 10 || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) >= 20;
}
// The colours of the classes on a sheet, low to high: the view's own where every neighbour is a step apart (a near-white lowest one darkened, as it
// is drawn thin), else the grade ramp spread over them. The drawing and its key both take these.
export function sheetClassColours(colours) {
  if (!colours.every((c) => hexToRgb(c))) return colours;
  const [L, a, b] = labOf(colours[0] || "#000000");
  const own = colours.map((c, i) => (!i && L > 82 ? rgbToHex(labToRgb([80, a, b]).rgb) : c));
  return own.every((c, i) => !i || classStep(own[i - 1], c)) ? own : colours.map((_, i) => rampColour(i, colours.length));
}
const E = 1e-6;

const lineOf = (s) => {
  const len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1;
  return { len, ux: (s.bx - s.ax) / len, uy: (s.by - s.ay) / len };
};
// touching stretches of one colour and name are one mark
const merged = (rows) => {
  const out = [];
  for (const r of [...rows].sort((a, b) => String(a.hole_id).localeCompare(String(b.hole_id)) || a.from - b.from)) {
    const q = out[out.length - 1];
    if (q && q.hole_id === r.hole_id && q.color === r.color && q.label === r.label && q.thin === r.thin && r.from - q.to < E) q.to = Math.max(q.to, r.to);
    else out.push({ ...r });
  }
  return out;
};

// what the sheet draws from, out of the section window's own data: a plain object, saved with the sheet's picture
export function sectionSheetData(shown, { contacts = [], textFont, asTable = false, noDistance = false, names, callouts = null /* #6063: the section's labels */ } = {}) {
  const edits = savedEdits(callouts);
  if (!shown?.section || !shown.holes?.length) return null;
  const data = shown.sheetAssay ? { ...shown, ...shown.sheetAssay, points: [...(shown.points || []), ...(shown.sheetAssay.points || [])] } : shown; // a section that shows no assays still sends them for its sheet
  const results = reportIntercepts(data.points ? sectionAssayRows(data) : [], data.bestRule, data.holes); // the Report look's own rule
  const assays = (data.points || []).filter((p) => p.assay && !p.assay.pxrf);
  const classed = (data.assayLegend || []).filter((g) => g.grade && assays.some((p) => g.key === `assay_${p.assay.sym}`));
  const group = classed.find((g) => g.key === `assay_${results?.sym}`) || classed[0]; // the boxes' element, else the 3D view's first
  // each result's class by its value (the view may give two classes one colour), then the classes drawn get colours that tell them apart
  const items = group ? group.items.filter(([, color]) => color !== "transparent") : [], limits = group?.limits;
  const classOf = (p) => (limits?.length ? Math.max(0, limits.findIndex((l, i) => p.assay.value <= l || i === limits.length - 1)) : items.findIndex(([, color]) => color === p.color));
  const found = group ? assays.filter((p) => group.key === `assay_${p.assay.sym}`).map((p) => ({ p, i: classOf(p) })).filter((c) => c.i >= 0) : [];
  const present = [...new Set(found.map((c) => c.i))].sort((a, b) => a - b), cols = sheetClassColours(present.map((i) => items[i][1]));
  const marks = merged(found.map(({ p, i }) => ({ hole_id: p.hole_id, from: p.assay.from, to: p.assay.to, color: cols[present.indexOf(i)], ...(i === 0 && items.length > 1 ? { thin: true } : {}) })));
  const litho = `${LAYER_META.litho.label}: `;
  const rocks = merged((data.intervals || []).filter((r) => String(r.label).startsWith(litho)).map((r) => ({ hole_id: r.hole_id, from: r.from, to: r.to, color: r.color, label: r.label.slice(litho.length) })));
  const { name, epsg, crsSet } = data.project || {};
  const coverOf = data.unitTags?.cover || {}, coverNow = [...new Set(contacts.map((c) => c.unit))].filter((u) => u in coverOf).map((u) => [u, coverOf[u]]);
  return {
    section: data.section, ...(data.bent ? { bent: true } : {}) /* #5805 */, rlOffset: data.rlOffset || 0, title: data.title || "", textFont, wrongPaths: data.wrongPaths || null,
    holes: data.holes.map(({ hole_id, trace, runs, assumed, noDirection, world }) => ({ hole_id, trace: trace.map(({ x, y, z, md }) => ({ x, y, z, md })), ...(runs ? { runs } : {}), ...(assumed?.length ? { assumed } : {}), ...(data.bent && data.bestRule?.trueWidth && world ? { world } : {}) /* #5807 */, ...(noDirection ? { noDirection } : {}) })),
    plannedHoles: (data.plannedHoles || []).map((h) => ({ name: h.name, trace: h.trace.map(({ x, y, z }) => ({ x, y, z })) })),
    elevationProfile: data.elevationProfile || null, elevationProfileWide: data.elevationProfileWide || null,
    surfaceTraces: data.surfaceTraces || [], contacts, ...(coverNow.length ? { unitTags: { cover: Object.fromEntries(coverNow) } } : {}) /* #6144: kept with the sheet */, project: { name, epsg, crsSet }, results, marks, rocks, ...(asTable ? { asTable } : {}), /* #5790 */ ...(noDistance ? { noDistance } : {}), /* #5844 */ ...(names ? { names } : {}), // #5858: only once chosen
    ...(edits ? { callouts: edits } : {}), // #6063: the call-outs taken off, and the typed ones
    classes: present.map((i, k) => [`${items[i][0]} ${group.key.slice("assay_".length)}`, cols[k], ...(i === 0 && items.length > 1 ? [true /* thin */] : [])]), // "1–3 g/t Au"
  };
}

// a new sheet looks north for a line nearer east-west (west on the left), and west for one nearer north-south (south on the left)
export function sheetFlip(section) {
  const { ux, uy } = lineOf(section);
  return Math.abs(ux) >= Math.abs(uy) ? ux < 0 : uy < 0;
}
// within about 10° of the grid's eastings or northings: only then are they written along the top
export function gridAligned(section) {
  const { ux, uy } = lineOf(section);
  return Math.min(Math.abs(ux), Math.abs(uy)) <= Math.sin((10 * Math.PI) / 180);
}
// the same section looked at from the other side: the line turned round, and what is measured along it with it
export function flipSectionSheet(sd) {
  const s = sd.section, { len } = lineOf(s);
  const turned = (p) => p && p.map((q) => ({ ...q, d: len - q.d })).reverse();
  return {
    ...sd, section: { ...s, ax: s.bx, ay: s.by, bx: s.ax, by: s.ay, azimuth: (sectionAzimuth(s) + 180) % 360 },
    elevationProfile: turned(sd.elevationProfile), elevationProfileWide: turned(sd.elevationProfileWide),
    surfaceTraces: (sd.surfaceTraces || []).map((t) => ({ ...t, segs: t.segs.map(([l1, z1, l2, z2]) => [len - l1, z1, len - l2, z2]) })),
  };
}

// the largest round scale at which the section fits a drawing w x h px, and the stretch of line and of heights that then fills it
// -> { n, ve, lo, hi, z0, z1 } (lo / hi along the line, z0 / z1 elevations, map units) | null when no scale fits
export function sheetSectionFit(sd, w, h, presets, ve = 1) {
  const s = sd.section, { len, ux, uy } = lineOf(s), along = (p) => (p.x - s.ax) * ux + (p.y - s.ay) * uy;
  const plotW = w - 2 * SHEET_PAD.x, plotH = h - SHEET_PAD.top - SHEET_PAD.bottom, fs = (n) => n * 1.12 * SHEET_TEXT;
  let lo = 0, hi = len, zLo = Infinity, zHi = -Infinity;
  if (!(s.lengthM > 0)) {
    for (const hole of sd.holes) for (const p of hole.trace) {
      if (hole.runs && !hole.runs.some(([a, b]) => p.md >= a && p.md <= b)) continue;
      lo = Math.min(lo, along(p)); hi = Math.max(hi, along(p));
    }
    const m = 0.02 * (hi - lo); if (lo < 0) lo -= m; if (hi > len) hi += m;
  }
  const see = (z) => { if (Number.isFinite(z)) { zLo = Math.min(zLo, z); zHi = Math.max(zHi, z); } };
  for (const list of [sd.holes, sd.plannedHoles || []]) for (const hole of list) for (const p of hole.trace) see(p.z);
  for (const p of sd.elevationProfile || []) see(p.z);
  for (const c of sd.contacts || []) for (const p of c.points) see(p.z);
  if (!(zHi >= zLo)) { zLo = 0; zHi = 100; }
  const top = Number.isFinite(s.zTop) ? s.zTop : null, bottom = Number.isFinite(s.zBottom) ? s.zBottom : null;
  const above = top == null ? fs(40) : 0, below = bottom == null ? fs(34) : 0; // names and boxes over the collars, depths under the holes
  let h0 = Infinity, h1 = -Infinity; // the holes keep off the frame's sides, where the elevations are written
  for (const hole of sd.holes) for (const p of hole.trace) { const l = along(p); if (l >= lo && l <= hi) { h0 = Math.min(h0, l); h1 = Math.max(h1, l); } }
  for (const n of [...presets].sort((a, b) => a - b)) {
    const hs = (s.unitM || 1) / (n * M_PER_PAGE_PX), vs = hs * ve;
    const need = ((top ?? zHi) - (bottom ?? zLo)) * vs + above + below;
    if ((hi - lo) * hs > plotW + E || need > plotH + E) continue;
    const z1 = top ?? (bottom != null ? bottom + plotH / vs : zHi + (above + 0.6 * (plotH - need)) / vs); // most of the spare room above, for the boxes
    const half = plotW / hs / 2, side = (SHEET_SIDE - SHEET_PAD.x) / hs;
    const cMin = Math.max(hi - half, h1 + side - half), cMax = Math.min(lo + half, h0 - side + half); // with h0 = Infinity (no holes) both ends stand
    if (cMin > cMax + E) continue;
    const c = Math.max(cMin, Math.min(cMax, s.lengthM > 0 ? len / 2 : (lo + hi) / 2));
    return { n, ve, lo: c - half, hi: c + half, z0: z1 - plotH / vs, z1 };
  }
  return null;
}

const mark = (shape) => ({ svg: `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">${shape}</svg>` });
const stroke = (color, width, dash = "") => mark(`<line x1="1" y1="8" x2="15" y2="8" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
// the key: only what this section draws
export function sheetSectionKey(sd, colour, sheetText = sheetEnglish) {
  const INK = "#1a2028", out = [[sheetText("Drill hole"), INK, stroke(INK, 1.6)]];
  // "Projected" only where some of a hole is off the corridor; an assumed path is said in words, with the look (it does not show beside colours)
  const projected = (h) => h.runs && h.runs.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, h.trace.at(-1).md) - Math.max(a, h.trace[0].md)), 0) < h.trace.at(-1).md - h.trace[0].md - 0.5;
  if (sd.holes.some(projected)) out.push([sheetText("Projected"), INK, stroke(INK, 1.4, "4 2")]);
  if (sd.plannedHoles?.length) out.push([sheetText("Planned hole"), colors.planned, stroke(colors.planned, 2, "4 2")]);
  if (sd.elevationProfile?.length > 1) out.push([sheetText("Ground surface"), "#5b6673", stroke("#5b6673", 2.5)]);
  if (colour === "grade") out.push(...(sd.classes || []).map(([label, color, thin]) => (thin ? [label, color, mark(`<rect x="1" y="6.5" width="14" height="3" fill="${color}"/>`)] : [label, color])));
  else if (colour === "rocks") out.push(...[...new Map((sd.rocks || []).map((r) => [r.label, [r.label, r.color]])).values()].sort((a, b) => a[0].localeCompare(b[0])));
  for (const t of new Map((sd.surfaceTraces || []).map((t) => [t.name, t])).values()) out.push([t.name, t.color, stroke(t.color, 2)]);
  for (const c of new Map((sd.contacts || []).map((c) => [c.unit, c])).values()) out.push([c.unit, c.color || INK]);
  return out;
}

export const sheetColour = (sd, chosen) => (chosen === "rocks" && sd.rocks?.length ? "rocks" : sd.classes?.length && chosen !== "rocks" ? "grade" : sd.rocks?.length ? "rocks" : "none");
