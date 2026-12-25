// TASKS.csv #5668 — the Report look of a cross-section: a figure for a report, from the same payload the working view draws.
// Frame with elevations on both sides and eastings or northings on top, the ends named by direction, one stroke per hole with its name
// along it and its depth at the end, a marker per pad, one title block with the key. Result boxes: #5669; filled geology: #5670.
import { groundToFrame } from "../lib/sectionGround.js";
import React, { useEffect } from "react";
import { sectionAssayRows } from "../lib/sectionIntercepts.js";
import { arrMax } from "../lib/arrayStats.js";
import { t as tr } from "../lib/i18n.js";
import { crsName } from "../lib/crsDefs.js";
import { bearingText } from "../lib/layoutLinks.js";
import { drawnZRange } from "../lib/sectionExtent.js";
import { defaultSectionVE, plotAspect } from "../lib/sectionVE.js";
import { colors } from "../lib/theme.js";
import { wrapText } from "../lib/figureFurniture.js";
import { compassName, sectionAzimuth, niceStep, ticksIn, topMarks, padGroups, titleCorner, densify, reportIntercepts, placeBoxes, clearLabels, gridBoxes, leadTo, spreadTies, fillAreas, closedRings, isOverburden, extendToEdges, nameSpot, insidePoints } from "../lib/sectionReport.js";

const INK = "#1f3a5f", HOLE = "#2b4a85", SKY = "#eef4fb", PAY = "#d7382f", HIGH = "#6e0b14";

export default function SectionReport({ data, svgRef, geomRef, vExag: vExagIn = null, onAutoVE = null, textScale: chosen = 1, textFont, printing = false, printSpanM = null, contacts = [], labels = null, onMoveLabel = null }) {
  const { holes = [], section, elevationProfile: ownGround = null, surfaceTraces = [], plannedHoles = [], title = "", rlOffset = 0, project = null } = data;
  const uid = React.useId().replace(/\W/g, "");
  const autoRef = React.useRef(null), dragRef = React.useRef(null);
  const [drag, setDrag] = React.useState(null); // a box or the title block being dragged: { key, off }
  useEffect(() => { if (autoRef.current != null && vExagIn == null) onAutoVE?.(autoRef.current); });
  const results = React.useMemo(() => reportIntercepts(data.points ? sectionAssayRows(data) : [], data.bestRule, data.holes), [data.points, data.assayBelow, data.assayWhole, data.holes, data.bestRule]);
  if (!section) return null;
  const textScale = chosen * 1.12, ts = Math.max(1, textScale), fs = (n) => +(n * textScale).toFixed(2);
  const W = 900, PAD = Math.round(24 * ts), HEAD = Math.round(44 * ts);
  const { ax, ay, bx, by } = section;
  const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
  const along = (x, y) => (x - ax) * ux + (y - ay) * uy;
  const unitM = section.unitM || 1, unit = unitM === 1 ? "m" : "ft";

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
  const vExag = vExagIn ?? autoVE ?? 1;
  minZ = z.minZ; maxZ = z.maxZ;

  const side = fs(48); // the elevation marks' width
  // the title block: project, the side looked from, scale, projection and VE, key
  const best = (results?.rows || []).filter((r) => holes.some((h) => h.hole_id === r.hole_id));
  const keys = [
    ["hole", tr("Drill hole")],
    holes.some((h) => h.runs) && ["projected", tr("Projected")],
    holes.some((h) => h.assumed?.length) && ["assumed", tr("Assumed path")],
    plannedHoles.length && ["planned", tr("Planned hole")],
    ownGround?.length > 1 && ["ground", tr("Ground surface")],
    best.length && ["bar", `≥ ${+results.cutoff.toPrecision(3)} ${results.unit} ${results.sym}`, PAY],
    results?.includeCutoff != null && best.some((r) => r.including.length) && ["bar", `≥ ${+results.includeCutoff.toPrecision(3)} ${results.unit} ${results.sym}`, HIGH],
    ...[...new Map(surfaceTraces.map((s) => [s.name, ["line", s.name, s.color]])).values()],
    ...[...new Map(contacts.map((c) => [c.unit, [c.kind === "outline" ? "body" : (c.kind || "contact") === "contact" ? "fill" : "line", c.unit, c.color]])).values()],
  ].filter(Boolean).slice(0, 14);
  const rows = Math.ceil(keys.length / 2), logoH = project?.logo ? fs(40) : 0;
  const noteH = (best.length ? fs(12) : 0) + (best.length > (labels?.boxes ?? 8) || holes.length > 8 ? fs(12) : 0);
  const creditH = project?.dataCredit ? fs(13) : 0;
  const boxW = Math.round(290 * ts), boxH = logoH + fs(101) + (rows - 1) * fs(15) + fs(8) + noteH + creditH;

  const crowded = holes.length > 8 && !!data.points?.length;
  const rowH = fs(20) + (holes.some((h) => h.runs?.length !== 1 || h.runs[0][1] - h.runs[0][0] < h.trace[h.trace.length - 1].md - 0.01) ? 4 : 3) * fs(15) + 8, rowsN = crowded ? Math.min(Math.ceil(Math.min(new Set(best.map((r) => r.hole_id)).size, labels?.boxes ?? 6) / 3), Math.floor((300 * ts - fs(34)) / rowH)) : 0;

  // a lower corner clear of holes, bars and end depths; with none, the drawn line is carried up to 25 % further (real section, never
  // stretched, and only when Length is Auto); failing that the block goes under the figure
  const lz2 = (p) => [along(p.x, p.y), p.z];
  const lines2 = [...holes.map((h) => ({ pts: h.trace.map(lz2), end: true })), ...plannedHoles.map((h) => ({ pts: h.trace.map(lz2) }))].filter((l) => l.pts.length > 1);
  const roomAt = (lo, hi) => {
    const hs = (W - 2 * PAD) / (hi - lo), vs = hs * vExag;
    let z0 = minZ, z1 = maxZ;
    if (!Number.isFinite(section.zTop) && Number.isFinite(rawTop)) z1 = rawTop + (rowsN ? rowsN * rowH + fs(34) : fs(40)) / vs;
    if (!Number.isFinite(section.zBottom)) {
      z0 -= fs(34) / vs; // the depth written past the deepest hole
      if (holes.length > 3 && (data.points?.length || 0) > 0) z0 = Math.min(z0, z1 - (380 * ts) / vs); // and room for the boxes
    }
    const ph = Math.max(Math.round(260 * ts), Math.round((z1 - z0) * vs));
    const at = ([l, v]) => [PAD + (l - lo) * hs, HEAD + ph - (v - z0) * vs];
    const marks = lines2.flatMap((l) => {
      const pts = l.pts.map(at), out = densify(pts);
      if (!l.end) return out;
      const e = pts[pts.length - 1], f = pts[pts.length - 2], d = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1;
      const x = e[0] + ((e[0] - f[0]) / d) * fs(20), y = e[1] + ((e[1] - f[1]) / d) * fs(20);
      return [...out, ...[-20, 0, 20].flatMap((dx) => [[x + fs(dx), y - fs(6)], [x + fs(dx), y + fs(6)]])];
    });
    const corner = titleCorner(marks, { w: boxW, h: boxH }, { x: PAD + side, y: HEAD, w: W - 2 * PAD - 2 * side, h: ph });
    return { lo, hi, minZ: z0, maxZ: z1, plotH: ph, corner, marks };
  };
  let room = roomAt(minL, maxL);
  if (!room.corner && !(section.lengthM > 0) && !printing) {
    const leftHeavy = room.marks.filter((p) => p[0] < W / 2).length > room.marks.length / 2, span = maxL - minL;
    for (const [f, left] of [0.08, 0.16, 0.25].flatMap((g) => [[g, !leftHeavy], [g, leftHeavy]])) {
      const t = roomAt(left ? minL - f * span : minL, left ? maxL : maxL + f * span);
      if (t.corner) { room = t; break; }
    }
  }
  const widened = room.lo < minL || room.hi > maxL;
  ({ lo: minL, hi: maxL, minZ, maxZ } = room);
  const elevationProfile = (widened && groundToFrame(data.elevationProfileWide, minL, maxL)) || ownGround;

  const hScale = (W - 2 * PAD) / (maxL - minL), vScale = hScale * vExag;
  const plotH = room.plotH;
  const frame = { x: PAD, y: HEAD, w: W - 2 * PAD, h: plotH };
  const sx = (l) => frame.x + (l - minL) * hScale;
  const sz = (v) => frame.y + frame.h - (v - minZ) * vScale;
  const P = (p) => [sx(along(p.x, p.y)), sz(p.z)];
  const str = (pts) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  if (geomRef) geomRef.current = { hScale, span: maxL - minL, ve: vExag, fit: null };

  const az = sectionAzimuth(section);
  const step = niceStep((maxZ - minZ) * unitM, Math.max(2, Math.round(frame.h / (110 * ts))));
  const rlOff = Number.isFinite(rlOffset) ? rlOffset : 0;
  const zMarks = ticksIn((minZ + rlOff) * unitM, (maxZ + rlOff) * unitM, step).map((v) => ({ v, y: sz(v / unitM - rlOff) })).filter((m) => m.y > frame.y + fs(30) && m.y < frame.y + frame.h - 4);
  const gz = elevationProfile?.length > 1 ? [elevationProfile[0].z, elevationProfile[elevationProfile.length - 1].z] : []; // the ground at each side
  const top = topMarks(section, minL, maxL);
  const num = (v) => Math.round(v * unitM).toLocaleString("en-CA").replace(/,/g, " ");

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

  // the hole's name along its trace, about three quarters down the part in the frame, always read left to right
  const names = drawn.map((h) => {
    const vis = densify(h.pts, 8).filter(inFrame);
    if (vis.length < 2) return null;
    const i = Math.min(vis.length - 2, Math.floor(vis.length * 0.72)), a = vis[i], b = vis[i + 1];
    let ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
    return { id: h.id, x: a[0], y: a[1], ang };
  }).filter(Boolean);

  // TASKS.csv #5669 — the intercepts: a solid bar on the hole for each, a box with the numbers for the best ones
  const byId = new Map(drawn.map((h) => [h.id, h]));
  const stretch = (h, from, to) => [h.at(from), ...h.pts.filter((_, i) => { const md = holes.find((o) => o.hole_id === h.id).trace[i].md; return md > from && md < to; }), h.at(to)];
  const bars = (results?.rows || []).filter((r) => byId.has(r.hole_id)).map((r) => {
    const h = byId.get(r.hole_id);
    const inside = (c) => (c.pieces || [[c.from, c.to]]).map(([f, t]) => stretch(h, f, t));
    return { ...r, key: `box:${r.hole_id}|${r.from}`, paths: inside(r), highs: r.including.flatMap(inside), mid: h.at(((r.shownFrom ?? r.from) + (r.shownTo ?? r.to)) / 2) };
  }).filter((r) => inFrame(r.mid));
  const picked = crowded ? spreadTies(bars.filter((r, i) => bars.findIndex((o) => o.hole_id === r.hole_id) === i) /* one a hole */, labels?.boxes ?? 6, (r) => r.mid[0]) : bars.slice(0, labels?.boxes ?? 8);
  const wanted = picked.map((r) => {
    const fromAt = (i) => tr("{v} from {m}", { v: i.text, m: `${i.from.toFixed(2)} m` });
    const lines = crowded ? [r.text, tr("from {m}", { m: `${r.from.toFixed(2)} m` }), ...r.including.slice(0, 1).map((i) => tr("including {v}", { v: i.text }))]
      : [fromAt(r), ...r.including.slice(0, 2).map((i) => tr("including {v}", { v: fromAt(i) }))];
    // #5701 — the same text with each result over two lines, for placeBoxes to take where the one-line box has no good place
    const over = (i, first) => [first, tr("from {m}", { m: `${i.from.toFixed(2)} m` })];
    const two = crowded ? null : [...over(r, r.text), ...r.including.slice(0, 2).flatMap((i) => over(i, tr("including {v}", { v: i.text })))];
    const shape = (ls) => {
      if (r.outside) ls.push(tr("part outside the section")); // #5691
      return { w: Math.round(arrMax([r.hole_id.length + 2, ...ls.map((l) => l.length)]) * fs(6) + 16), h: Math.round(fs(20) + ls.length * fs(15)), lines: ls };
    };
    return { key: r.key, x: r.mid[0], y: r.mid[1], ...shape(lines), ...(two ? { two: shape(two) } : {}), bar: r.paths.flatMap((p) => densify(p, 6)), outside: r.outside, id: r.hole_id };
  });

  // TASKS.csv #5670 — filled geology: drawn contacts, closed outlines, model solids where cut
  const lz = (c) => c.points.map((p) => [along(p.x, p.y), p.z]);
  const ground = elevationProfile?.length > 1 ? (l) => { const e = elevationProfile; let i = 1; while (i < e.length - 1 && e[i].d < l) i++; const a = e[i - 1], b = e[i]; return b.d === a.d ? b.z : a.z + ((l - a.d) * (b.z - a.z)) / (b.d - a.d); } : null;
  const uppers = contacts.filter((c) => (c.kind || "contact") === "contact"), outlines = contacts.filter((c) => c.kind === "outline");
  const filled = fillAreas(uppers.map((c) => ({ id: c.id, unit: c.unit, pts: lz(c), toEdge: c.toEdge })), { minL, maxL, minZ, ground });
  const colourOf = new Map(contacts.map((c) => [c.unit, c.color || INK]));
  const ringPts = (r) => str(r.map(([l, zz]) => [sx(l), sz(zz)]));
  const solids = surfaceTraces.map((s) => ({ id: s.id, color: s.color, rings: closedRings(s.segs) })).filter((s) => s.rings.length);
  const inked = [...drawn.flatMap((h) => densify(h.pts, 6)), ...pads.map((p) => [p.x, p.y])];
  const shapes = [...filled.areas.map((a) => ({ key: a.id, unit: a.unit, rings: a.rings.map((r) => r.map(([l, zz]) => [sx(l), sz(zz)])) })), ...outlines.map((c) => ({ key: c.id, unit: c.unit, rings: [c.points.map(P)] }))];
  const clipGround = elevationProfile?.length > 1 ? str([[frame.x, frame.y + frame.h], [frame.x, sz(ground(minL))], ...elevationProfile.filter((p) => p.d > minL && p.d < maxL).map((p) => [sx(p.d), sz(p.z)]), [frame.x + frame.w, sz(ground(maxL))], [frame.x + frame.w, frame.y + frame.h]]) : null;

  const depthAt = (h) => { const e = h.pts[h.pts.length - 1], f = h.pts[h.pts.length - 2], d = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1, u = [(e[0] - f[0]) / d, (e[1] - f[1]) / d]; return { u, e, x: e[0] + u[0] * fs(20), y: e[1] + u[1] * fs(20) + fs(4) }; };
  const snug = holes.length > 30 ? 2.2 : holes.length > 8 ? 1 : 0.7; // many holes: fewer names, none in a heap
  const traces = crowded ? drawn.map((h) => ({ id: h.id, pts: densify(h.pts, 5) })) : [];
  const placedNames = names.map((n) => {
    if (!crowded) return n;
    const w = n.id.length * fs(8), a = (n.ang * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
    // the middle line of the text, and no other hole within half its height of it
    const hit = traces.some((t) => t.id !== n.id && t.pts.some(([px, py]) => { const u = (px - n.x) * c + (py - n.y) * sn, v = -(px - n.x) * sn + (py - n.y) * c; return Math.abs(u) < w / 2 && Math.abs(v + fs(10)) < fs(8); }));
    if (!hit) return n;
    const at = byId.get(n.id).collar;
    return { id: n.id, x: at[0], y: at[1] - fs(10), ang: 0, collar: true };
  });
  // TASKS.csv #5678 — on a crowded section an end depth is written only where no other hole runs through it
  const depthClear = (h) => { if (!crowded) return true; const p = depthAt(h), half = (`${num(h.eoh)} ${unit}`.length * fs(7)) / 2; return !traces.some((t) => t.id !== h.id && t.pts.some(([px, py]) => Math.abs(px - p.x) < half && py > p.y - fs(11) && py < p.y + fs(2))); };
  const written = new Set(clearLabels([
    ...zMarks.flatMap((m) => [frame.x, frame.x + frame.w - fs(40)].map((x) => ({ key: "z", x, y: m.y - fs(18), w: fs(40), h: fs(18) }))),
    ...placedNames.map((n) => { const w = n.id.length * fs(8) + 2, a = (n.ang * Math.PI) / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(fs(13) * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(fs(13) * Math.cos(a)); return { key: `n${n.id}`, x: n.x - bw / 2, y: n.y - fs(6) - bh / 2, w: bw * snug, h: bh * snug }; }),
    ...drawn.filter(depthClear).map((h) => { const p = depthAt(h), w = fs(40); return { key: `d${h.id}`, x: p.x - w / 2, y: p.y - fs(10), w, h: fs(13) }; }),
  ]).map((r) => r.key));
  const unnamed = placedNames.filter((n) => !written.has(`n${n.id}`)).length;
  const depthPts = drawn.filter((h) => written.has(`d${h.id}`)).flatMap((h) => { const p = depthAt(h); return [-18, -9, 0, 9, 18].flatMap((dx) => [[p.x + fs(dx), p.y - fs(9)], [p.x + fs(dx), p.y]]); });

  const look = az - 90;
  const corridor = section.corridor ? tr("±{corridor} m from the line", { corridor: Math.round(section.corridor * unitM) }) : null;
  const facts = [project?.crsSet === false ? "" : crsName(project?.epsg), vExag * unitM !== 1 ? `VE ${+(vExag * unitM).toPrecision(2)}×` : tr("no vertical exaggeration"), ...(corridor ? [corridor] : [])];
  const bodyPts = outlines.flatMap((c) => insidePoints(c.points.map(P)));
  const block = room.corner ? [{ ...room.corner, w: boxW, h: boxH }] : [];
  const covered = block.flatMap((b) => insidePoints([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]]));
  const names2 = shapes.map((n) => { const spot = nameSpot(n.rings, String(n.unit).length * fs(9.4) + fs(16), fs(23), [...inked, ...covered, ...depthPts, ...(n.rings.length === 1 && outlines.some((c) => c.id === n.key) ? [] : bodyPts)]); return spot && { key: n.key, unit: n.unit, ...spot }; }).filter((n) => n && inFrame([n.x, n.y]));
  const taken = [...bars.flatMap((r) => r.paths.flatMap((p) => densify(p, 6))), ...drawn.flatMap((h) => densify(h.pts)), ...planned.flatMap((h) => densify(h.pts))];
  const corner = room.corner;
  const under = !corner, blockW = under ? frame.w : boxW;
  const blockH = under ? logoH + Math.max(fs(86), fs(20) + (rows - 1) * fs(15) + fs(8) + noteH) + creditH : boxH;
  const home = corner || { x: frame.x, y: frame.y + frame.h + 10 };
  const offsetOf = (key) => (drag?.key === key ? drag.off : labels?.offsets?.[key]) || [0, 0];
  const bpos = { x: home.x + offsetOf("titleblock")[0], y: home.y + offsetOf("titleblock")[1] };
  // TASKS.csv #5701 — no box on a collar, a written end depth or an elevation mark
  const keepClear = [
    ...pads.map((p) => ({ x: p.x - 9, y: p.y - 9, w: 18, h: 18 })),
    ...drawn.filter((h) => written.has(`d${h.id}`)).map((h) => { const p = depthAt(h), w = `${num(h.eoh)} ${unit}`.length * fs(7) + 2; return { x: p.x - w / 2, y: p.y - fs(11), w, h: fs(14) }; }),
    ...zMarks.flatMap((m) => [frame.x, frame.x + frame.w - fs(46)].map((x) => ({ x, y: m.y - fs(17), w: fs(46), h: fs(19) }))),
  ];
  const nameLines = placedNames.filter((n) => !n.collar && written.has(`n${n.id}`)).flatMap((n) => { const a = (n.ang * Math.PI) / 180, half = (n.id.length * fs(8)) / 2, mx = n.x + Math.sin(a) * fs(10), my = n.y - Math.cos(a) * fs(10); return densify([[mx - Math.cos(a) * half, my - Math.sin(a) * half], [mx + Math.cos(a) * half, my + Math.sin(a) * half]], 6); }); // #5701: covered as little as the holes
  const spots = crowded ? gridBoxes(wanted, { x: frame.x + side, width: frame.w - 2 * side, top: frame.y + fs(22), rowH, rows: rowsN })
    : placeBoxes(wanted, { frame: { x: frame.x + side, y: frame.y + fs(22), w: frame.w - 2 * side, h: frame.h - fs(22) }, avoid: [...block, ...keepClear, ...placedNames.filter((n) => n.collar && written.has(`n${n.id}`)).map((n) => ({ x: n.x - n.id.length * fs(4.5), y: n.y - fs(16), w: n.id.length * fs(9), h: fs(14) })), ...names2.map((n) => ({ x: n.x - n.tw / 2, y: n.y - n.th / 2, w: n.tw, h: n.th }))], taken: [...taken, ...nameLines, ...pads.flatMap((p) => [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]].map(([dx, dy]) => [p.x + dx, p.y + dy])), ...densify((elevationProfile || []).map((p) => [sx(p.d), sz(p.z)]), 6)], bodies: [...outlines.map((c) => c.points.map(P)), ...solids.flatMap((s) => s.rings.map((r) => r.map(([l, zz]) => [sx(l), sz(zz)])))] });
  const omitted = bars.length - spots.size;
  const dragProps = (key) => (onMoveLabel && !printing ? {
    style: { cursor: "move", touchAction: "none" },
    onPointerDown: (e) => { e.preventDefault(); /* #5701 — or the drag selects the text of the boxes it passes */ const m = e.currentTarget.ownerSVGElement.getScreenCTM(); if (!m) return; e.currentTarget.setPointerCapture(e.pointerId); dragRef.current = { x: e.clientX, y: e.clientY, k: m.a || 1, from: offsetOf(key) }; },
    onPointerMove: (e) => { const d = dragRef.current; if (d) setDrag({ key, off: [d.from[0] + (e.clientX - d.x) / d.k, d.from[1] + (e.clientY - d.y) / d.k] }); },
    onPointerUp: () => { if (dragRef.current && drag) onMoveLabel(key, drag.off.map(Math.round)); dragRef.current = null; setDrag(null); },
  } : {});
  const H = frame.y + frame.h + PAD + (corner ? 0 : blockH + 10);
  const barT = (boxW * 0.6) / hScale * unitM, barP = 10 ** Math.floor(Math.log10(barT)), barM = [5, 2, 1].map((k) => k * barP).find((v) => v <= barT), barPx = (barM / unitM) * hScale;
  const bcx = bpos.x + (under ? blockW * 0.22 : boxW / 2);
  const keyX = bpos.x + (under ? blockW * 0.46 : 12), keyY = bpos.y + (under ? fs(20) : fs(101)), colW = under ? blockW * 0.27 : boxW / 2;
  const clip = `sectionReport${uid}`;

  const keyMark = (kind, x, y, color) => {
    const line = (stroke, width, dash) => <line x1={x} y1={y - fs(4)} x2={x + fs(24)} y2={y - fs(4)} stroke={stroke} strokeWidth={width} strokeDasharray={dash} />;
    return kind === "hole" ? line(HOLE, 2.6) : kind === "projected" ? line(HOLE, 1.2, "5 4") : kind === "assumed" ? line("#c9d3df", 9) : kind === "planned" ? line(colors.planned, 2, "6 4")
      : kind === "fill" ? <rect x={x} y={y - fs(10)} width={fs(24)} height={fs(12)} fill={color || INK} fillOpacity="0.35" stroke={color || INK} />
      : kind === "body" ? <g><rect x={x} y={y - fs(10)} width={fs(24)} height={fs(12)} fill={color || INK} fillOpacity="0.6" stroke={color || INK} /><rect x={x} y={y - fs(10)} width={fs(24)} height={fs(12)} fill={`url(#${clip}Hatch)`} /></g>
      : kind === "bar" ? line(color, 9) : kind === "ground" ? line("#8a5a3b", 2) : line(color || INK, 2);
  };

  return (
    <svg ref={svgRef} data-section-report="" direction="ltr" fontFamily={textFont} viewBox={`0 0 ${W} ${H}`} width="100%" style={{ background: "#ffffff", userSelect: onMoveLabel ? "none" : undefined }}>
      <defs>
        <clipPath id={clip}><rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} /></clipPath>
        {clipGround && <clipPath id={`${clip}Ground`}><polygon points={clipGround} /></clipPath>}
        <pattern id={`${clip}Hatch`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 0L12 12M12 0L0 12" stroke="#5a4a2a" strokeOpacity="0.45" strokeWidth="1" fill="none" /></pattern>
      </defs>
      <rect x={frame.x} y={4} width={frame.w} height={frame.y + frame.h - 4} fill={SKY} />
      {clipGround && <polygon data-ground="" points={clipGround} fill="#fdfcfa" />}
      {top.marks.filter((m) => sx(m.l) > frame.x + fs(50) && sx(m.l) < frame.x + frame.w - fs(50)).map((m) => (
        <g key={m.value}>
          <line x1={sx(m.l)} y1={4} x2={sx(m.l)} y2={4 + fs(12)} stroke={INK} strokeWidth="1.2" />
          <text x={sx(m.l)} y={4 + fs(28)} textAnchor="middle" fontSize={fs(13)} fill={INK}>{`${num(m.value)} ${unit}${top.axis}`}</text>
        </g>
      ))}
      <g clipPath={`url(#${clip})`}>
        <g data-fills="" clipPath={clipGround ? `url(#${clip}Ground)` : undefined}>
          {filled.areas.filter((a) => !isOverburden(a.unit)).map((a) => a.rings.map((r, i) => <polygon key={`${a.id}${i}`} data-fill={a.unit} points={ringPts(r)} fill={colourOf.get(a.unit)} fillOpacity="0.35" />))}
          {filled.areas.filter((a) => isOverburden(a.unit)).map((a) => a.rings.map((r, i) => <polygon key={`${a.id}${i}`} data-fill={a.unit} points={ringPts(r)} fill="#e9e0c4" />))}
          {solids.map((s) => s.rings.map((r, i) => <polygon key={`${s.id}${i}`} data-fill="" points={ringPts(r)} fill={s.color} fillOpacity="0.45" />))}
          {outlines.map((c) => <g key={c.id}><polygon points={str(c.points.map(P))} fill="#ffffff" /><polygon data-fill={c.unit} points={str(c.points.map(P))} fill={c.color || INK} fillOpacity="0.6" /><polygon points={str(c.points.map(P))} fill={`url(#${clip}Hatch)`} stroke={c.color || INK} strokeWidth="1.6" strokeDasharray={c.inferred ? "7 5" : undefined} /></g>)}
        </g>
        {names2.map((n) => <text key={n.key} data-unit-name="" transform={n.turn ? `rotate(${n.turn} ${n.x} ${n.y})` : undefined} x={n.x} y={n.y + fs(5)} textAnchor="middle" fontSize={fs(13)} fontWeight="700" letterSpacing="1" fill="#3d4656">{String(n.unit).toUpperCase()}</text>)}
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
        {elevationProfile?.length > 1 && <polyline points={elevationProfile.map((p) => `${sx(p.d).toFixed(1)},${sz(p.z).toFixed(1)}`).join(" ")} fill="none" stroke="#8a5a3b" strokeWidth="2" />}
        {drawn.map((h) => (
          <g key={h.id}>
            {h.assumed.map((seg, i) => <polyline key={`a${i}`} points={str(seg)} fill="none" stroke="#c9d3df" strokeWidth="9" strokeLinecap="round" />)}
            {h.projected && <polyline points={str(h.pts)} fill="none" stroke={HOLE} strokeWidth="1.2" strokeDasharray="5 4" />}
            {h.solid.map((seg, i) => <polyline key={i} points={str(seg)} fill="none" stroke={HOLE} strokeWidth="2.6" />)}
            {(() => {
              const { u, e, x, y } = depthAt(h);
              return <>
                <line x1={e[0] - u[1] * 8} y1={e[1] + u[0] * 8} x2={e[0] + u[1] * 8} y2={e[1] - u[0] * 8} stroke={HOLE} strokeWidth="2.6" />
                {written.has(`d${h.id}`) && <text x={x} y={y} textAnchor="middle" fontSize={fs(13)} fill={HOLE}>{`${num(h.eoh)} ${unit}`}</text>}
                <title>{`${h.id} · ${num(h.eoh)} ${unit}`}</title>
              </>;
            })()}
          </g>
        ))}
        {planned.map((h, i) => <g key={`p${i}`}><polyline points={str(h.pts)} fill="none" stroke={colors.planned} strokeWidth="2" strokeDasharray="6 4" /><text x={h.pts[h.pts.length - 1][0]} y={h.pts[h.pts.length - 1][1] + fs(15)} textAnchor="middle" fontSize={fs(12)} fill={colors.planned}>{h.name}</text></g>)}
        {placedNames.filter((n) => written.has(`n${n.id}`)).map((n) => <text key={n.id} transform={`rotate(${n.ang.toFixed(1)} ${n.x} ${n.y})`} x={n.x} y={n.y - fs(6)} textAnchor="middle" fontSize={fs(13)} fontWeight="700" fill={INK}>{n.id}</text>)}
      </g>
      {zMarks.map((m) => [frame.x, frame.x + frame.w - fs(26)].map((x, side) => (gz.length && Math.abs(sz(gz[side]) - (m.y - fs(8))) < fs(12) ? null :
        <g key={`${m.v}-${side}`}>
          <line x1={x} y1={m.y} x2={x + fs(26)} y2={m.y} stroke={INK} strokeWidth="1.4" />
          <text x={side ? frame.x + frame.w - 4 : frame.x + 4} y={m.y - fs(5)} textAnchor={side ? "end" : "start"} fontSize={fs(12)} fill={INK}>{`${m.v.toLocaleString("en-CA").replace(/,/g, " ")} ${unit}`}</text>
        </g>
      )))}
      {[[compassName(az + 180), frame.x + 6, "start"], [compassName(az), frame.x + frame.w - 6, "end"]].map(([t, x, anchor]) => <text key={anchor} x={x} y={frame.y + fs(16)} textAnchor={anchor} fontSize={fs(18)} fontWeight="700" fill={INK}>{t}</text>)}
      {filled.crossing.length > 0 && !printing && <text data-crossing="" x={frame.x + frame.w / 2} y={frame.y + fs(16)} textAnchor="middle" fontSize={fs(12)} fill="#8a1c12">{tr("{a} and {b} cross: not filled", { a: filled.crossing[0][0], b: filled.crossing[0][1] })}</text>}
      {data.wrongPaths && wrapText(data.wrongPaths, Math.floor(frame.w / (0.56 * fs(12)))).map((line, i) => <text key={i} x={frame.x + frame.w / 2} y={frame.y + fs(36) + i * fs(15)} textAnchor="middle" fontSize={fs(12)} fill="#8a1c12">{line}</text>)}
      {bars.map((r) => (
        <g key={r.key} data-intercept="" clipPath={`url(#${clip})`}>
          {r.paths.map((p, i) => <polyline key={`p${i}`} points={str(p)} fill="none" stroke={PAY} strokeWidth="11"><title>{`${r.hole_id}: ${r.text}`}</title></polyline>)}
          {r.highs.map((p, i) => <polyline key={i} points={str(p)} fill="none" stroke={HIGH} strokeWidth="11" />)}
        </g>
      ))}
      {wanted.filter((b) => spots.has(b.key)).map((b) => {
        const at = spots.get(b.key), form = at.two ? b.two : b, [dx, dy] = offsetOf(b.key), x = at.x + dx, y = at.y + dy;
        const [lx, ly] = at.via ? [x + form.w / 2 > b.x ? x : x + form.w, dx || dy ? Math.max(y + 6, Math.min(y + form.h - 6, b.y)) : at.lead[1]] : leadTo({ x, y, w: form.w, h: form.h }, b.x, b.y);
        return (
          <g key={b.key} data-result-box="" {...dragProps(b.key)}>
            {at.via && !dx && !dy ? <polyline points={str([at.lead, ...at.via, [b.x, b.y]])} fill="none" stroke={INK} strokeWidth="1" />
              : <line x1={lx} y1={ly} x2={b.x} y2={b.y} stroke={INK} strokeWidth="1" />}
            <circle cx={b.x} cy={b.y} r="2.6" fill={INK} />
            <rect x={x} y={y} width={form.w} height={form.h} fill="#ffffff" stroke={INK} strokeWidth="1" />
            <text x={x + 8} y={y + fs(15)} fontSize={fs(12)} fontWeight="700" fill={INK}>{b.id}</text>
            {form.lines.map((l, i) => <text key={i} x={x + 8} y={y + fs(31) + i * fs(15)} fontSize={fs(12)} fill={i && !((crowded || at.two) && i === 1) /* a wrapped line keeps the colour of the one it continues */ ? HIGH : "#1a2028"}>{l}</text>)}
          </g>
        );
      })}
      {pads.map((p) => <circle key={p.ids[0]} cx={p.x} cy={p.y} r={p.ids.length > 1 ? 7 : 5} fill="#6ea8e8" stroke={INK} strokeWidth="1.8"><title>{p.ids.join(", ")}</title></circle>)}
      <g data-title-block="" {...dragProps("titleblock")}>
        <rect x={bpos.x} y={bpos.y} width={blockW} height={blockH} fill="#ffffff" stroke="#9fb4cf" />
        {project?.logo && <image href={project.logo} x={bcx - boxW / 2 + 12} y={bpos.y + 4} width={boxW - 24} height={logoH - 4} preserveAspectRatio="xMidYMid meet" />}
        <g transform={`translate(0 ${logoH})`}>
        <text x={bcx} y={bpos.y + fs(19)} textAnchor="middle" fontSize={fs(15)} fontWeight="700" fill={INK}>{(project?.name || title || tr("Cross-section")).slice(0, 34)}</text>
        <text x={bcx} y={bpos.y + fs(35)} textAnchor="middle" fontSize={fs(12)} fontWeight="700" fill={INK}>{tr("Section looking {look} ({az}°)", { look: bearingText(look), az: Math.round(((look % 360) + 360) % 360) })}</text>
        {(() => {
          const x0 = bcx - barPx / 2, y = bpos.y + fs(49);
          return <g>
            {[0, 1, 2, 3].map((i) => <rect key={i} x={x0 + (i * barPx) / 4} y={y} width={barPx / 4} height={fs(5)} fill={i % 2 ? "#ffffff" : INK} stroke={INK} />)}
            <text x={x0 - fs(4)} y={y + fs(6)} textAnchor="end" fontSize={fs(10.5)} fill={INK}>0</text>
            <text x={x0 + barPx + fs(4)} y={y + fs(6)} textAnchor="start" fontSize={fs(10.5)} fill={INK}>{`${barM} ${unit}`}</text>
          </g>;
        })()}
        <text x={bcx} y={bpos.y + fs(68)} textAnchor="middle" fontSize={fs(10.5)} fill={INK}>{facts[0]}</text>
        <text x={bcx} y={bpos.y + fs(80)} textAnchor="middle" fontSize={fs(10.5)} fill={INK}>{facts.slice(1).join(" · ")}</text>
        {!under && <line x1={bpos.x + 10} y1={bpos.y + fs(87)} x2={bpos.x + boxW - 10} y2={bpos.y + fs(87)} stroke="#9fb4cf" />}
        {keys.map(([kind, label, color], i) => {
          const x = keyX + (i % 2) * colW, y = keyY + Math.floor(i / 2) * fs(15);
          return <g key={`${kind}${label}`}>{keyMark(kind, x, y, color)}<text x={x + fs(29)} y={y} fontSize={fs(10.5)} fill={INK}>{String(label).slice(0, 20)}</text></g>;
        })}
        {[best.length > 0 && tr("≤ {d} m dilution · downhole lengths", { d: +(results.dilution * unitM).toPrecision(3) }), [omitted > 0 && tr("{n} more not boxed", { n: omitted }), unnamed > 0 && (unnamed === 1 ? tr("1 hole name not written") : tr("{n} hole names not written", { n: unnamed }))].filter(Boolean).join(" · ")].filter(Boolean).map((t, i) => <text key={t} x={under ? keyX + colW : bcx} y={keyY + (rows - 1) * fs(15) + fs(14) + i * fs(12)} textAnchor="middle" fontSize={fs(10)} fill="#566273">{t}</text>)}
        {project?.dataCredit && <text x={bpos.x + blockW / 2} y={bpos.y + blockH - logoH - fs(5)} textAnchor="middle" fontSize={fs(9.5)} fill="#566273">{String(project.dataCredit).slice(0, 60)}</text>}
        </g>
      </g>
    </svg>
  );
}
