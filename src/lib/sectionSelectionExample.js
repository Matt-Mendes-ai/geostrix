// TASKS.csv #5208 (GeoStrix figure standard, Matt 2026-12-15) — the worked example behind the manual's section-selection figures, as DATA, so a
// reader can reproduce every number in the caption. Synthetic: a local grid in metres (E, N), no real place, no real hole.
//
// EXAMPLE is the main figure: one section line and seven holes, three of them vertical and inside, one drilled across the buffer from outside
// it, three outside. Which holes are in is decided by the section window's own test (sectionPayload.js buildSectionPayload): a hole is on the section
// when a piece of its trace crosses the buffer (corridorRuns, the buffer a band along the section SEGMENT with round ends, #4726).
//
// SIMPLIFIED is the companion: six vertical holes and the plain rule "distance from the collar to the straight centreline is within the buffer".
// A vertical hole has one plan position, so the plain rule and the engine agree on it (the test checks that); the plain rule does NOT decide
// whether a deviated trace enters a section, and the manual says so (the figure standard, rule 7).
import { sectionFromCentre } from "./sectionDefs.js";
import { corridorRuns, distToSegment, signedOffset } from "./sectionCorridor.js";

const vertical = (id, e, n, depth = 200) => ({ id, trace: [{ md: 0, x: e, y: n }, { md: depth, x: e, y: n }] });

export const EXAMPLE = Object.freeze({
  centre: { e: 500, n: 500 }, azimuth: 90, length: 200, buffer: 25, // the section runs A (west) to B (east); + offset is to the left of A to B, the north side
  holes: [
    vertical("H1", 440, 510), // 10 m left of the line, along it
    vertical("H2", 480, 480), // 20 m right
    vertical("H3", 520, 530), // 30 m left: 5 m outside
    vertical("H4", 570, 440), // 60 m right
    // collared 60 m left of the line and drilled south across it at 0.25 m of northing per metre of hole: the collar is outside, the trace is in the buffer from 140 m to 340 m
    { id: "H5", trace: [{ md: 0, x: 540, y: 560 }, { md: 120, x: 540, y: 530 }, { md: 240, x: 540, y: 500 }, { md: 360, x: 540, y: 470 }] },
    vertical("H6", 640, 505), // 5 m left of the line but 40 m past B: the buffer ends 25 m past B
    vertical("H7", 590, 515), // 15 m left, 10 m before B: inside
  ],
});

export const SIMPLIFIED = Object.freeze({
  centre: { e: 300, n: 300 }, azimuth: 0, length: 120, buffer: 20, // a north-south line
  holes: [vertical("V1", 310, 270), vertical("V2", 285, 300), vertical("V3", 330, 330), vertical("V4", 270, 345), vertical("V5", 305, 250), vertical("V6", 322, 355)].map((h) => ({ ...h, trace: h.trace.slice(0, 1) })),
});

// the section line's ends, as the app makes them
export function sectionOf(ex) {
  const s = sectionFromCentre({ e: ex.centre.e, n: ex.centre.n, azimuth: ex.azimuth, length: ex.length });
  return { a: { x: s.ax, y: s.ay }, b: { x: s.bx, y: s.by }, azimuth: s.azimuth };
}

// the engine's answer for each hole: in or out, the depth runs inside the buffer, the collar's signed offset from the line
export function selection(ex) {
  const { a, b } = sectionOf(ex);
  return ex.holes.map((h) => {
    const c = h.trace[0], cr = corridorRuns(h.trace, a, b, ex.buffer);
    return { id: h.id, collar: { x: c.x, y: c.y }, offset: +signedOffset(c.x, c.y, a, b).toFixed(2), distance: +distToSegment(c.x, c.y, a.x, a.y, b.x, b.y).toFixed(2), runs: cr.runs, inside: cr.runs.length > 0, collarInside: distToSegment(c.x, c.y, a.x, a.y, b.x, b.y) <= ex.buffer };
  });
}

// the plain rule of the simplified example: the perpendicular distance from the collar to the infinite centreline is within the buffer
export function simplifiedSelection(ex) {
  const { a, b } = sectionOf(ex);
  return ex.holes.map((h) => { const c = h.trace[0], offset = +signedOffset(c.x, c.y, a, b).toFixed(2); return { id: h.id, collar: { x: c.x, y: c.y }, offset, inside: Math.abs(offset) <= ex.buffer }; });
}

// the plan position at measured depth `md` along a trace (straight between its points): where a run of the hole inside the buffer starts and ends on the drawing
export function planPoint(trace, md) {
  for (let i = 1; i < trace.length; i++) {
    const p = trace[i - 1], q = trace[i];
    if (md <= q.md || i === trace.length - 1) { const t = q.md === p.md ? 0 : Math.min(1, Math.max(0, (md - p.md) / (q.md - p.md))); return { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }; }
  }
  return { x: trace[0].x, y: trace[0].y };
}

// the table that goes with the figure, every number from the engine's answer (so the caption, the table and the drawing cannot disagree):
// hole, collar E, collar N, signed offset of the collar from the line (+ = left of A to B), the depth range inside the buffer (m down the hole) or null, on the section
export function selectionTable(ex) {
  return selection(ex).map((s) => ({ id: s.id, e: s.collar.x, n: s.collar.y, offset: s.offset, runs: s.runs.map(([f, t]) => [Math.round(f), Math.round(t)]), inside: s.inside }));
}

// TASKS.csv #5227 — the same holes as one collar table a reader can type and import (a straight hole's azimuth and dip from its ends)
export const ROUTE_ELEVATION = 1000;
export function routeCollars(ex) {
  return ex.holes.map((h) => {
    const p = h.trace[0], q = h.trace[h.trace.length - 1], run = Math.hypot(q.x - p.x, q.y - p.y), depth = q.md - p.md;
    const azimuth = run ? +(((Math.atan2(q.x - p.x, q.y - p.y) * 180) / Math.PI + 360) % 360).toFixed(1) : 0;
    const dip = run ? +(-(Math.acos(run / depth) * 180) / Math.PI).toFixed(1) : -90;
    return { hole_id: h.id, easting: p.x, northing: p.y, elevation: ROUTE_ELEVATION, depth, azimuth, dip };
  });
}
