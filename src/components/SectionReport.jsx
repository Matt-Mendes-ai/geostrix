// TASKS.csv #5668 — the Report look of a cross-section: a figure for a report, from the same payload the working view draws.
// Frame with elevations on both sides and eastings or northings on top, the ends named by direction, one stroke per hole with its name
// along it and its depth at the end, a marker per pad. The title block goes where labels.block says: on the section (default), below, above, left, right (off the section it is a long shallow strip below or above, a narrow column beside). Result boxes: #5669; filled geology: #5670.
// TASKS.csv #5704 — in GeoStrix's own figure style (docs/figure-standard.md): one left-aligned title block on the section: name, facts, key, scale bar.
import { groundToFrame } from "../lib/sectionGround.js";
import { FIG_VALUES } from "../help/diagrams/figureStyle.js";
import React, { useEffect } from "react";
import { sectionAssayRows } from "../lib/sectionIntercepts.js";
import { resultPlace } from "../lib/resultPlace.js"; // #5805
import { arrMin, arrMax } from "../lib/arrayStats.js";
import { t as tr, currentLanguage, RTL } from "../lib/i18n.js";
import { crsName } from "../lib/crsDefs.js";
import { bearingText } from "../lib/layoutLinks.js";
import { drawnZRange } from "../lib/sectionExtent.js";
import { defaultSectionVE, plotAspect } from "../lib/sectionVE.js";
import { colors } from "../lib/theme.js";
import { wrapText } from "../lib/figureFurniture.js";
import { compassName, windName, sectionAzimuth, niceStep, ticksIn, topMarks, padGroups, titleCorner, densify, reportIntercepts, placeBoxes, columnBoxes, fillColumn, clearLabels, gridBoxes, leadTo, spreadTies, sheetEndDepths, asideBoxes, sheetBoxes, fillAreas, closedRings, isOverburden, extendToEdges, nameSpot, insidePoints, roomBoxes, apartNames, settleNames, endNames } from "../lib/sectionReport.js";
import SectionResultTable from "./SectionResultTable.jsx"; // #5790
import { tableForm } from "../lib/sectionResultTable.js";
import { calloutEdits, removeCallout, editCallout, editBlock, blockText, plainText, directed } from "../lib/callouts.js"; // #6063
import { TextEditor, RemoveCross, NowTitle, NowNote } from "./CalloutText.jsx";
import { measureTableText } from "../lib/collarTable.js";
import { SHEET_TEXT, SHEET_PAD, gridAligned } from "../lib/sectionSheetData.js"; // #5705

// the figure's roles as plain values (the picture is exported as a file, always on white); units keep the project's own colours
const { ink: INK, context: QUIET, include: PAY, surface: PAPER } = FIG_VALUES.light;
// the second cut-off: the darkest role, so it stands out on any unit's fill; its bar is wider too
const HIGH = INK;
const EDGE = "#a35a00"; // #5805: a result near the edge of the corridor
// a label or a line that crosses geology keeps the paper round it
const HALO = { paintOrder: "stroke", stroke: PAPER, strokeWidth: 3, strokeLinejoin: "round" };

// #5705 — on a sheet each hole's name stands over its collar, one above another where they would run together. A crowded section (more than
// three high, or past the frame's sides) has its names upright, spread along the frame; where even those do not all fit, the holes in `first` (best
// intercepts first) are named and the others come back with `skip`, to be counted. `box` is the room a name takes, `leader` its line to the collar
const collarHalf = (pad) => (pad.ids.length > 1 ? 9 : 7); // px: half the width of a pad's marker, which is 1.5 times that high
function overCollars(pads, fs, x0, x1, first, inward = 0 /* #5858: px kept clear at the sides for the elevations; a name moves in from them, instead of all standing upright */, holes = null) {
  let all = [...pads].sort((a, b) => a.x - b.x).flatMap((pad) => pad.ids.map((id) => ({ id, pad, w: String(id).length * fs(8) + 6 })));
  const h = fs(16) /* clear of clearLabels' 1 px */, placed = [];
  let upright = false;
  const flat = all.map(({ id, pad, w }) => {
    const x = inward ? Math.max(x0 + inward + w / 2, Math.min(x1 - inward - w / 2, pad.x)) : pad.x;
    let level = 0;
    while (placed.some((r) => Math.abs(r.x - x) < (r.w + w) / 2 && r.level === level)) level++;
    placed.push({ x, w, level });
    if (level > 2 || x - w / 2 < x0 || x + w / 2 > x1) upright = true;
    const y = Math.min(pad.y - fs(9), pad.y - collarHalf(pad) * 1.5 - 3 + fs(6)) /* #5790: over the marker, which a pad of several holes has larger */ - level * h;
    return { id, x, y, ang: 0, collar: true, box: { x: x - w / 2, y: y - fs(16), w, h: fs(14) }, ...(level || Math.abs(x - pad.x) > w / 2 ? { leader: [x, y - fs(3), pad.x, pad.y - fs(10)] } : {}) };
  });
  if (!upright) return flat;
  x0 += inward || fs(40); x1 -= inward || fs(40); // clear of the elevations at the sides
  const gap = fs(14.5), groups = []; // neighbours that would touch are spread about their middle
  const fit = Math.max(1, Math.floor((x1 - x0) / gap)), rank = new Map([...first].reverse().map((id, i) => [id, first.length - i]));
  const kept = new Set([...all].sort((a, b) => (rank.get(a.id) || Infinity) - (rank.get(b.id) || Infinity)).slice(0, fit));
  const skipped = all.filter((it) => !kept.has(it)).map(({ id, pad }) => ({ id, x: pad.x, y: pad.y, ang: 0, collar: true, skip: true }));
  all = all.filter((it) => kept.has(it));
  for (const it of all) {
    let g = { items: [it], sum: it.pad.x };
    const start = (v) => Math.max(x0 + gap / 2, Math.min(x1 - gap / 2 - (v.items.length - 1) * gap, v.sum / v.items.length - ((v.items.length - 1) * gap) / 2));
    while (groups.length && start(groups.at(-1)) + groups.at(-1).items.length * gap > start(g)) {
      const last = groups.pop();
      g = { items: [...last.items, ...g.items], sum: last.sum + g.sum };
    }
    g.at = start(g);
    groups.push(g);
  }
  return skipped.concat(groups.flatMap((g) => {
    let base = arrMin(g.items.map((it) => it.pad.y)) - fs(26);
    if (holes) { // #5858: over a hole drilled upward, unless that is far
      const tall = arrMax(g.items.map((it) => it.w)), hit = holes.filter(([x, y]) => x > g.at - gap && x < g.at + g.items.length * gap && y < base + 4 && y > base - tall - fs(140)).map((p) => p[1]);
      if (hit.length && arrMin(hit) > base - fs(140)) base = arrMin(hit) - 6;
    }
    return g.items.map(({ id, pad, w }, i) => {
      const x = g.at + i * gap;
      return { id, x: x + fs(9.5), y: base - w / 2, ang: -90, collar: true, box: { x: x - fs(6.5), y: base - w, w: fs(13), h: w }, leader: [x, base, pad.x, pad.y - fs(10)] };
    });
  }));
}

// #5858 — the same in the Report, whose collars stand at different heights: a name goes up a row, or under
// the collar of a hole drilled upward, where another pad's marker or a hole would cross it
function collarNames(pads, fs, x0, x1, first, holes, side) {
  const names = overCollars(pads, fs, x0, x1, first, side, holes), h = fs(16), put = [];
  if (names.some((n) => n.ang)) return names;
  const marks = pads.map((p) => { const k = collarHalf(p); return { x: p.x - k, y: p.y - k * 1.5, w: 2 * k, h: k * 1.5 }; }), meets = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  return names.map((n) => {
    const pad = pads.find((p) => p.ids.includes(n.id));
    const at = [n.box.y, n.box.y - h, n.box.y - 2 * h, ...[0, 1, 2].map((i) => pad.y + 5 + i * h), ...Array.from({ length: 6 }, (_, i) => n.box.y - (i + 3) * h)].map((y) => ({ ...n.box, y })).filter((r) => ![...marks, ...put].some((o) => meets(r, o)));
    const box = at.find((r) => !holes.some(([x, y]) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)) || at[0];
    if (!box) return { ...n, skip: true };
    put.push(box);
    const y = box.y + fs(16);
    return { ...n, y, box, ...(n.leader || y !== n.y ? { leader: y > pad.y ? [n.x, box.y, pad.x, pad.y] : [n.x, y - fs(3), pad.x, pad.y - fs(10)] } : {}) };
  });
}
// #5858 — a name moved in from the elevations, or up a row, goes back toward its own collar as far as it stands clear of the rects, the other names and the holes
function nearCollars(names, pads, fs, frame, rects, holes) {
  const out = [...names], meets = (a, b) => a.x < b.x + b.w + 1.5 && a.x + a.w + 1.5 > b.x && a.y < b.y + b.h + 1.5 && a.y + a.h + 1.5 > b.y; // the air clearLabels asks for
  const far = (n) => Math.abs(n.x - pads.find((p) => p.ids.includes(n.id)).x);
  for (const n of names.filter((o) => o.box && !o.ang && !o.skip && o.leader).sort((a, b) => far(b) - far(a))) {
    const i = out.indexOf(n), pad = pads.find((p) => p.ids.includes(n.id)), { w, h } = n.box, low = Math.min(pad.y - fs(9), pad.y - collarHalf(pad) * 1.5 - 3 + fs(6)), own = Math.max(frame.x + w / 2, Math.min(frame.x + frame.w - w / 2, pad.x));
    if (n.y > pad.y) continue; // under its collar
    const box = [low, n.y].flatMap((y) => [0, 0.25, 0.5, 0.75].map((t) => ({ x: own + (n.x - own) * t - w / 2, y: y - fs(16), w, h })))
      .find((r) => r.y >= frame.y && ![...rects, ...out.filter((o) => o !== n && o.box && !o.skip).map((o) => o.box)].some((o) => meets(r, o)) && !holes.some(([x, y]) => x > r.x && x < r.x + w && y > r.y && y < r.y + h));
    if (!box) continue;
    const x = box.x + w / 2, y = box.y + fs(16), { leader: _, ...rest } = n;
    out[i] = { ...rest, x, y, box, ...(y < low - 1 || Math.abs(x - pad.x) > w / 2 ? { leader: [x, y - fs(3), pad.x, pad.y - fs(10)] } : {}) };
  }
  return out;
}

const LISTED = 6; // #5714: results listed in the title block, twice as many when there is room under it; the rest are counted

// the place for a block of this size in the area with no mark in it, the lowest first and then the nearest to a side; null when there is none
function freeSpot(marks, { w, h }, area) {
  const xs = [], last = area.x + area.w - w - 8;
  for (let x = area.x + 8; x < last; x += 16) xs.push(x);
  if (last >= area.x + 8) xs.push(last);
  xs.sort((a, b) => Math.min(a - area.x, last - a) - Math.min(b - area.x, last - b));
  // #5714: the marks sorted by height once, and each band's by x, so a tall section with many marks is not read again at every height
  const byY = [...marks].sort((a, b) => a[1] - b[1]);
  const from = (n, at, over) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (over(at(m))) hi = m; else lo = m + 1; } return lo; };
  for (let y = area.y + area.h - h - 8; y >= area.y; y -= 16) {
    const a = from(byY.length, (i) => byY[i][1], (v) => v > y - 4), b = from(byY.length, (i) => byY[i][1], (v) => v >= y + h + 4);
    const band = Float64Array.from({ length: b - a }, (_, i) => byY[a + i][0]).sort();
    const x = xs.find((v) => { const i = from(band.length, (k) => band[k], (at) => at > v - 4); return !(band[i] < v + w + 4); });
    if (x != null) return { x, y };
  }
  return null;
}

const TIE = "\uE000"; // #5829: a space a line is not broken at
// #5829: a phrase with a direction of its own (Unicode isolates) that wraps opens it again on the next line, and closes it at each line's end
function reopened(lines) {
  let open = "";
  return lines.map((l) => {
    const start = open;
    for (const c of l) if (c === "\u2066" || c === "\u2067") open += c; else if (c === "\u2069") open = open.slice(0, -1);
    return start + l + "\u2069".repeat(open.length);
  });
}

export default function SectionReport({ data, svgRef, geomRef, vExag: vExagIn = null, onAutoVE = null, textScale: chosen = 1, textFont, printing = false, printSpanM = null, contacts = [], labels = null, onMoveLabel = null, onCallouts = null, sheet = null }) {
  const { holes = [], section, elevationProfile: ownGround = null, surfaceTraces = [], plannedHoles = [], title = "", rlOffset = 0, project = null } = data;
  const uid = React.useId().replace(/\W/g, "");
  const autoRef = React.useRef(null), dragRef = React.useRef(null);
  const [drag, setDrag] = React.useState(null); // a box or the title block being dragged: { key, off }
  // TASKS.csv #6063 — call-outs taken off, and text typed over: kept with the labels (lib/callouts.js), changed on the section window's own screen only
  const [typing, setTyping] = React.useState(null); // the text being typed: { box: key } or { block: paragraph }
  const rootRef = React.useRef(null), backRef = React.useRef(null); // after typing closed with the keys, the focus goes back to what was typed in
  useEffect(() => { if (typing || !backRef.current) return; const all = [...(rootRef.current?.ownerSVGElement?.querySelectorAll("[data-focus]") || [])]; all.find((el) => el.getAttribute("data-focus") === backRef.current)?.focus({ preventScroll: true }); backRef.current = null; });
  const live = !!onCallouts && !printing && !sheet, edited = (sheet ? data.callouts : labels) || null;
  useEffect(() => { if (autoRef.current != null && vExagIn == null) onAutoVE?.(autoRef.current); });
  // TASKS.csv #5705 — sheet { w, h, fit, colour, marks, rocks, results }: the drawing alone, filling a sheet's frame at its round scale (the sheet has the title block and key)
  const results = React.useMemo(() => (sheet ? sheet.results : reportIntercepts(data.points ? sectionAssayRows(data) : [], data.bestRule, data.holes)), [sheet?.results, data.points, data.assayBelow, data.assayWhole, data.holes, data.bestRule]);
  if (!section) return null;
  const textScale = (sheet ? SHEET_TEXT : chosen) * 1.12, ts = Math.max(1, textScale), fs = (n) => +(n * textScale).toFixed(2);
  // #5855: a figure's smallest text prints at 7 pt, so on an exported copy the title block is drawn larger as a whole: its smallest line (9.5) is then as
  // large as the smallest elsewhere (11), and the block is sized for the text it carries
  const blockK = printing ? 11 / 9.5 : 1, bf = (n) => fs(n * blockK);
  // #5827 / #5828: boxes and wrapped lines are sized from a count of characters fitted to the figure font; where the page can measure, a wider font is allowed for
  const face = typeof document === "undefined" ? null : measureTableText(textFont || "'Exo 2', sans-serif"), SAMPLE = "Section looking north: 12.5 m @ 0.45 g/t Au";
  const wide = face ? Math.max(1, face(SAMPLE, 100) / measureTableText("'Exo 2', sans-serif")(SAMPLE, 100)) * (printing ? 1.05 : 1) /* #5855: print has room to spare, a line of wide letters has not */ : 1;
  const W = sheet ? sheet.w : 900, PAD = sheet ? SHEET_PAD.x : Math.round(24 * ts), HEAD = sheet ? SHEET_PAD.top : Math.round(44 * ts);
  const { ax, ay, bx, by } = section;
  const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
  const along = (x, y) => (x - ax) * ux + (y - ay) * uy;
  const unitM = section.unitM || 1, unit = unitM === 1 ? "m" : "ft"; // of a coordinate only (#5808): depths, elevations and distances are in metres on every map (#5334)

  let minL = 0, maxL = len, minZ = Infinity, maxZ = -Infinity;
  const inRun = (h, md) => !h.runs || h.runs.some(([a, b]) => md >= a && md <= b);
  holes.forEach((h) => h.trace.forEach((p) => { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }));
  if (!(section.lengthM > 0)) {
    holes.forEach((h) => h.trace.forEach((p) => { if (!inRun(h, p.md)) return; const l = along(p.x, p.y); minL = Math.min(minL, l); maxL = Math.max(maxL, l); }));
    const m = 0.02 * (maxL - minL); if (minL < 0) minL -= m; if (maxL > len) maxL += m;
  }
  if (printing && Number(printSpanM) > maxL - minL) { const c = (minL + maxL) / 2; minL = c - printSpanM / 2; maxL = c + printSpanM / 2; }
  for (const p of ownGround || []) { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  for (const c of contacts) for (const p of c.points) { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  for (const h of plannedHoles) for (const p of h.trace) { minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  if (!Number.isFinite(minZ)) { minZ = 0; maxZ = 100; }
  const z = drawnZRange(minZ, maxZ, section.zTop, section.zBottom), rawTop = maxZ;
  const autoVE = defaultSectionVE(len, maxZ - minZ, typeof window !== "undefined" ? plotAspect(window.innerWidth, window.innerHeight) : null);
  autoRef.current = autoVE;
  const vExag = sheet ? sheet.fit.ve : vExagIn ?? autoVE ?? 1;
  minZ = z.minZ; maxZ = z.maxZ;

  const side = fs(48); // the elevation marks' width
  // the title block: project, the side looked from, projection and VE, key, scale bar
  const best = (results?.rows || []).filter((r) => holes.some((h) => h.hole_id === r.hole_id));
  // #6063: each paragraph of the title block by its name, as typed where it was; those whose own text reads otherwise now are kept to say so
  const own = {}, stale = {}, lang = currentLanguage();
  const para = (id, text) => { own[id] = text; const b = sheet ? { text } : blockText(edited, id, text, lang); if (b.changed) stale[id] = text; return b.edited ? plainText(b.text).split("\n").map(directed).join("\n") : b.text; };
  const keys = [
    ["hole", tr("Drill hole")],
    holes.some((h) => h.runs) && ["projected", tr("Projected")],
    holes.some((h) => h.assumed?.length) && ["assumed", tr("Assumed path")],
    plannedHoles.length && ["planned", tr("Planned hole")],
    ownGround?.length > 1 && ["ground", tr("Ground surface")],
    best.length && ["bar", `≥ ${+results.cutoff.toPrecision(3)} ${results.unit} ${results.sym}`],
    results?.includeCutoff != null && best.some((r) => r.including.length) && ["high", `≥ ${+results.includeCutoff.toPrecision(3)} ${results.unit} ${results.sym}`],
    ...[...new Map(surfaceTraces.map((s) => [s.name, ["line", s.name, s.color]])).values()],
    ...[...new Map(contacts.map((c) => [c.unit, [c.kind === "outline" ? "body" : (c.kind || "contact") === "contact" ? "fill" : "line", c.unit, c.color]])).values()],
  ].filter(Boolean).slice(0, 14).map(([kind, label, color]) => { const id = `key:${kind}${color ? `:${label}` : ""}`; return [kind, para(id, label), color, id]; }).filter(([, label]) => label);
  const logoH = project?.logo ? fs(40) : 0;
  const look = sectionAzimuth(section) - 90;
  const corridor = section.corridor ? tr("±{corridor} m from the line", { corridor: Math.round(section.corridor * unitM) }) : null;
  const autoFacts = [project?.crsSet === false ? "" : crsName(project?.epsg), vExag * unitM !== 1 ? `VE ${+(vExag * unitM).toPrecision(2)}×` : tr("no vertical exaggeration"), ...(corridor ? [corridor] : [])];
  // the projection, then the rest on one line; in a column each on its own, until typed over
  const rest = autoFacts.slice(1).join(" · "), restTyped = para("rest", rest), facts = [para("crs", autoFacts[0] || ""), ...(restTyped === rest ? autoFacts.slice(1) : [restTyped])];
  const heading = para("heading", (project?.name || title || tr("Cross-section")).slice(0, 60)), looking = para("looking", tr("Section looking {look} ({az}°)", { look: bearingText(look), az: Math.round(((look % 360) + 360) % 360) }));
  // #5714: with no element ticked there is no result to show, and the block says why
  const dilutionText = para("dilution", best.length > 0 ? tr("≤ {d} m dilution · downhole lengths", { d: +results.dilution.toPrecision(3) }) : data.noElement ? tr("No assay element ticked.") : "");
  // TASKS.csv #5714 — results with no box are listed in the block: about how many, for its height (the boxes are placed after it)
  const asTable = sheet ? !!sheet.table : labels?.results === "table"; // #5790: no boxes, so no list of what has none
  const cap = asTable ? 0 : labels?.boxes ?? (holes.length > 8 && data.points?.length ? 6 : 8);
  let unboxed = cap > 0 ? Math.max(0, best.length - Math.min(cap, holes.length > 8 && data.points?.length ? new Set(best.map((r) => r.hole_id)).size : best.length)) : 0;
  // #5798: the drawing is written left to right, so in an Arabic line the number after the word for "from" took its direction and left "m" behind
  // ("4.16 [from] m"). Each value is kept left to right and the phrase as a whole right to left (Unicode isolates, which take no room)
  const say = (key, vars) => (RTL.has(currentLanguage()) ? `\u2067${tr(key, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, `\u2066${v}\u2069`])))}\u2069` : tr(key, vars));
  // #5848: the plane the true widths come from, written wherever one shows (a result table shows none)
  const plane = results?.trueWidth || null, degrees = (v, pad) => `${String(+v.toFixed(1)).replace(/^\d+/, (n) => n.padStart(pad, "0"))}°`;
  const planeText = para("plane", plane && !asTable && cap > 0 && best.length ? say("true width: dip {dip}, dip direction {dir}", { dip: degrees(plane.dip, 1), dir: degrees(plane.dipDir, 3) }) : "");
  // #5829: a listed result is not wrapped between its grade and its element ("g/t | Au"): each side of the "@" holds together, TIE standing for its spaces
  const tie = (s) => s.split(" @ ").map((p) => p.replace(/ /g, TIE)).join(" @ ");
  const listLine = (r) => `${r.hole_id}: ${say("{v} from {m}", { v: tie(r.text), m: tie(`${r.from.toFixed(2)} m`) })}`;
  // where everything sits inside the block, for one of its three shapes: "block" (on the section), "strip" (below / above), "column" (beside)
  const blockForm = (kind) => {
    const strip = kind === "strip", w = Math.round(strip ? W - 2 * PAD : (kind === "column" ? 176 * textScale : 290 * ts) * blockK);
    const headW = strip ? Math.min(bf(230), w - 28 /* #5855: text so large that the name is as wide as the strip */) : w - 20, sideW = headW;
    // a strip with no room for two key columns beside the name (large print text) carries the key on a second row
    const beside = Math.floor((w - headW - 28) / bf(112)), stacked = strip && beside < 2;
    const mostCols = strip ? Math.max(1, stacked ? Math.min(4, Math.floor((w - 28) / bf(132))) : Math.max(2, Math.min(beside, Math.ceil(keys.length / 5)))) /* about as tall as the name and scale bar beside it */ : kind === "column" ? 1 : 2;
    const colOf = (n) => (strip ? (stacked ? w - 28 : w - headW - 28) / n : (w - 20) / n);
    let cols = mostCols; while (cols > 1 && keys.some(([, label, , id]) => label !== own[id] && String(label).length > Math.floor((colOf(cols) - bf(29)) / bf(5.2)))) cols--; // #6063: a typed name is not cut while fewer columns hold it
    const colW = strip ? (stacked ? w - 28 : w - headW - 28) / cols : (w - 20) / cols, rows = Math.ceil(keys.length / cols);
    const head = [];
    let y = logoH + bf(19);
    const say = (id, text, size, char, width, step, more_) => { if (!text) return; for (const line of reopened(wrapText(text, Math.max(8, Math.floor(width / (bf(char) * wide)))))) { head.push({ text: line, y, size, id, step, ...more_ }); y += bf(step); } };
    say("heading", heading, 15, 8.4, headW, 16, { bold: true });
    say("looking", looking, 12, 6, headW, 14);
    for (const [i, fact] of (kind !== "column" ? [facts[0], facts.slice(1).join(" · ")] : facts).entries()) say(i ? "rest" : "crs", fact, 10.5, 5.2, headW, 12, { quiet: true });
    const noteLines = (width) => [dilutionText, planeText].reduce((n, t) => n + (t ? wrapText(t, Math.floor(width / (bf(5) * wide))).length : 0), 0) + (best.length ? (width < bf(230) ? 2 : 1) : 0)
      + (unboxed ? Math.min(unboxed, LISTED) * wrapText(listLine(best[best.length - 1]), Math.floor(width / (bf(5) * wide))).length : 0);
    const keyH = rows * bf(15);
    // the data credit is written whole: a licence's last words are not cut. A short one stays on its one line
    const said = String(project?.dataCredit ?? ""), capitals = (said.match(/[A-Z]/g) || []).length / (said.length || 1);
    const credit = !said ? [] : said.length <= (kind === "column" ? 32 : 60) ? [said] : wrapText(said, Math.floor((w - 28) / (bf(4.8 + 1.5 * capitals) * wide))), creditH = credit.length ? bf(13) + (credit.length - 1) * bf(11) : 0;
    if (strip) {
      const bar = { x: 14 + bf(9), y: y - bf(5), len: bf(100) }, notes = { x: 14, y: bar.y + bf(19), width: headW };
      const left = bar.y + bf(14) + noteLines(headW) * bf(12);
      const key = stacked ? { x: 14, y: left + bf(14) } : { x: 14 + headW, y: logoH + bf(19) };
      const h = (stacked ? left + bf(8) + keyH : Math.max(left, logoH + bf(10) + keyH)) + creditH + bf(4);
      return { kind, w, h, credit, creditH, cols, colW, head, key, bar, notes, rules: [stacked ? [14, left + bf(1), w - 10, left + bf(1)] : [headW + 4, bf(8), headW + 4, h - bf(8)]] };
    }
    const ruleY = y - bf(7), keyY = y + bf(9), barY = keyY + keyH - bf(5);
    return { kind, w, credit, creditH, cols, colW, head, key: { x: 14, y: keyY }, bar: { x: 14 + bf(9), y: barY, len: kind === "column" ? bf(96) : bf(174) }, notes: { x: 14, y: barY + bf(19), width: sideW }, rules: [[14, ruleY, w - 10, ruleY]], h: barY + bf(14) + noteLines(sideW) * bf(12) + creditH + bf(6) };
  };
  const onBlock = blockForm("block"), boxW = onBlock.w, boxH = onBlock.h;

  const crowded = holes.length > 8 && !!data.points?.length;
  // TASKS.csv #5858 — where the holes' names stand. A choice of the Report's own: `labels.mode` is the Working view's, and was saved as "at the collar" while
  // the Report wrote them along the holes. A sheet has them over the collars unless told otherwise (#5705)
  const nameMode = sheet ? sheet.names || "collar" : labels?.names || "along", atCollar = nameMode === "collar" || nameMode === "both", atEnd = nameMode === "end" || nameMode === "both";
  const firstNamed = (results?.rows || []).map((r) => r.hole_id);
  const zW = arrMax([minZ, maxZ].map((v) => Math.round(v + (Number.isFinite(rlOffset) ? rlOffset : 0)).toLocaleString("en-CA").length + 2)) * fs(6.8) + 6; // an elevation at a side
  const sideW = Math.max(zW, fs(40)) + 2; // and what a name moved in from it keeps
  const distance = sheet ? !data.noDistance : labels?.distance !== false; // #5844: the line that says how far off the section, on unless turned off
  const wasRowH = fs(20) + (holes.some((h) => h.runs?.length !== 1 || h.runs[0][1] - h.runs[0][0] < h.trace[h.trace.length - 1].md - 0.01) ? 4 : 3) * fs(15) + 8, rowH = wasRowH + (!!plane + distance) * fs(15); // #5805: a line for the distance, one for the true width
  const rowsOf = (tall) => (crowded && !asTable ? Math.min(Math.ceil(Math.min(new Set(best.map((r) => r.hole_id)).size, labels?.boxes ?? 6) / 3), Math.floor((300 * ts - fs(34)) / tall)) : 0), rowsN = rowsOf(rowH);

  // #5789: results in three or more holes of one pad are boxed in a column beside them, so no sky is kept above the ground for a grid
  const cut = [...new Set(best.map((r) => r.hole_id))].map((id) => holes.find((h) => h.hole_id === id).trace?.[0]).filter(Boolean);
  const fanned = !sheet && !asTable && cut.length > 2 && cut.every((p) => Math.hypot(p.x - cut[0].x, p.y - cut[0].y, p.z - cut[0].z) <= 8), skyRows = fanned ? 0 : rowsN;

  // a lower corner clear of holes, bars and end depths; with none, the drawn line is carried up to 25 % further (real section, never
  // stretched, and only when Length is Auto); failing that the block goes under the figure
  const lz2 = (p) => [along(p.x, p.y), p.z];
  const lines2 = [...holes.map((h) => ({ pts: h.trace.map(lz2), end: true })), ...plannedHoles.map((h) => ({ pts: h.trace.map(lz2) }))].filter((l) => l.pts.length > 1);
  const where = labels?.block || "section", onSection = where === "section"; // #5704
  const lowL = minL, highL = maxL, lowZ = minZ, highZ = maxZ; // before room is made for the boxes and the title block
  const nameSky = (lo, hi, hs, vs) => { // #5858: how far the names at the collars reach above the highest point drawn
    if (!atCollar) return 0;
    const at = ([l, v]) => [PAD + (l - lo) * hs, (rawTop - v) * vs], own = holes.filter((h) => h.trace?.length > 1).map((h) => ({ id: h.hole_id, pts: h.trace.map((p) => at(lz2(p))) }));
    const pads = padGroups(own.filter((h) => h.pts[0][0] >= PAD && h.pts[0][0] <= W - PAD).map((h) => ({ id: h.id, x: h.pts[0][0], y: h.pts[0][1] })));
    return Math.max(0, -arrMin([0, ...collarNames(pads, fs, PAD, W - PAD, firstNamed, own.flatMap((h) => densify(h.pts, 3)), sideW).filter((n) => n.box).map((n) => n.box.y)]));
  };
  const roomAt = (lo, hi, under = 0 /* #5704: pixels of section added below the holes for the title block */, sky = skyRows * rowH) => {
    const hs = (W - 2 * PAD) / (hi - lo), vs = hs * vExag;
    let z0 = lowZ, z1 = highZ;
    if (!Number.isFinite(section.zTop) && Number.isFinite(rawTop)) { const up = nameSky(lo, hi, hs, vs); z1 = rawTop + Math.max(sky ? sky + fs(34) : fs(40), up && sky + up + fs(26)) / vs; }
    if (!Number.isFinite(section.zBottom)) {
      z0 -= fs(atEnd ? 50 : 34) / vs; // the depth written past the deepest hole, and the name under it
      if (holes.length > 3 && !asTable && (data.points?.length || 0) > 0) z0 = Math.min(z0, z1 - (380 * ts) / vs); // and room for the boxes
    }
    z0 -= under / vs;
    const ph = Math.max(Math.round(260 * ts), Math.round((z1 - z0) * vs));
    const at = ([l, v]) => [PAD + (l - lo) * hs, HEAD + ph - (v - z0) * vs];
    const marks = lines2.flatMap((l) => {
      const pts = l.pts.map(at), out = densify(pts);
      if (!l.end) return out;
      const e = pts[pts.length - 1], f = pts[pts.length - 2], d = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1;
      const x = e[0] + ((e[0] - f[0]) / d) * fs(20), y = e[1] + ((e[1] - f[1]) / d) * fs(20);
      return [...out, ...[-20, 0, 20].flatMap((dx) => [[x + fs(dx), y - fs(6)], [x + fs(dx), y + fs(6)], ...(atEnd ? [[x + fs(dx * 1.6), y + fs(20)]] : [])])];
    });
    const area = { x: PAD + side, y: HEAD, w: W - 2 * PAD - 2 * side, h: ph };
    let corner = titleCorner(marks, { w: boxW, h: boxH }, area);
    // TASKS.csv #5704 — no clear lower corner: anywhere clear of the holes, the ground line and the drawn bodies (above the ground, between holes)
    if (!corner && onSection && !sky) { // not on a crowded section: its boxes stand up there and their leaders cross the middle
      const solid = [...marks, ...densify((ownGround || []).map((p) => at([p.d, p.z]))), ...contacts.filter((c) => c.kind === "outline").flatMap((c) => insidePoints(c.points.map((p) => at(lz2(p)))))];
      corner = freeSpot(solid, { w: boxW, h: boxH }, { ...area, y: area.y + fs(22), h: area.h - fs(22) });
    }
    return { lo, hi, minZ: z0, maxZ: z1, plotH: ph, corner, marks };
  };
  const roomWith = (sky) => {
    let room = roomAt(lowL, highL, 0, sky);
    if (onSection && !room.corner && !(section.lengthM > 0) && !printing) {
      const leftHeavy = room.marks.filter((p) => p[0] < W / 2).length > room.marks.length / 2, span = highL - lowL;
      for (const [f, left] of [0.08, 0.16, 0.25].flatMap((g) => [[g, !leftHeavy], [g, leftHeavy]])) {
        const t = roomAt(left ? lowL - f * span : lowL, left ? highL : highL + f * span, 0, sky);
        if (t.corner) { room = t; break; }
      }
    }
    // still no clear corner: the section goes deeper, so the block is on it (a typed Bottom is kept; then the block goes under)
    for (let under = fs(24); onSection && !room.corner && !Number.isFinite(section.zBottom) && under < boxH + fs(48); under += fs(24)) {
      const deeper = roomAt(lowL, highL, under, sky);
      if (deeper.corner) room = deeper;
    }
    return room;
  };
  let room = sheet ? { lo: sheet.fit.lo, hi: sheet.fit.hi, minZ: sheet.fit.z0, maxZ: sheet.fit.z1, plotH: sheet.h - HEAD - SHEET_PAD.bottom - (sheet.table?.h || 0), corner: null, marks: [] } : roomWith(skyRows * rowH);
  const widened = room.lo < minL || room.hi > maxL;
  ({ lo: minL, hi: maxL, minZ, maxZ } = room);
  const elevationProfile = ((widened || sheet) && groundToFrame(data.elevationProfileWide, minL, maxL)) || ownGround;

  const hScale = (W - 2 * PAD) / (maxL - minL), vScale = hScale * vExag;
  const plotH = room.plotH;
  const frame = { x: PAD, y: HEAD, w: W - 2 * PAD, h: plotH };
  const sx = (l) => frame.x + (l - minL) * hScale;
  const sz = (v) => frame.y + frame.h - (v - minZ) * vScale;
  const P = (p) => [sx(along(p.x, p.y)), sz(p.z)];
  const str = (pts) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  if (geomRef) geomRef.current = { hScale, span: maxL - minL, ve: vExag, fit: null };

  const az = sectionAzimuth(section);
  const step = niceStep(maxZ - minZ, Math.max(2, Math.round(frame.h / (110 * ts))));
  const rlOff = Number.isFinite(rlOffset) ? rlOffset : 0;
  const zMarks = ticksIn(minZ + rlOff, maxZ + rlOff, step).map((v) => ({ v, y: sz(v - rlOff) })).filter((m) => m.y > frame.y + fs(sheet ? 40 : 30 /* clear of the direction letters */) && m.y < frame.y + frame.h - 4);
  const gz = elevationProfile?.length > 1 ? [elevationProfile[0].z, elevationProfile[elevationProfile.length - 1].z] : []; // the ground at each side
  const letters = !!sheet && !gridAligned(section); // #5705: off the grid, the distance along the section, never eastings
  // what stands at the two ends. #6046: on a new sheet the plan's letters, each with its direction; a sheet saved before keeps A and B
  const endText = [az + 180, az].map((v, i) => { const wind = compassName(v); return !sheet?.ends ? (!letters ? wind : i ? `${wind}  B` : `A  ${wind}`) : sheet.ends.names ? `${sheet.ends.names[i]} (${windName(v)})` : windName(v); });
  const top = letters ? { axis: "", marks: ticksIn(0, (maxL - minL) * unitM, niceStep((maxL - minL) * unitM, 6)).map((v) => ({ value: v, l: minL + v / unitM })) } : topMarks(section, minL, maxL, sheet ? 5 : 4);
  const num = (v) => Math.round(v).toLocaleString("en-CA").replace(/,/g, " ");

  // holes: solid where in the corridor, dashed where projected from further off, a pale sleeve where no survey says where it went
  const drawn = holes.filter((h) => h.trace?.length > 1).map((h) => {
    const at = (md) => {
      const t = h.trace; let i = 1; while (i < t.length - 1 && t[i].md < md) i++;
      const a = t[i - 1], b = t[i], f = b.md === a.md ? 0 : Math.max(0, Math.min(1, (md - a.md) / (b.md - a.md)));
      return P({ x: a.x + f * (b.x - a.x), y: a.y + f * (b.y - a.y), z: a.z + f * (b.z - a.z) });
    };
    const piece = (m0, m1) => [at(m0), ...h.trace.filter((p) => p.md > m0 && p.md < m1).map(P), at(m1)];
    const pts = h.trace.map(P);
    return { id: h.hole_id, pts, projected: !!h.runs, solid: h.runs ? h.runs.map(([a, b]) => piece(a, b)) : [pts], assumed: (h.assumed || []).map((s) => piece(s.from, s.to)), eoh: h.trace[h.trace.length - 1].md, collar: pts[0], at };
  });
  const planned = plannedHoles.filter((h) => h.trace?.length > 1).map((h) => ({ name: h.name, pts: h.trace.map(P) }));
  const inFrame = ([x, y]) => x >= frame.x && x <= frame.x + frame.w && y >= frame.y && y <= frame.y + frame.h;
  const pads = padGroups(drawn.filter((h) => inFrame(h.collar)).map((h) => ({ id: h.id, x: h.collar[0], y: h.collar[1] })));

  // #5705: on a sheet the holes are coloured by grade class or rock type
  const coloured = !sheet ? [] : ((sheet.colour === "grade" ? sheet.marks : sheet.colour === "rocks" ? sheet.rocks : []) || []).filter((m) => drawn.some((h) => h.id === m.hole_id));
  // the hole's name along its trace, about three quarters down the part in the frame, always read left to right
  // (#5802: where that would cross another name, a little up or down the hole)
  const placesAlong = (h, shares) => {
    const vis = densify(h.pts, 8).filter(inFrame);
    if (vis.length < 2) return null;
    return { id: h.id, spots: shares.map((share) => {
      const i = Math.min(vis.length - 2, Math.floor(vis.length * share)), a = vis[i], b = vis[i + 1];
      let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
      return { x: a[0], y: a[1], ang };
    }) };
  };
  const names = apartNames(drawn.map((h) => placesAlong(h, [0.72, 0.58, 0.44, 0.86, 0.3])).filter(Boolean), fs);

  // TASKS.csv #5669 — the intercepts: a solid bar on the hole for each, a box with the numbers for the best ones
  const byId = new Map(drawn.map((h) => [h.id, h]));
  const stretch = (h, from, to) => [h.at(from), ...h.pts.filter((_, i) => { const md = holes.find((o) => o.hole_id === h.id).trace[i].md; return md > from && md < to; }), h.at(to)];
  const bars = (results?.rows || []).filter((r) => byId.has(r.hole_id)).map((r) => {
    const h = byId.get(r.hole_id);
    const inside = (c) => (c.pieces || [[c.from, c.to]]).map(([f, t]) => stretch(h, f, t));
    return { ...r, key: `box:${r.hole_id}|${r.from}`, paths: inside(r), highs: r.including.flatMap(inside), mid: h.at(((r.shownFrom ?? r.from) + (r.shownTo ?? r.to)) / 2) };
  }).filter((r) => inFrame(r.mid));
  const edits = calloutEdits(edited, bars); // #6063
  const best1 = bars.filter((r, i) => bars.findIndex((o) => o.hole_id === r.hole_id) === i); // one a hole
  const picked = asTable ? [] : crowded ? spreadTies(best1, labels?.boxes ?? 6, (r) => r.mid[0]) : bars.slice(0, labels?.boxes ?? 8);
  // #5714: at print size (brief) a box is its shortest form: metres @ grade, from, each richer part on one line
  // #5805: the length is said to be downhole, and under the results stand the true width (only with a structure given) and the distance from the section
  const word = (t) => (RTL.has(currentLanguage()) ? `\u2067${t}\u2069` : t);
  const downhole = (r) => ({ ...r, text: r.text.replace(" @ ", ` ${word(tr("downhole"))} @ `) });
  const placeLines = (r) => {
    const at = resultPlace(r, holes.find((h) => h.hole_id === r.hole_id), section, { plane, bent: data.bent });
    if (!at) return { notes: [], edge: false };
    const width = at.along ? [tr("nearly along the plane: no true width")] /* #5856 */ : at.width == null ? [] : [say("true width ≈ {w} m", { w: at.width.toFixed(at.width < 1 ? 2 : 1) })];
    const tw = width.length > 0;
    if (!distance) return { notes: width, edge: false, tw };
    const d = Math.round(Math.abs(at.off));
    const far = d < 1 ? tr("on the section") : at.off > 0 ? say("{d} m behind the section", { d }) : say("{d} m in front of the section", { d });
    return { notes: [...width, far], edge: at.edge, tw };
  };
  // #5827 / #5828: a box is never narrower than its words
  const sizeOf = (first, ls, quiet = ls.length, edgeAt = -1) => {
    const counted = Math.round(arrMax([first.length + 2, ...ls.map((l, i) => l.replace(/[\u2066-\u2069]/g, "").length * (i < quiet ? 1 : 0.9 /* #5805: words, narrower than figures */))]) * fs(6) + 16);
    const real = face ? arrMax([face(first, fs(12), true), ...ls.map((l, i) => face(l.replace(/[\u2066-\u2069]/g, ""), fs(12), i === edgeAt) * (/[\u0600-\u06ff]/.test(l) ? 1.1 /* Arabic is drawn up to 8 % wider than the canvas measures it */ : 1))]) + 13 : 0;
    return { w: Math.max(counted, Math.ceil(real)), h: Math.round(fs(20) + ls.length * fs(15)) };
  };
  // #6063: a box as typed. A line that is still the box's own keeps its look (autos: the forms it could be from)
  const typedForm = (text, autos) => {
    const [first = "", ...rest_] = plainText(text).split("\n").flatMap((l) => wrapText(l, Math.max(12, Math.floor((0.6 * frame.w) / (fs(6) * wide)))));
    const ls = rest_.map((l) => { for (const a of autos) { const i = a.lines.findIndex((o) => plainText(o) === l); if (i >= 0) return [a.lines[i], i === a.edgeAt ? "edge" : i >= a.quiet ? "quiet" : ""]; } return [directed(l), ""]; });
    const lines = ls.map((l) => l[0]), looks = ls.map((l) => l[1]);
    return { ...sizeOf(first, lines), first: directed(first), lines, looks, typed: true };
  };
  const wantedOf = (result, brief, plain = false /* as before #5805: where a box placed by hand is measured from */) => {
    const r = plain ? result : downhole(result), { notes, edge, tw } = plain ? { notes: [], edge: false } : placeLines(result);
    const fromAt = (i) => say("{v} from {m}", { v: i.text, m: `${i.from.toFixed(2)} m` });
    // #5805: over two lines the word stands with the depth, so the box is no wider for it
    const from = (i) => say(plain ? "from {m}" : "downhole, from {m}", { m: `${i.from.toFixed(2)} m` });
    const short = (n) => [result.text, from(r), ...r.including.slice(0, n).map((i) => (brief ? say("incl. {v}", { v: i.text }) : say("including {v}", { v: i.text })))];
    const lines = brief ? short(crowded ? 1 : 2) : crowded ? short(1) : [fromAt(r), ...r.including.slice(0, 2).map((i) => say("including {v}", { v: fromAt(i) }))];
    // #5701 — the same text with each result over two lines, for placeBoxes to take where the one-line box has no good place
    const over = (i, first) => [first, i === r ? from(i) : say("from {m}", { m: `${i.from.toFixed(2)} m` })];
    const two = crowded || brief ? null : [...over(r, result.text), ...r.including.slice(0, 2).flatMap((i) => over(i, say("including {v}", { v: i.text })))];
    const shape = (ls) => {
      const quiet = ls.length, edgeAt = edge ? quiet + notes.length - 1 : -1;
      ls.push(...notes);
      if (r.outside) ls.push(tr("part outside the section")); // #5691
      return { ...sizeOf(r.hole_id, ls, quiet, edgeAt), lines: ls, quiet, edgeAt };
    };
    const typed = !plain && edits.texts.get(r.key);
    if (typed && sheet) return { key: r.key, x: r.mid[0], y: r.mid[1], ...typedForm(typed.text, [shape(lines)]), bar: r.paths.flatMap((p) => densify(p, 6)), outside: r.outside, id: r.hole_id }; // a sheet places its boxes anew: at the size typed
    return { key: r.key, x: r.mid[0], y: r.mid[1], ...shape(lines), ...(two ? { two: shape(two) } : {}), bar: r.paths.flatMap((p) => densify(p, 6)), outside: r.outside, id: r.hole_id, ...(tw ? { tw } : {}) };
  };
  let wanted = picked.map((r) => wantedOf(r, printing));

  // TASKS.csv #5670 — filled geology: drawn contacts, closed outlines, model solids where cut
  const lz = (c) => c.points.map((p) => [along(p.x, p.y), p.z]);
  const ground = elevationProfile?.length > 1 ? (l) => { const e = elevationProfile; let i = 1; while (i < e.length - 1 && e[i].d < l) i++; const a = e[i - 1], b = e[i]; return b.d === a.d ? b.z : a.z + ((l - a.d) * (b.z - a.z)) / (b.d - a.d); } : null;
  const uppers = contacts.filter((c) => (c.kind || "contact") === "contact"), outlines = contacts.filter((c) => c.kind === "outline");
  const isCover = (unit) => data.unitTags?.cover?.[unit] ?? isOverburden(unit); // #6144: the role modelling uses; a name the project does not know, or a saved sheet: by the name
  const filled = fillAreas(uppers.map((c) => ({ id: c.id, unit: c.unit, pts: lz(c), toEdge: c.toEdge })), { minL, maxL, minZ, ground, isCover });
  const colourOf = new Map(contacts.map((c) => [c.unit, c.color || INK]));
  const ringPts = (r) => str(r.map(([l, zz]) => [sx(l), sz(zz)]));
  const solids = surfaceTraces.map((s) => ({ id: s.id, color: s.color, rings: closedRings(s.segs) })).filter((s) => s.rings.length);
  const inked = [...drawn.flatMap((h) => densify(h.pts, 6)), ...pads.map((p) => [p.x, p.y])];
  const shapes = [...filled.areas.map((a) => ({ key: a.id, unit: a.unit, rings: a.rings.map((r) => r.map(([l, zz]) => [sx(l), sz(zz)])) })), ...outlines.map((c) => ({ key: c.id, unit: c.unit, rings: [c.points.map(P)] }))];
  const clipGround = elevationProfile?.length > 1 ? str([[frame.x, frame.y + frame.h], [frame.x, sz(ground(minL))], ...elevationProfile.filter((p) => p.d > minL && p.d < maxL).map((p) => [sx(p.d), sz(p.z)]), [frame.x + frame.w, sz(ground(maxL))], [frame.x + frame.w, frame.y + frame.h]]) : null;

  // the depth at a hole's end, ahead of it. #6063: beside the frame's edge it was cut off there, so it stands at the nearest place that is whole in the
  // frame: there, else under or over the end, clear of the holes and the elevations where one is
  const placedDepths = new Map();
  const depthAt = (h) => {
    if (placedDepths.has(h.id)) return placedDepths.get(h.id);
    const e = h.pts[h.pts.length - 1], f = h.pts[h.pts.length - 2], d = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1, u = [(e[0] - f[0]) / d, (e[1] - f[1]) / d];
    const text = `${num(h.eoh)} m`, half = Math.max(text.length * fs(7), face ? face(text, fs(13)) : 0) / 2, up = fs(11), right = frame.x + frame.w, foot = frame.y + frame.h - 3;
    let at = { x: e[0] + u[0] * fs(20), y: e[1] + u[1] * fs(20) + fs(4) };
    if (!sheet && inFrame(e) && (at.x - half < frame.x || at.x + half > right || at.y > foot)) {
      const x = Math.max(frame.x + half + 1, Math.min(right - half - 1, at.x)), low = (y) => Math.min(foot, y), beside = e[0] > frame.x + frame.w / 2 ? e[0] - half - fs(9) : e[0] + half + fs(9);
      const spots = [[x, low(at.y)], [x, low(e[1] + fs(18))], [x, e[1] - fs(9)], [beside, low(e[1] + fs(18))], [beside, low(e[1] + fs(5))], [beside, e[1] - fs(9)], ...[18, 28, 40, 54].map((n) => [x, e[1] - fs(n)])].map(([sX, y]) => ({ x: sX, y }));
      const clear = ({ x: cx, y }) => { const box = { x: cx - half, y: y - up, w: 2 * half, h: up + 2 }; return y - up > frame.y && !elevations.some((o) => touch(box, o)) && !drawn.some((o) => densify(o.pts, 3).some(([px, py]) => px > box.x - 2 && px < box.x + box.w + 2 && py > box.y - 1 && py < box.y + box.h)) && Math.hypot(Math.max(box.x - e[0], 0, e[0] - box.x - box.w), Math.max(box.y - e[1], 0, e[1] - box.y - box.h)) > 4; };
      at = spots.find(clear) || spots[0];
    }
    const placed = { u, e, ...at };
    placedDepths.set(h.id, placed);
    return placed;
  };
  const snug = sheet ? 1 /* #5705: its names are already set apart */ : holes.length > 30 ? 2.2 : holes.length > 8 ? 1 : 0.7; // many holes: fewer names, none in a heap
  const traces = crowded ? drawn.map((h) => ({ id: h.id, pts: densify(h.pts, 5) })) : [];
  const alongNames = () => names.map((n) => {
    if (!crowded || sheet) return n;
    const w = n.id.length * fs(8), a = (n.ang * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
    // the middle line of the text, and no other hole within half its height of it
    const hit = traces.some((t) => t.id !== n.id && t.pts.some(([px, py]) => { const u = (px - n.x) * c + (py - n.y) * sn, v = -(px - n.x) * sn + (py - n.y) * c; return Math.abs(u) < w / 2 && Math.abs(v + fs(10)) < fs(8); }));
    if (!hit) return n;
    const at = byId.get(n.id).collar;
    return { id: n.id, x: at[0], y: at[1] - fs(10), ang: 0, collar: true };
  });
  // #5858: at the collar, only what stands clear in the frame; a hole whose collar (or end) is not in the figure is named along it, near where it comes in (goes out)
  const cornerW = endText.map((t) => (sheet?.ends?.names ? t.length * fs(11) + 8 : fs(46))), corners = [frame.x, frame.x + frame.w - cornerW[1]].map((x, i) => ({ x, y: frame.y, w: cornerW[i], h: fs(21) })), touch = (a, b) => a.x + 0.1 < b.x + b.w && a.x + a.w > b.x + 0.1 && a.y + 0.1 < b.y + b.h && a.y + a.h > b.y + 0.1; // a name moved in stands exactly against an elevation
  const elevations = zMarks.flatMap((m) => [frame.x, frame.x + frame.w - zW].map((x) => ({ x, y: m.y - fs(18), w: zW, h: fs(18) })));
  const holePts = atCollar && !sheet ? drawn.flatMap((h) => densify(h.pts, 3)) : [], marksAt = pads.map((p) => { const k = collarHalf(p); return { x: p.x - k, y: p.y - k * 1.5, w: 2 * k, h: k * 1.5 }; });
  const fits = (n) => !n.box || (n.box.y >= frame.y && ![...corners, ...elevations].some((o) => touch(n.box, o)));
  const nearEdge = (h, end) => { const n = placesAlong(h, [0.14, 0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.7, 0.8].map((s) => (end ? 1 - s : s))); return n && { ...n, ...n.spots[0], key: `${h.id}|${end ? "end" : "collar"}`, skip: true }; };
  const placedNames = [
    ...(nameMode === "along" ? alongNames() : []),
    ...(!atCollar ? [] : sheet ? overCollars(pads, fs, frame.x, frame.x + frame.w, firstNamed) : nearCollars(collarNames(pads, fs, frame.x, frame.x + frame.w, firstNamed, holePts, sideW), pads, fs, frame, [...corners, ...elevations, ...marksAt], holePts).map((n) => (fits(n) ? n : { ...n, skip: true }))),
    ...(atCollar && !sheet ? drawn.filter((h) => !inFrame(h.collar)).map((h) => nearEdge(h, false)).filter(Boolean) : []),
  ], nameKey = (n) => `n${n.key || n.id}`;  // TASKS.csv #5678 — on a crowded section an end depth is written only where no other hole runs through it
  const depthClear = (h) => { if (!crowded) return true; const p = depthAt(h), half = (`${num(h.eoh)} m`.length * fs(7)) / 2; return !traces.some((t) => t.id !== h.id && t.pts.some(([px, py]) => Math.abs(px - p.x) < half && py > p.y - fs(11) && py < p.y + fs(2))); };
  // #5705: on a sheet the end depths are placed on their own, under the rings
  const lastOf = (h) => h.pts[h.pts.length - 1];
  const sheetDepths = sheet ? sheetEndDepths(drawn.filter((h) => inFrame(h.pts[h.pts.length - 1])).map((h) => ({ id: h.id, x: h.pts[h.pts.length - 1][0], y: h.pts[h.pts.length - 1][1], text: `${num(h.eoh)} m` })),
    { frame, font: fs(13), holes: drawn.flatMap((h) => densify(h.pts, 3)), taken: placedNames.filter((n) => n.box && !n.skip).map((n) => n.box) }) : null;
  const written = new Set(clearLabels([
    ...zMarks.flatMap((m) => [frame.x, frame.x + frame.w - fs(40)].map((x) => ({ key: "z", x, y: m.y - fs(18), w: fs(40), h: fs(18) }))),
    ...placedNames.filter((n) => !n.skip).map((n) => { const w = n.id.length * fs(8) + 2, a = (n.ang * Math.PI) / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(fs(13) * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(fs(13) * Math.cos(a)); return { key: nameKey(n), ...(n.box || { x: n.x - bw / 2, y: n.y - fs(6) - bh / 2, w: bw * snug, h: bh * snug }) }; }),
    ...drawn.filter((h) => !sheet && depthClear(h)).map((h) => { const p = depthAt(h), w = fs(40); return { key: `d${h.id}`, x: p.x - w / 2, y: p.y - fs(10), w, h: fs(13) }; }),
  ]).map((r) => r.key));
  if (atEnd) { // #5858: after the depths, so each depth keeps its place
    const said = new Map(sheet ? sheetDepths.labels.map((l) => [l.id, l.x]) : []), depthW = (h) => `${num(h.eoh)} m`.length * fs(7) + 2;
    const ends = drawn.filter((h) => inFrame(lastOf(h))).map((h) => { const p = depthAt(h), shown = sheet ? said.has(h.id) : written.has(`d${h.id}`), l = sheet && shown ? sheetDepths.labels.find((o) => o.id === h.id) : p; return { id: h.id, x: l.x, y: l.y, at: lastOf(h), depthW: shown ? depthW(h) : 0 }; });
    const depths = sheet ? sheetDepths.labels.map((l) => l.rect) : drawn.filter((h) => written.has(`d${h.id}`)).map((h) => { const p = depthAt(h), w = depthW(h); return { x: p.x - w / 2, y: p.y - fs(11), w, h: fs(14) }; });
    const got = endNames(ends, fs, { frame, marks: [...ends.map((e) => ({ id: e.id, x: e.at[0], y: e.at[1] })), ...pads.map((p) => ({ x: p.x, y: p.y }))], holes: drawn.flatMap((h) => densify(h.pts, 3)), across: !crowded && !sheet, bars: bars.flatMap((r) => r.paths.flatMap((p) => densify(p, 3))),
      rects: [...depths, ...elevations, ...corners, ...marksAt, ...drawn.map((h) => { const e = lastOf(h); return { x: e[0] - 4, y: e[1] - 4, w: 8, h: 8 }; }), ...placedNames.filter((n) => n.box && !n.skip).map((n) => n.box)] });
    placedNames.push(...got, ...drawn.filter((h) => !inFrame(lastOf(h))).map((h) => nearEdge(h, true)).filter(Boolean));
    for (const n of got) if (!n.skip) written.add(nameKey(n));
  }
  // #5714: what is not written for lack of room is counted: hole names, and end depths
  let unwritten = placedNames.filter((n) => !written.has(nameKey(n))).length + (sheet ? sheetDepths.left : drawn.filter((h) => inFrame(h.pts[h.pts.length - 1]) && !written.has(`d${h.id}`)).length);
  const depthPts = sheet ? sheetDepths.labels.flatMap(({ rect: r }) => [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) : drawn.filter((h) => written.has(`d${h.id}`)).flatMap((h) => { const p = depthAt(h); return [-18, -9, 0, 9, 18].flatMap((dx) => [[p.x + fs(dx), p.y - fs(9)], [p.x + fs(dx), p.y]]); });

  const bodyPts = outlines.flatMap((c) => insidePoints(c.points.map(P)));
  const block = onSection && room.corner ? [{ ...room.corner, w: boxW, h: boxH }] : [];
  const covered = block.flatMap((b) => insidePoints([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]));
  const names2 = shapes.map((n) => { const spot = nameSpot(n.rings, String(n.unit).length * fs(9.4) + fs(16), fs(23), [...inked, ...covered, ...depthPts, ...(n.rings.length === 1 && outlines.some((c) => c.id === n.key) ? [] : bodyPts)]); return spot && { key: n.key, unit: n.unit, ...spot }; }).filter((n) => n && inFrame([n.x, n.y]));
  const taken = [...bars.flatMap((r) => r.paths.flatMap((p) => densify(p, 6))), ...drawn.flatMap((h) => densify(h.pts)), ...planned.flatMap((h) => densify(h.pts))];
  const offsetOf = (key) => (drag?.key === key ? drag.off : labels?.offsets?.[key]) || [0, 0];
  // TASKS.csv #5701 — no box on a collar, a written end depth or an elevation mark
  const depthRects = drawn.filter((h) => written.has(`d${h.id}`)).map((h) => { const p = depthAt(h), w = `${num(h.eoh)} m`.length * fs(7) + 2; return { x: p.x - w / 2, y: p.y - fs(11), w, h: fs(14) }; });
  const keepClear = [
    ...pads.map((p) => ({ x: p.x - 9, y: p.y - 9, w: 18, h: 18 })),
    ...depthRects,
    ...zMarks.flatMap((m) => [frame.x, frame.x + frame.w - fs(46)].map((x) => ({ x, y: m.y - fs(17), w: fs(46), h: fs(19) }))),
  ];
  const nameLines = placedNames.filter((n) => !n.collar && written.has(nameKey(n))).flatMap((n) => { const a = (n.ang * Math.PI) / 180, half = (n.id.length * fs(8)) / 2, mx = n.x + Math.sin(a) * fs(10), my = n.y - Math.cos(a) * fs(10); return densify([[mx - Math.cos(a) * half, my - Math.sin(a) * half], [mx + Math.cos(a) * half, my + Math.sin(a) * half]], 6); }); // #5701: covered as little as the holes
  const room1 = { x: frame.x + side, y: frame.y + fs(22), w: frame.w - 2 * side, h: frame.h - fs(22) };
  const around = {
    avoid: [...block, ...keepClear, ...placedNames.filter((n) => n.collar && written.has(nameKey(n))).map((n) => n.box || { x: n.x - n.id.length * fs(4.5), y: n.y - fs(16), w: n.id.length * fs(9), h: fs(14) }), ...names2.map((n) => ({ x: n.x - n.tw / 2, y: n.y - n.th / 2, w: n.tw, h: n.th }))],
    taken: [...taken, ...nameLines, ...pads.flatMap((p) => [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]].map(([dx, dy]) => [p.x + dx, p.y + dy])), ...densify((elevationProfile || []).map((p) => [sx(p.d), sz(p.z)]), 6)],
    bodies: [...outlines.map((c) => c.points.map(P)), ...solids.flatMap((s) => s.rings.map((r) => r.map(([l, zz]) => [sx(l), sz(zz)])))],
  };
  // TASKS.csv #5714 — never covered: a hole's name (its whole letters), an intercept; the end depths are in keepClear
  const marks = [
    ...placedNames.filter((n) => written.has(nameKey(n))).flatMap((n) => {
      const a = (n.ang * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a), half = (n.id.length * fs(8)) / 2, out = [];
      for (let u = -half; u <= half; u += 4) for (let v = -fs(16); v <= -fs(3); v += 4) out.push([n.x + u * c - v * sn, n.y + u * sn + v * c]);
      return out;
    }),
    ...bars.flatMap((r) => r.paths.flatMap((p) => densify(p, 3))),
  ];
  // the grid of a crowded section: as many rows as take them all; those past the sky (none where Top is typed) go above the section
  const grid = (items, rows, up = 0) => gridBoxes(items, { x: room1.x, width: room1.w, top: room1.y - up, rowH, rows });
  const rowsFor = () => {
    const bw = arrMax(wanted.map((b) => b.w));
    let rows = Math.max(1, rowsN);
    while (rows < wanted.length && Math.max(1, Math.floor((room1.w + Math.max(8, (rows - 1) * 9 + 5)) / (bw + Math.max(8, (rows - 1) * 9 + 5)))) * rows < wanted.length) rows++;
    return rows;
  };
  const sky = Number.isFinite(section.zTop) ? 0 : skyRows;
  // #5705: on a sheet, what a box and its leader keep off (writing), and what a box keeps off (marks)
  const letterW = (t) => String(t).length * fs(12) + 12;
  const gapless = ({ x, y, w, h }) => ({ x: x - fs(6), y, w: w + fs(12), h }); // a leader does not thread between two names
  const sheetRoom = () => ({
    frame,
    solid: [
      ...placedNames.filter((n) => n.box && written.has(nameKey(n))).map((n) => gapless(n.box)), ...(sheet && nameMode === "along" ? placedNames.filter((n) => written.has(nameKey(n))).flatMap((n) => { const a = (n.ang * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a), half = (n.id.length * fs(8)) / 2; return densify([[n.x - half * c + fs(10) * sn, n.y - half * sn - fs(10) * c], [n.x + half * c + fs(10) * sn, n.y + half * sn - fs(10) * c]], fs(8)).map(([x, y]) => ({ x: x - fs(7), y: y - fs(7), w: fs(14), h: fs(14) })); }) : []), ...sheetDepths.labels.map((l) => l.rect),
      ...zMarks.flatMap((m) => [frame.x, frame.x + frame.w - fs(46)].map((x) => ({ x, y: m.y - fs(17), w: fs(46), h: fs(19) }))),
      { x: frame.x, y: frame.y, w: letterW(endText[0]), h: fs(21) }, { x: frame.x + frame.w - letterW(endText[1]), y: frame.y, w: letterW(endText[1]), h: fs(21) },
      { x: frame.x + frame.w / 2, y: frame.y + frame.h - fs(18), w: frame.w / 2, h: fs(18) }, // what is left out is said here
      ...(planeText ? [{ x: frame.x + frame.w - planeText.length * fs(5.5) - 12, y: frame.y + frame.h - fs(32), w: planeText.length * fs(5.5) + 12, h: fs(14) }] : []), // #5848: the plane, over it
      ...(data.wrongPaths || filled.crossing.length ? [{ x: frame.x, y: frame.y, w: frame.w, h: fs(44) }] : []),
      ...names2.map((n) => gapless({ x: n.x - n.tw / 2, y: n.y - n.th / 2, w: n.tw, h: n.th })),
      ...planned.map((h) => ({ x: h.pts[h.pts.length - 1][0] - h.name.length * fs(4), y: h.pts[h.pts.length - 1][1] + fs(5), w: h.name.length * fs(8), h: fs(13) })),
    ],
    block: [...around.taken, ...pads.flatMap((p) => [[-8, -10], [0, -10], [8, -10], [-4, -4], [4, -4]].map(([dx, dy]) => [p.x + dx, p.y + dy])), ...placedNames.filter((n) => n.leader && written.has(nameKey(n))).flatMap((n) => densify([[n.leader[0], n.leader[1]], [n.leader[2], n.leader[3]]], 4))],
  });
  // #5809: where the lines of #5805 would cost a small sheet a box, only the boxes that leave room for the others have them, the best results first
  const sheetSpots = () => {
    const free = sheetRoom(), full = wanted, all = sheetBoxes(full, free);
    if (all.size === full.length) return all;
    let items = picked.map((r) => wantedOf(r, printing, true)), got = sheetBoxes(items, free);
    if (got.size <= all.size) return all;
    full.forEach((b, i) => {
      const next = items.map((o, k) => (k === i ? b : o)), at = sheetBoxes(next, free);
      if (at.size >= got.size) { items = next; got = at; }
    });
    wanted = items;
    return got;
  };
  let spots = !wanted.length ? new Map() : sheet ? sheetSpots() : crowded
    ? grid(wanted, rowsFor(), rowsFor() > sky ? (rowsFor() - sky) * rowH + (sky ? 0 : fs(22)) : 0)
    : roomBoxes(wanted, { frame: room1, ...around, avoid: [...around.avoid, ...[frame.x, frame.x + frame.w - fs(40)].map((x) => ({ x, y: frame.y, w: fs(40), h: fs(20) }))], lines: [...drawn.map((h) => [h.id, h.pts]), ...planned.map((h) => [h.name, h.pts])], marks, lift: fs(22), tall: frame.h > frame.w });
  // #5789: the column, on the side of the pad all these intervals are on
  let columned = false; // its leaders are long: the end depths are then written over them
  const pad = fanned && wanted.length ? pads.find((p) => picked.every((r) => p.ids.includes(r.hole_id))) : null;
  const fanSide = !pad ? 0 : picked.every((r) => r.mid[0] > pad.x) ? 1 : picked.every((r) => r.mid[0] < pad.x) ? -1 : 0;
  const lines = [...drawn.map((h) => [h.id, h.pts]), ...planned.map((h) => [h.name, h.pts])];
  if (fanSide) {
    const ground = densify((elevationProfile || []).map((p) => [sx(p.d), sz(p.z)]), 6).map(([x, y]) => ({ x, y, w: 0, h: 0 }));
    const shared = { // what the column is laid among
      side: fanSide, frame: { x: frame.x, y: room1.y, w: frame.w, h: room1.h },
      ink: [...marks, ...lines.flatMap(([, pts]) => densify(pts, 3)), ...depthRects.flatMap((r) => [[r.x, r.y], [r.x + r.w, r.y]])],
      cuts: bars.map((r) => [r.key, r.paths.flatMap((p) => densify(p, 3))]),
    }, clear = [...around.avoid.filter((u) => !block.includes(u)), ...ground];
    const column = (keep) => columnBoxes(wanted, { ...shared, squeeze: true, keep, avoid: [...clear, ...keep] });
    let got = column(block);
    if (!got && block.length && (got = column([]))) room = { ...room, corner: null }; // the title block goes under the figure and leaves it the room
    columned = !!got;
    spots = got || spots;
    // #5789: no count of six here. Every further result on this side of the pad that still has a place is boxed, in the order of importance
    if (got && !labels?.boxes) {
      const more = (crowded ? [...spreadTies(best1, best1.length, (r) => r.mid[0]), ...bars.filter((r) => !best1.includes(r))] : bars)
        .filter((r) => !picked.includes(r) && pad.ids.includes(r.hole_id) && fanSide * (r.mid[0] - pad.x) > 0).map((r) => wantedOf(r, printing));
      spots = fillColumn(wanted, more, { ...shared, block: room.corner ? block : [], avoid: clear });
      if (spots.get("")) room = { ...room, corner: null };
      wanted = [...wanted, ...more.filter((b) => spots.has(b.key))];
      unboxed = best.length - wanted.length;
    }
  }
  // TASKS.csv #5714 — a box placed by hand stays where it was: its offset is from the place placeBoxes gave it on the section
  let classicSpots = null, classicItems = null;
  const classic = () => {
    if (!classicSpots && sheet) { // #5809: a sheet's boxes had no line for the distance or the width before #5805
      classicItems = picked.map((r) => wantedOf(r, printing, true));
      classicSpots = sheetBoxes(classicItems, sheetRoom());
    }
    if (!classicSpots) {
      const then = (r) => ({ ...r, text: r.was });
      classicItems = picked.map((r) => wantedOf({ ...then(r), including: r.including.map(then) }, false, true));
      if (!crowded) classicSpots = placeBoxes(classicItems, { frame: room1, ...around });
      else { // #5810: the taller boxes of #5805 need more sky, which moves the holes down: a box placed by hand goes with its hole
        const was = !fanned && rowsOf(wasRowH) * wasRowH !== skyRows * rowH ? roomWith(rowsOf(wasRowH) * wasRowH) : null;
        const hs = was && (W - 2 * PAD) / (was.hi - was.lo);
        const before = (b) => (was ? { x: PAD + (minL + (b.x - frame.x) / hScale - was.lo) * hs, y: HEAD + was.plotH - (minZ + (frame.y + frame.h - b.y) / vScale - was.minZ) * hs * vExag } : b);
        const at = new Map(classicItems.map((b) => [b.key, before(b)]));
        classicSpots = gridBoxes(classicItems.map((b) => ({ ...b, ...at.get(b.key) })), { x: room1.x, width: room1.w, top: room1.y, rowH: wasRowH, rows: rowsOf(wasRowH) });
        if (was) for (const b of classicItems) { const s = classicSpots.get(b.key), p = at.get(b.key); if (s) classicSpots.set(b.key, { ...s, x: s.x + b.x - p.x, y: s.y + b.y - p.y }); }
      }
    }
    return classicSpots;
  };
  const byHand = (key) => !!(drag?.key === key || labels?.offsets?.[key]);
  const spotOf = (key) => (byHand(key) && classic().get(key)) || spots.get(key);
  // #6063: a call-out typed over is as large as its words, at the place its own text has: it keeps the side its hole is on, so it grows away from it
  const typedAt = new Map(), formAt = (b) => {
    const at = spotOf(b.key), auto = (at.two && b.two) || b, typed = !sheet && edits.texts.get(b.key);
    if (!typed) return { form: auto, ox: 0, oy: 0 };
    if (!typedAt.has(b.key)) typedAt.set(b.key, typedForm(typed.text, [b, b.two].filter(Boolean)));
    const form = typedAt.get(b.key);
    return { form, ox: at.x + auto.w / 2 < b.x ? auto.w - form.w : 0, oy: at.y + auto.h / 2 < b.y ? auto.h - form.h : 0 };
  };
  const onSheet = (b) => { const at = spots.get(b.key), f = (at.two && b.two) || b; return at.x >= frame.x && at.y >= frame.y && at.x + f.w <= frame.x + frame.w && at.y + f.h <= frame.y + frame.h; };
  // #5845: a box one placed by hand covers moves aside (none does with no box moved). In the Report the figure may grow past the section for it
  const firm = (b) => byHand(b.key) || (!sheet && edits.texts.has(b.key)); // #6063: and one a typed text made larger
  const hands = wanted.filter((b) => firm(b) && spotOf(b.key)).map((b) => {
    const at = spotOf(b.key), { form: f, ox: gx, oy: gy } = formAt(b), [dragX, dragY] = offsetOf(b.key), ox = dragX + gx, oy = dragY + gy, held = (v, most) => (sheet ? Math.max(0, Math.min(most, v)) : v);
    const r = { x: held(at.x + ox, W - f.w), y: held(at.y + oy, sheet?.h - f.h), w: f.w, h: f.h };
    return { ...r, lead: [...leadTo(r, b.x, b.y), b.x, b.y] };
  });
  if (hands.length) {
    const auto = wanted.filter((b) => !firm(b) && spots.has(b.key) && (!sheet || onSheet(b)));
    if (sheet) spots = asideBoxes(auto, spots, { hands, areas: [frame], ...sheetRoom(), lines });
    else {
      const all = [frame, ...auto.map((b) => { const at = spots.get(b.key), f = (at.two && b.two) || b; return { x: at.x, y: at.y, w: f.w, h: f.h }; })];
      const x = arrMin(all.map((r) => r.x)), y = arrMin(all.map((r) => r.y)), drawnIn = { x, y, w: arrMax(all.map((r) => r.x + r.w)) - x, h: frame.y + frame.h - y };
      const wider = arrMax(wanted.map((b) => b.w)) + 56, taller = arrMax(wanted.map((b) => b.h)) + fs(22);
      const corners = room.corner ? [frame.x + side + 8, frame.x + frame.w - side - boxW - 8].map((cx) => ({ x: cx, y: frame.y + frame.h - boxH - 8, w: boxW, h: boxH })) : [];
      spots = asideBoxes(auto, spots, { hands, lines, areas: [drawnIn, { x: x - wider, y: y - taller, w: drawnIn.w + 2 * wider, h: drawnIn.h + taller }],
        solid: [...around.avoid, ...corners, ...[frame.x, frame.x + frame.w - fs(46)].flatMap((zx) => zMarks.map((m) => ({ x: zx, y: m.y - fs(17), w: fs(46), h: fs(19) })))],
        block: [...marks, ...lines.flatMap(([, pts]) => densify(pts, 3)), ...pads.map((p) => [p.x, p.y])] });
    }
  }
  const shown = wanted.filter((b) => spotOf(b.key) && (!sheet || byHand(b.key) || onSheet(b))); // #5705: on a sheet a box stands in the frame, or is counted
  // the boxes may reach past the section: the figure grows by that much, the section itself unmoved and at the same scale
  const reach = shown.map((b) => { const at = spotOf(b.key), { form: f, ox: gx, oy: gy } = formAt(b), [ox, oy] = labels?.offsets?.[b.key] || [0, 0]; return { x: at.x + ox + gx, y: at.y + oy + gy, w: f.w, h: f.h }; }); // a drag under way does not resize the figure
  const past = (by) => sheet ? 0 : Math.ceil(arrMax(reach.map((r) => (by(r) > 0 ? by(r) + 6 : 0)).concat(0)));
  const bandT = past((r) => frame.y - r.y), bandL = past((r) => frame.x - r.x), bandR = past((r) => r.x + r.w - frame.x - frame.w);
  // #6063: a removed call-out leaves its place empty: all is placed as if it stood there, it is only not drawn, and counted with the others that have none
  const seen = shown.filter((b) => !edits.removed.has(b.key));
  const boxed = new Set(seen.map((b) => b.key));
  const planeNote = planeText && seen.some((b) => b.tw) ? planeText : "";
  const unshown = asTable ? [] : bars.filter((r) => !boxed.has(r.key)), left = unshown.filter((r) => !edits.removed.has(r.key)); // in the order of the results: the best grade × length first
  // on the section: a lower corner of it, or below when a typed Bottom leaves none. Beside or above, the drawing is moved over to make room
  // the block laid for a corner of the section (none: it goes below), or in the place chosen: its shape and its lines
  const blockAt = (corner) => {
    const place = onSection ? (corner ? "section" : "below") : where, aside = place === "left" || place === "right";
    let form = place === "section" ? (columned ? blockForm("block") : onBlock) : blockForm(aside ? "column" : "strip");
    const notesOf = (count) => {
      const listed = left.slice(0, count), omitted = unshown.length - listed.length;
      const rest = omitted > 0 && (count && unshown.length === left.length ? tr("+{n} more, lower grade × length", { n: omitted }) : tr("+{n} more", { n: omitted }));
      return [[dilutionText, "dilution"], [planeNote, "plane"], ...listed.map((r) => [listLine(r)]), [[rest, unwritten > 0 && (unwritten === 1 ? tr("1 label not written") : tr("{n} labels not written", { n: unwritten }))].filter(Boolean).join(" · ")]].filter(([t]) => t)
        .flatMap(([t, id]) => reopened(wrapText(t, Math.floor(form.notes.width / (bf(5) * wide)))).map((l) => ({ text: l.replaceAll(TIE, " "), id })));
    };
    const heightWith = (lines) => Math.round(form.notes.y + (lines.length - 1) * bf(12) + bf(13) + form.creditH);
    // #5714: below or beside the section there is only margin under the block; on it, a longer block must cover no hole and no box
    const freeUnder = (h) => {
      if (place !== "section" || h <= boxH) return true;
      const u = { x: corner.x, y: corner.y + boxH, w: boxW, h: h - boxH };
      return !room.marks.some(([x, y]) => x > u.x && x < u.x + u.w && y > u.y && y < u.y + u.h) && !reach.some((b) => b.x < u.x + u.w && u.x < b.x + b.w && b.y < u.y + u.h && u.y < b.y + b.h);
    };
    let count = cap > 0 ? LISTED : 0;
    if (count && left.length > count && freeUnder(heightWith(notesOf(2 * LISTED)))) count = 2 * LISTED;
    const listed = left.slice(0, count), notes = notesOf(count);
    if (form.kind === "strip") {
      const left = form.notes.y + Math.max(0, notes.length - 1) * bf(12) + bf(7), keyEnd = form.key.y + (Math.ceil(keys.length / form.cols) - 1) * bf(15) + bf(8);
      const h = Math.round(Math.max(left, keyEnd) + form.creditH);
      form = { ...form, h, rules: form.rules.map((r) => (r[0] === r[2] ? [r[0], r[1], r[2], h - bf(8)] : r)) };
    } else if (listed.length) form = { ...form, h: Math.max(form.h, heightWith(notes)) }; // #5714: a longer list than reckoned
    return { corner, place, aside, form, notes, recount: () => notesOf(count) };
  };
  // Nothing lies under a block on the section: whatever corner was found above, what was placed since may stand there. Then the other
  // lower corner is tried, and with neither clear the block goes under the figure.
  const under = () => {
    const rects = [...depthRects, ...names2.map((n) => ({ x: n.x - n.tw / 2, y: n.y - n.th / 2, w: n.tw, h: n.th }))];
    const points = [...marks, ...lines.flatMap(([, pts]) => densify(pts, 3)), ...pads.map((p) => [p.x, p.y]), ...drawn.map((h) => h.pts[h.pts.length - 1])].filter(inFrame);
    for (const b of shown) {
      const at = spots.get(b.key), { form: f, ox, oy } = formAt(b), box = { x: at.x + ox, y: at.y + oy, w: f.w, h: f.h };
      rects.push(box);
      points.push(...densify(at.via ? [at.lead, ...at.via, [b.x, b.y]] : [leadTo(box, b.x, b.y), [b.x, b.y]], 3));
    }
    return (u) => rects.some((r) => r.x < u.x + u.w && u.x < r.x + r.w && r.y < u.y + u.h && u.y < r.y + r.h) || points.some(([x, y]) => x > u.x && x < u.x + u.w && y > u.y && y < u.y + u.h);
  };
  let laid = blockAt(onSection ? room.corner : null);
  if (!sheet && laid.corner) {
    const covers = under(), clear = (l) => l.corner && !covers({ ...l.corner, w: l.form.w, h: l.form.h });
    if (!clear(laid)) {
      const x = laid.corner.x < frame.x + frame.w / 2 ? frame.x + frame.w - side - boxW - 8 : frame.x + side + 8;
      const other = blockAt({ x, y: frame.y + frame.h - boxH - 8 });
      laid = clear(other) ? other : blockAt(null);
    }
  }
  const { corner, place, aside, form } = laid;
  const dx = sheet ? 0 : (place === "left" ? form.w + 10 : 0) + bandL, dy = sheet ? 0 : (place === "above" ? form.h + 10 : 0) + bandT;
  const home = corner ? { x: corner.x + bandL, y: corner.y + bandT } : { below: { x: frame.x + bandL, y: frame.y + frame.h + 10 + bandT }, above: { x: frame.x + bandL, y: 8 }, left: { x: PAD, y: frame.y + bandT }, right: { x: W - PAD + 10 + bandL + bandR, y: frame.y + bandT } }[place];
  const blockKey = onSection ? "titleblock" : `titleblock-${where}`; // #5704: a drag belongs to the place it was made in
  const bpos = { x: home.x + offsetOf(blockKey)[0], y: home.y + offsetOf(blockKey)[1] };
  const dragProps = (key, start = () => offsetOf(key)) => (onMoveLabel && !printing ? {
    style: { cursor: "move", touchAction: "none" },
    onPointerDown: (e) => { e.preventDefault(); /* #5701 — or the drag selects the text of the boxes it passes */ if (live) e.currentTarget.focus({ preventScroll: true }); /* #6063: and ends the typing elsewhere */ const m = e.currentTarget.ownerSVGElement.getScreenCTM(); if (!m) return; e.currentTarget.setPointerCapture(e.pointerId); dragRef.current = { x: e.clientX, y: e.clientY, k: m.a || 1, from: start() }; },
    onPointerMove: (e) => { const d = dragRef.current; if (d && (d.off || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3 /* #6063: a double-click moves nothing */)) { d.off = [d.from[0] + (e.clientX - d.x) / d.k, d.from[1] + (e.clientY - d.y) / d.k]; setDrag({ key, off: d.off }); } },
    onPointerUp: () => { const off = dragRef.current?.off; /* #6063: not the one last drawn, which can be a step behind */ if (off) onMoveLabel(key, off.map(Math.round)); dragRef.current = null; setDrag(null); },
  } : {});
  // #6063 — the text being typed. A call-out's is all of it, its hole's name on the first line; the title block's is one paragraph
  const autoText = (b) => { const at = spotOf(b.key), f = (at.two && b.two) || b; return [b.id, ...f.lines].map(plainText).join("\n"); };
  const resultOf = (key) => bars.find((r) => r.key === key);
  const typeBox = (b) => { setTyping({ box: b.key }); };
  const takeOff = (e, b) => {
    const all = [...e.currentTarget.ownerSVGElement.querySelectorAll("[data-result-box]")], i = all.indexOf(e.currentTarget.closest("[data-result-box]"));
    all[i + 1 < all.length ? i + 1 : i - 1]?.focus({ preventScroll: true }); // the keys go on from the next one
    onCallouts(removeCallout(edited, resultOf(b.key), bars));
  };
  const boxDone = (b, was, text, meant) => {
    if (meant) backRef.current = b.key;
    setTyping(null);
    if (text == null) return;
    const now = text.trimEnd(), r = resultOf(b.key);
    if (!now) onCallouts(removeCallout(edited, r, bars)); // nothing left in it: taken off, its words kept
    else if (now !== was || (meant && edits.texts.get(b.key)?.changed)) onCallouts(editCallout(edited, r, bars, now, autoText(b)));
  };
  const blockDone = (id, was, text, meant) => {
    if (meant) backRef.current = "titleblock";
    setTyping((t) => (t?.block === id ? null : t));
    if (text == null) return;
    const now = text.trimEnd();
    if (now !== was || (meant && id in stale)) onCallouts(editBlock(edited, id, now, own[id], lang));
  };
  const boxKeys = (b) => (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); typeBox(b); } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); takeOff(e, b); }
  };
  const barT = form.bar.len / hScale * unitM, barP = 10 ** Math.floor(Math.log10(barT)), barM = [5, 2, 1].map((k) => k * barP).find((v) => v <= barT), barPx = (barM / unitM) * hScale;
  const width = sheet ? sheet.w : W + (aside ? form.w + 10 : 0) + bandL + bandR;
  // #5790: the table stands under the section, and under the title block where that is below too
  const table = asTable ? tableForm(bars, { width: frame.w, fs, max: sheet?.table?.max }) : null, tableY = dy + frame.y + frame.h + 14 + (place === "below" && !sheet /* no title block on it */ ? form.h + 10 : 0);
  const H = sheet ? sheet.h : Math.max(dy + frame.y + (aside ? Math.max(frame.h, form.h) : frame.h) + PAD + (place === "below" ? form.h + 10 : 0), home.y + form.h + 8, table ? tableY + table.h + 10 : 0);
  // #5858: the names last, so no box, figure size or title block changes for them; the block then counts the names still left out
  const lastNames = sheet && nameMode === "collar" ? placedNames.map((n) => ({ ...n, written: written.has(nameKey(n)) })) : settleNames(placedNames.map((n) => ({ ...n, written: written.has(nameKey(n)), spots: nameMode !== "along" ? n.spots || [] : placesAlong(byId.get(n.id), [0.72, 0.65, 0.58, 0.51, 0.44, 0.79, 0.86, 0.37, 0.3, 0.93, 0.23, 0.16])?.spots || [] })), fs, {
    crowded, frame, holes: drawn.map((h) => ({ id: h.id, pts: densify(h.pts, 3) })), bars: sheet ? [] : bars.flatMap((r) => [...r.paths.map((p) => ({ pts: densify(p, 3), half: 5 })), ...r.highs.map((p) => ({ pts: densify(p, 3), half: 7.5 }))]),
    leaders: shown.map((b, i) => { const at = spotOf(b.key), moved = labels?.offsets?.[b.key] || drag?.key === b.key; return { pts: densify(at.via && !moved ? [at.lead, ...at.via, [b.x, b.y]] : [leadTo(reach[i], b.x, b.y), [b.x, b.y]], 3) }; }),
    rects: [...reach, ...depthRects, ...(sheet ? sheetRoom().solid : [{ x: bpos.x - dx, y: bpos.y - dy, w: form.w, h: form.h }]), ...zMarks.flatMap((m) => [frame.x, frame.x + frame.w - zW].map((x) => ({ x, y: m.y - fs(18), w: zW, h: fs(19) }))),
      ...names2.map((n) => ({ x: n.x - n.tw / 2, y: n.y - n.th / 2, w: n.tw, h: n.th })), ...pads.map((p) => ({ x: p.x - 9, y: p.y - 14, w: 18, h: 16 }))],
  });
  unwritten -= lastNames.filter((n) => n.written).length - placedNames.filter((n) => written.has(nameKey(n))).length;
  const notes = laid.recount();
  // #6063: where each paragraph of the title block stands in it, for the box it is typed in
  const paragraphs = new Map();
  if (live) {
    const take = (id, x, y, size, step, w) => { const p = paragraphs.get(id); if (!p) paragraphs.set(id, { x, y: y - bf(size), w, h: bf(size + 4), size: bf(size) }); else p.h += bf(step); };
    form.head.forEach((l) => take(l.id, 14, l.y, l.size, l.step, form.notes.width));
    keys.forEach(([, , , id], i) => take(id, form.key.x + (i % form.cols) * form.colW + bf(29), form.key.y + Math.floor(i / form.cols) * bf(15), 10.5, 15, form.colW - bf(31)));
    notes.forEach((l, i) => l.id && take(l.id, form.notes.x, form.notes.y + i * bf(12), 10, 12, form.notes.width));
  }
  const paraText = (id) => plainText(edited?.blockText?.[id]?.text ?? own[id]);
  const startBlock = (e) => { const id = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-block-text]")?.getAttribute("data-block-text"); if (paragraphs.has(id)) setTyping({ block: id }); };
  const nextBlock = (id) => (step) => { const ids = [...paragraphs.keys()], to = ids[ids.indexOf(id) + step]; if (to) setTyping({ block: to }); };
  const told = (id) => (live && id in stale ? { fill: EDGE, "data-changed": "" } : {}), said = (id) => live && id in stale && <NowTitle text={plainText(stale[id])} />;
  const nameTexts = lastNames.filter((n) => n.written).map((n) => <text key={nameKey(n)} transform={`rotate(${n.ang.toFixed(1)} ${n.x} ${n.y})`} x={n.x} y={n.y - fs(6)} textAnchor="middle" fontSize={fs(13)} fontWeight="700" fill={INK} data-hole-name="" {...HALO}>{n.id}</text>);
  const clip = `sectionReport${uid}`;
  // #5705 — what has no box or label on a sheet is said on the drawing
  const leftOut = sheet ? [!asTable && bars.length > seen.length && `${bars.length - seen.length} more ${bars.length - seen.length === 1 ? "intercept" : "intercepts"} not boxed`, unwritten > 0 && `${unwritten} ${unwritten === 1 ? "label" : "labels"} not written`].filter(Boolean).join(" · ") : "";

  const keyMark = (kind, x, y, color) => {
    const line = (stroke, width, dash) => <line x1={x} y1={y - bf(4)} x2={x + bf(24)} y2={y - bf(4)} stroke={stroke} strokeWidth={width} strokeDasharray={dash} />;
    return kind === "hole" ? line(INK, 2) : kind === "projected" ? line(INK, 1.4, "5 4") : kind === "assumed" ? line("#cfd9df", 9) : kind === "planned" ? line(colors.planned, 2, "6 4")
      : kind === "fill" ? <rect x={x} y={y - bf(10)} width={bf(24)} height={bf(12)} fill={color || INK} fillOpacity="0.35" stroke={color || INK} />
      : kind === "body" ? <g><rect x={x} y={y - bf(10)} width={bf(24)} height={bf(12)} fill={color || INK} fillOpacity="0.6" stroke={color || INK} /><rect x={x} y={y - bf(10)} width={bf(24)} height={bf(12)} fill={`url(#${clip}Hatch)`} /></g>
      : kind === "bar" ? line(PAY, 7) : kind === "high" ? line(HIGH, 12) : kind === "ground" ? line(QUIET, 2.5) : line(color || INK, 2);
  };

  return (
    <svg ref={svgRef} data-section-report="" direction="ltr" fontFamily={textFont} viewBox={`0 0 ${width} ${H}`} width="100%" height={sheet ? "100%" : undefined} style={{ background: PAPER, userSelect: onMoveLabel ? "none" : undefined }}>
      <defs>
        <clipPath id={clip}><rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} /></clipPath>
        {clipGround && <clipPath id={`${clip}Ground`}><polygon points={clipGround} /></clipPath>}
        <pattern id={`${clip}Hatch`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 0L12 12M12 0L0 12" stroke="#5a4a2a" strokeOpacity="0.45" strokeWidth="1" fill="none" /></pattern>
      </defs>
      <g ref={rootRef} data-drawing="" transform={dx || dy ? `translate(${dx} ${dy})` : undefined}>
      {clipGround && <polygon data-ground="" points={clipGround} fill={PAPER} />}
      {top.marks.filter((m) => sx(m.l) > frame.x + fs(50) && sx(m.l) < frame.x + frame.w - fs(50)).map((m) => (
        <g key={m.value}>
          <line x1={sx(m.l)} y1={4 - bandT} x2={sx(m.l)} y2={4 + fs(12) - bandT} stroke={INK} strokeWidth="1.2" />
          <text x={sx(m.l)} y={4 + fs(28) - bandT} textAnchor="middle" fontSize={fs(13)} fill={INK}>{`${num(m.value)} ${letters ? "m" : unit}${top.axis}`}</text>
        </g>
      ))}
      <g clipPath={`url(#${clip})`}>
        <g data-fills="" clipPath={clipGround ? `url(#${clip}Ground)` : undefined}>
          {filled.areas.filter((a) => !isCover(a.unit)).map((a) => a.rings.map((r, i) => <polygon key={`${a.id}${i}`} data-fill={a.unit} points={ringPts(r)} fill={colourOf.get(a.unit)} fillOpacity="0.35" />))}
          {filled.areas.filter((a) => isCover(a.unit)).map((a) => a.rings.map((r, i) => <polygon key={`${a.id}${i}`} data-fill={a.unit} points={ringPts(r)} fill="#e9e0c4" />))}
          {solids.map((s) => s.rings.map((r, i) => <polygon key={`${s.id}${i}`} data-fill="" points={ringPts(r)} fill={s.color} fillOpacity="0.45" />))}
          {outlines.map((c) => <g key={c.id}><polygon points={str(c.points.map(P))} fill="#ffffff" /><polygon data-fill={c.unit} points={str(c.points.map(P))} fill={c.color || INK} fillOpacity="0.6" /><polygon points={str(c.points.map(P))} fill={`url(#${clip}Hatch)`} stroke={c.color || INK} strokeWidth="1.6" strokeDasharray={c.inferred ? "7 5" : undefined} /></g>)}
        </g>
        {names2.map((n) => <text key={n.key} data-unit-name="" transform={n.turn ? `rotate(${n.turn} ${n.x} ${n.y})` : undefined} x={n.x} y={n.y + fs(5)} textAnchor="middle" fontSize={fs(13)} fontWeight="700" letterSpacing="1" fill={INK}>{String(n.unit).toUpperCase()}</text>)}
        {surfaceTraces.map((s) => <path key={s.id} d={s.segs.map((g) => `M${sx(g[0]).toFixed(1)},${sz(g[1]).toFixed(1)}L${sx(g[2]).toFixed(1)},${sz(g[3]).toFixed(1)}`).join("")} stroke={s.color} strokeWidth="2" fill="none" strokeLinecap="round" />)}
        {contacts.filter((c) => c.kind !== "outline").map((c) => {
          const own = c.points.map(P), ext = c.toEdge ? extendToEdges(lz(c), minL, maxL)?.map(([l, zz]) => [sx(l), sz(zz)]) : null;
          return (
            <g key={c.id}>
              {ext && <polyline points={str(ext)} fill="none" stroke={c.color || INK} strokeWidth="1.8" strokeDasharray="7 5" />}
              <polyline points={str(own)} fill="none" stroke={c.color || INK} strokeWidth="1.8" strokeDasharray={c.inferred ? "7 5" : undefined} />
            </g>
          );
        })}
        {elevationProfile?.length > 1 && <polyline points={elevationProfile.map((p) => `${sx(p.d).toFixed(1)},${sz(p.z).toFixed(1)}`).join(" ")} fill="none" stroke={QUIET} strokeWidth="2.5" />}
        {drawn.map((h) => (
          <g key={h.id}>
            {!sheet /* #5705: a sheet says it in words */ && h.assumed.map((seg, i) => <polyline key={`a${i}`} points={str(seg)} fill="none" stroke="#cfd9df" strokeWidth="9" strokeLinecap="round" />)}
            {h.projected && <polyline points={str(h.pts)} fill="none" stroke={INK} strokeWidth="1.4" strokeDasharray="5 4" />}
            {h.solid.map((seg, i) => <g key={i} fill="none"><polyline points={str(seg)} stroke={PAPER} strokeWidth="4.5" /><polyline points={str(seg)} stroke={INK} strokeWidth="2" /></g>)}
            {(() => {
              const { e, x, y } = depthAt(h);
              return <>
                <circle data-eoh="" cx={e[0]} cy={e[1]} r="3.5" fill={PAPER} stroke={INK} strokeWidth="1.6" />
                {!sheet && !columned && written.has(`d${h.id}`) && <text x={x} y={y} textAnchor="middle" fontSize={fs(13)} fill={INK} {...HALO}>{`${num(h.eoh)} m`}</text>}
                <title>{`${h.id} · ${num(h.eoh)} m`}</title>
              </>;
            })()}
          </g>
        ))}
        {[...coloured].sort((a, b) => !!b.thin - !!a.thin).map((m, i) => { const p = str(stretch(byId.get(m.hole_id), m.from, m.to)); return (
          <g key={`c${i}`} data-mark={sheet.colour} fill="none">{!m.thin && <polyline points={p} stroke={PAPER} strokeWidth="8" />}<polyline points={p} stroke={m.color} strokeWidth={m.thin ? 2 : 6 /* #5705: the lowest class is a thin line */}><title>{`${m.hole_id} ${m.from}-${m.to}`}</title></polyline></g>
        ); })}
        {sheet && sheetDepths.labels.map((l) => <text data-eoh-text="" key={`d${l.id}`} x={l.x} y={l.y} textAnchor="middle" fontSize={fs(13)} fill={INK} {...HALO}>{l.text}</text>)}
        {placedNames.filter((n) => n.leader && written.has(nameKey(n))).map((n) => <line key={`l${nameKey(n)}`} x1={n.leader[0]} y1={n.leader[1]} x2={n.leader[2]} y2={n.leader[3]} stroke={QUIET} strokeWidth="0.8" />)}
        {planned.map((h, i) => <g key={`p${i}`}><polyline points={str(h.pts)} fill="none" stroke={colors.planned} strokeWidth="2" strokeDasharray="6 4" /><text x={h.pts[h.pts.length - 1][0]} y={h.pts[h.pts.length - 1][1] + fs(15)} textAnchor="middle" fontSize={fs(12)} fill={colors.planned}>{h.name}</text></g>)}
        {sheet && nameTexts}
      </g>
      {zMarks.map((m) => [frame.x, frame.x + frame.w - fs(26)].map((x, side) => (gz.length && Math.abs(sz(gz[side]) - (m.y - fs(8))) < fs(12) ? null :
        <g key={`${m.v}-${side}`}>
          <line x1={x} y1={m.y} x2={x + fs(26)} y2={m.y} stroke={INK} strokeWidth="1.4" />
          <text x={side ? frame.x + frame.w - 4 : frame.x + 4} y={m.y - fs(5)} textAnchor={side ? "end" : "start"} fontSize={fs(12)} fill={INK} {...HALO} strokeWidth="5" /* #5858: a hole starts at the edge */>{`${m.v.toLocaleString("en-CA").replace(/,/g, " ")} m`}</text>
        </g>
      )))}
      {[[endText[0], frame.x + 6, "start"], [endText[1], frame.x + frame.w - 6, "end"]].map(([t, x, anchor]) => <text key={anchor} x={x} y={frame.y + fs(16)} textAnchor={anchor} fontSize={fs(18)} fontWeight="700" fill={INK}>{t}</text>)}
      {filled.crossing.length > 0 && !printing && <text data-crossing="" x={frame.x + frame.w / 2} y={frame.y + fs(16)} textAnchor="middle" fontSize={fs(12)} fill="#8a1c12">{tr("{a} and {b} cross: not filled", { a: filled.crossing[0][0], b: filled.crossing[0][1] })}</text>}
      {data.wrongPaths && wrapText(data.wrongPaths, Math.floor(frame.w / (0.56 * fs(12) * wide))).map((line, i) => <text key={i} x={frame.x + frame.w / 2} y={frame.y + fs(36) + i * fs(15)} textAnchor="middle" fontSize={fs(12)} fill="#8a1c12">{line}</text>)}
      {!sheet && bars.map((r) => (
        <g key={r.key} data-intercept="" clipPath={`url(#${clip})`}>
          {r.paths.map((p, i) => <g key={`p${i}`} fill="none"><polyline points={str(p)} stroke={PAPER} strokeWidth="10" /><polyline points={str(p)} stroke={PAY} strokeWidth="7"><title>{`${r.hole_id}: ${r.text}`}</title></polyline></g>)}
          {r.highs.map((p, i) => <g key={i} fill="none"><polyline points={str(p)} stroke={PAPER} strokeWidth="15" /><polyline points={str(p)} stroke={HIGH} strokeWidth="12" /></g>)}
        </g>
      ))}
      {!sheet && nameMode === "along" && <g clipPath={`url(#${clip})`}>{nameTexts}</g>}{/* #5858: over the bars, for a name with no place clear of them */}
      {(sheet || nameMode === "along" ? ["all"] : ["leader", "names", "box"]).map((part) => part === "names" ? <g key={part} clipPath={`url(#${clip})`}>{nameTexts}</g> /* #5858: at the ends, over the boxes' leaders too */ : seen.map((b) => {
        const at = spotOf(b.key), { form, ox, oy } = formAt(b), [dx, dy] = offsetOf(b.key), held = (v, most) => (sheet ? Math.max(0, Math.min(most, v)) : v), x = held(at.x + dx + ox, W - form.w), y = held(at.y + dy + oy, H - form.h);
        const typed = edits.texts.get(b.key), changed = live && typed?.changed;
        // #5714: a first drag is kept as an offset from the place a hand-placed box is measured from, so it does not jump
        const from = () => { const c = !byHand(b.key) && classic().get(b.key); return c ? [at.x - c.x, at.y - c.y] : offsetOf(b.key); };
        const [lx, ly] = at.via ? [x + form.w / 2 > b.x ? x : x + form.w, dx || dy ? Math.max(y + 6, Math.min(y + form.h - 6, b.y)) : Math.max(y + 6, Math.min(y + form.h - 6, at.lead[1]))] : leadTo({ x, y, w: form.w, h: form.h }, b.x, b.y);
        const leader = at.via && !dx && !dy ? <polyline points={str([typed ? [lx, ly] : at.lead, ...at.via, [b.x, b.y]])} fill="none" stroke={QUIET} strokeWidth="1" />
          : <line x1={lx} y1={ly} x2={b.x} y2={b.y} stroke={QUIET} strokeWidth="1" />;
        if (part === "leader") return <g key={`l${b.key}`} data-box-leader="">{leader}</g>;
        return (
          <g key={b.key} data-result-box="" {...dragProps(b.key, from)} {...(live ? { className: "sr-box", "data-focus": b.key, tabIndex: 0, role: "button", "aria-label": [form.first ?? b.id, ...form.lines].map(plainText).join(", "), "aria-keyshortcuts": "Enter Delete", onKeyDown: boxKeys(b), onDoubleClick: (e) => { e.stopPropagation(); typeBox(b); } } : {})}>
            {part === "all" && leader}
            <circle cx={b.x} cy={b.y} r="2.6" fill={INK} />
            <rect x={x} y={y} width={form.w} height={form.h} rx="3" fill={PAPER} stroke={changed ? EDGE : QUIET} strokeWidth={changed ? 2 : 1} />
            <rect x={x} y={y} width="3.5" height={form.h} fill={PAY} />
            <text x={x + 8} y={y + fs(15)} fontSize={fs(12)} fontWeight="700" fill={INK}>{form.first ?? b.id}</text>
            {form.lines.map((l, i) => { const look = form.looks ? form.looks[i] : i === form.edgeAt ? "edge" : i >= form.quiet ? "quiet" : ""; return <text key={i} x={x + 8} y={y + fs(31) + i * fs(15)} fontSize={fs(12)} fill={look === "edge" ? EDGE : look === "quiet" ? QUIET : INK} fontWeight={look === "edge" ? "600" : undefined}>{l}</text>; })}
            {live && <RemoveCross x={x + form.w} y={y} r={fs(8)} onClick={(e) => takeOff(e, b)} />}
          </g>
        );
      }))}
      {/* #6063: a typed call-out's result is another than when it was typed: what it is now, on the screen only */}
      {live && seen.filter((b) => edits.texts.get(b.key)?.changed).map((b) => {
        const r = resultOf(b.key), from = (i) => say("{v} from {m}", { v: i.text, m: `${i.from.toFixed(2)} m` }), at = (o) => { const p = spotOf(o.key), { form: f, ox, oy } = formAt(o), [mx, my] = offsetOf(o.key); return { x: p.x + mx + ox, y: p.y + my + oy, w: f.w, h: f.h }; };
        return <NowNote key={`now${b.key}`} box={at(b)} others={[...seen.filter((o) => o !== b).map(at), { x: bpos.x - dx, y: bpos.y - dy, w: form.w, h: form.h }]} fs={fs} colour={EDGE} paper={PAPER} lines={[from(r), ...r.including.slice(0, 2).map((i) => say("including {v}", { v: from(i) }))]} bounds={{ x: -dx, y: -dy, w: width, h: H }} />;
      })}
      {live && typing?.box && (() => {
        const b = seen.find((o) => o.key === typing.box);
        if (!b) return null;
        const at = spotOf(b.key), { form: f, ox, oy } = formAt(b), [mx, my] = offsetOf(b.key), was = edits.texts.has(b.key) ? plainText(edits.texts.get(b.key).text) : autoText(b), w = Math.max(f.w + 12, fs(200)), h = fs(15) * (was.split("\n").length + 1) + 12;
        return <TextEditor key={b.key} x={Math.max(-dx, Math.min(at.x + mx + ox, width - dx - w))} y={Math.max(-dy, Math.min(at.y + my + oy, H - dy - h))} w={w} h={h} size={fs(12)} text={was} onDone={(text, meant) => boxDone(b, was, text, meant)} />;
      })()}
      {columned && drawn.filter((h) => written.has(`d${h.id}`)).map((h) => { const p = depthAt(h); return <text key={`d${h.id}`} x={p.x} y={p.y} textAnchor="middle" fontSize={fs(13)} fill={INK} {...HALO}>{`${num(h.eoh)} m`}</text>; })}
      {pads.map((p) => { const k = collarHalf(p); return <path data-collar="" key={p.ids[0]} d={`M${p.x} ${p.y}l${-k} ${-k * 1.5}h${2 * k}z`} fill={INK} stroke={PAPER} strokeWidth="1.5" strokeLinejoin="round"><title>{p.ids.join(", ")}</title></path>; })}
      </g>
      {table && <SectionResultTable form={table} noteSize={printing ? 11 : 10 /* #5855 */} x={frame.x + dx} y={tableY} fs={fs} bars={!sheet} element={`${results.sym} (${results.unit})`} colours={{ INK, QUIET, PAY, HIGH }} />}
      {sheet && planeNote && <text data-plane="" x={frame.x + frame.w - 6} y={frame.y + frame.h - 6 - (leftOut ? fs(14) : 0)} textAnchor="end" fontSize={fs(11)} fill={QUIET} {...HALO}>{planeNote}</text>}
      {leftOut && <text data-left-out="" x={frame.x + frame.w - 6} y={frame.y + frame.h - 6} textAnchor="end" fontSize={fs(11)} fill={QUIET} {...HALO}>{leftOut}</text>}
      {!sheet && <g data-title-block="" data-shape={form.kind} {...dragProps(blockKey)} {...(live ? { className: "sr-box", "data-focus": "titleblock", tabIndex: 0, role: "button", "aria-label": plainText(heading), "aria-keyshortcuts": "Enter", onKeyDown: (e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === "F2")) { e.preventDefault(); setTyping({ block: [...paragraphs.keys()][0] }); } }, onDoubleClick: (e) => { e.stopPropagation(); startBlock(e); } } : {})}>
        <rect x={bpos.x} y={bpos.y} width={form.w} height={form.h} rx="3" fill={PAPER} stroke={QUIET} strokeWidth="1" />
        <rect x={bpos.x} y={bpos.y} width="4" height={form.h} fill={PAY} />
        {project?.logo && <image href={project.logo} x={bpos.x + 14} y={bpos.y + 4} width={(form.kind === "strip" ? bf(230) : form.w - 28)} height={logoH - 4} preserveAspectRatio="xMinYMid meet" />}
        {form.head.map((l, i) => <text key={i} x={bpos.x + 14} y={bpos.y + l.y} fontSize={bf(l.size)} fontWeight={l.bold ? "700" : undefined} fill={l.quiet ? QUIET : INK} data-block-text={l.id} {...told(l.id)}>{said(l.id)}{l.text}</text>)}
        {form.rules.map(([x1, y1, x2, y2], i) => <line key={i} x1={bpos.x + x1} y1={bpos.y + y1} x2={bpos.x + x2} y2={bpos.y + y2} stroke={QUIET} strokeWidth="1" />)}
        {keys.map(([kind, label, color, id], i) => {
          const x = bpos.x + form.key.x + (i % form.cols) * form.colW, y = bpos.y + form.key.y + Math.floor(i / form.cols) * bf(15);
          return <g key={id}>{keyMark(kind, x, y, color)}<text x={x + bf(29)} y={y} fontSize={bf(10.5)} fill={INK} data-block-text={id} {...told(id)}>{said(id)}{String(label).slice(0, Math.max(10, Math.floor((form.colW - bf(29)) / bf(5.2))))}</text></g>;
        })}
        <g>
          {[0, 1, 2, 3].map((i) => <rect key={i} x={bpos.x + form.bar.x + (i * barPx) / 4} y={bpos.y + form.bar.y} width={barPx / 4} height={bf(5)} fill={i % 2 ? PAPER : INK} stroke={INK} />)}
          <text x={bpos.x + form.bar.x - bf(4)} y={bpos.y + form.bar.y + bf(6)} textAnchor="end" fontSize={bf(10.5)} fill={INK}>0</text>
          <text x={bpos.x + form.bar.x + barPx + bf(4)} y={bpos.y + form.bar.y + bf(6)} fontSize={bf(10.5)} fill={INK}>{`${barM} m`}</text>
        </g>
        {notes.map((l, i) => <text key={i} x={bpos.x + form.notes.x} y={bpos.y + form.notes.y + i * bf(12)} fontSize={bf(10)} fill={QUIET} data-block-text={l.id} {...told(l.id)}>{said(l.id)}{l.text}</text>)}
        {form.credit.map((line, n) => <text key={`credit${n}`} data-credit="" x={bpos.x + 14} y={bpos.y + form.h - bf(5) - (form.credit.length - 1 - n) * bf(11)} fontSize={bf(9.5)} fill={QUIET}>{line}</text>)}
      </g>}
      {live && paragraphs.has(typing?.block) && (() => {
        const id = typing.block, p = paragraphs.get(id), was = paraText(id), one = p.h < p.size * 2;
        return <TextEditor key={id} x={bpos.x + p.x - 4} y={bpos.y + p.y - 2} w={Math.max(p.w + 8, bf(120))} h={p.h + (one ? 14 : p.size * 1.4 + 12)} size={p.size} text={was} oneLine most={id.startsWith("key:") ? Math.max(was.length, Math.floor((form.colW * form.cols - bf(29)) / bf(5.2))) : undefined} onDone={(text, meant) => blockDone(id, was, text, meant)} onNext={nextBlock(id)} />;
      })()}
    </svg>
  );
}
