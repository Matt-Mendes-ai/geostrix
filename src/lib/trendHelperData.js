// TASKS.csv #3910 (redesign P8) — what the project holds, in the shape lib/trendCandidates.js reads: core picks (a pick's azimuth is its dip
// direction), outcrop readings, modelled surfaces (every n-th vertex), each unit's logged tops, one element's samples at or above the cut-off, every
// sample of the area (the drilling) and the contacts of the polygon map layers. Each source on its own, so one that fails leaves the others.
import { extractMapContacts } from "./mapLayers.js";
import { projectSymbolChoices, symbolForReading } from "./structureSymbols.js";
import { t as tr } from "./i18n.js";

const MAX_SURFACE_PTS = 5000; // a modelled mesh can hold 100,000 vertices: every n-th is enough for its plane
const thin = (pts) => { const P = pts || []; if (P.length <= MAX_SURFACE_PTS) return P; const k = Math.ceil(P.length / MAX_SURFACE_PTS), out = []; for (let i = 0; i < P.length; i += k) out.push(P[i]); return out; };
export function gatherTrendData({ structurePicks, surfaceStructures, surfaces, surfacePoints, units, unitTopPoints, unitIsBase /* #4209 */, gradeElement, samplePoints, drillingPoints, mapLayers, origin = null, symbolByType = null }) {
  const safe = (f, d) => { try { return f() ?? d; } catch { return d; } };
  // TASKS.csv #5675 — one frame for all: east, north, up from origin, the 3D view's { x, y, z }. What is placed on the holes' traces (unitTopPoints,
  // samplePoints, drillingPoints) comes in it and is left as it is (the grade's areas are cut on a grid from its zero: shifted samples gave another trend);
  // the outcrops, the surfaces and the map's contacts come in map coordinates and are shifted here
  const o = origin || { x: 0, y: 0, z: 0 };
  const from = (v, zero) => (Number.isFinite(v) ? v - zero : null); // null - n is a number: a reading with no place has none
  // TASKS.csv #5674 — the store keeps SETS of readings ({ id, name, rows }), never a flat list. A line's dip is its plunge: lineations and fold hinges, by the
  // symbol they are drawn with, are no planes. A type the importer has no class for keeps its own name: 'other' would average unlike things.
  // TASKS.csv #5733 — a flat reading (dip 0, no direction) stays: its pole is upright, and without it a field of flat beds read as its few tilted ones
  const symbols = projectSymbolChoices(surfaceStructures, symbolByType);
  const outcrops = (surfaceStructures || []).flatMap((s) => (s?.rows || []).map((r) => ({ r, set: s.name || s.id /* #5737 */ }))).filter(({ r }) => symbolForReading(r, symbols).symbol.kind !== "linear");
  const structures = [
    ...(structurePicks || []).map((p) => ({ kind: String(p.value ?? "?"), dip: p.dip, dipDir: p.azimuth })),
    ...outcrops.map(({ r, set }) => ({ kind: tr("{kind} (outcrop)", { kind: (r.cls === "other" && r.type) || r.cls || r.type || "?" }), dip: r.dip, dipDir: r.dipDir, x: from(r.x, o.x), y: from(r.y, o.y), set })),
  ];
  const g = gradeElement ? safe(() => samplePoints?.(gradeElement), null) : null;
  const maps = safe(() => (mapLayers || []).filter((l) => (l.geomType || "polygon") === "polygon" && l.styleField).map((l) => extractMapContacts(l, l.styleField)), []);
  return {
    structures,
    surfaces: safe(() => (surfaces || []).map((s) => ({ id: s.id, name: s.name, from: s.from ?? null, closed: !!s.closed /* #4209 */, pts: thin(surfacePoints?.(s.id)).map((p) => ({ x: p.x - o.x, y: p.y - o.y, z: p.z - o.z })) })), []),
    units: safe(() => (units || []).map((code) => ({ code, pts: unitTopPoints?.(code) || [], base: !!safe(() => unitIsBase?.(code), false) /* #4209 */ })), []),
    grade: g?.pts?.length ? { element: gradeElement, cutoff: g.cutoff, unit: g.unit, pts: g.pts } : null,
    drillingPts: safe(() => drillingPoints?.() || [], []),
    mapTooLarge: maps.some((m) => m.tooLarge), // #5924
    mapContacts: safe(() => maps.flatMap((m) => m.contacts.map((c) => ({ ...c, lines: c.lines.map((line) => line.map(([x, y]) => [x - o.x, y - o.y])) }))), []),
  };
}
