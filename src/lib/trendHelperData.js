// TASKS.csv #3910 (redesign P8) — what the project holds, in the shape lib/trendCandidates.js reads: core picks (a pick's azimuth is its dip
// direction), outcrop readings, modelled surfaces (every n-th vertex), each unit's logged tops, one element's samples at or above the cut-off, every
// sample of the area (the drilling) and the contacts of the polygon map layers. Each source on its own, so one that fails leaves the others.
import { extractMapContacts } from "./mapLayers.js";
import { projectSymbolChoices, symbolForReading } from "./structureSymbols.js";
import { t as tr } from "./i18n.js";

const MAX_SURFACE_PTS = 5000; // a modelled mesh can hold 100,000 vertices: every n-th is enough for its plane
const thin = (pts) => { const P = pts || []; if (P.length <= MAX_SURFACE_PTS) return P; const k = Math.ceil(P.length / MAX_SURFACE_PTS), out = []; for (let i = 0; i < P.length; i += k) out.push(P[i]); return out; };
export function gatherTrendData({ structurePicks, surfaceStructures, surfaces, surfacePoints, units, unitTopPoints, unitIsBase /* #4209 */, gradeElement, samplePoints, drillingPoints, mapLayers, symbolByType = null }) {
  const safe = (f, d) => { try { return f() ?? d; } catch { return d; } };
  // TASKS.csv #5674 — the store keeps SETS of readings ({ id, name, rows }), never a flat list. A line's dip is its plunge: lineations and fold hinges, by the
  // symbol they are drawn with, are no planes. A type the importer has no class for keeps its own name: 'other' would average unlike things
  const symbols = projectSymbolChoices(surfaceStructures, symbolByType);
  const outcrops = (surfaceStructures || []).flatMap((s) => s?.rows || []).filter((r) => !r.horizontal && symbolForReading(r, symbols).symbol.kind !== "linear");
  const structures = [
    ...(structurePicks || []).map((p) => ({ kind: String(p.value ?? "?"), dip: p.dip, dipDir: p.azimuth })),
    ...outcrops.map((r) => ({ kind: tr("{kind} (outcrop)", { kind: (r.cls === "other" && r.type) || r.cls || r.type || "?" }), dip: r.dip, dipDir: r.dipDir, x: r.x, y: r.y })),
  ];
  const g = gradeElement ? safe(() => samplePoints?.(gradeElement), null) : null;
  return {
    structures,
    surfaces: safe(() => (surfaces || []).map((s) => ({ id: s.id, name: s.name, from: s.from ?? null, closed: !!s.closed /* #4209 */, pts: thin(surfacePoints?.(s.id)) })), []),
    units: safe(() => (units || []).map((code) => ({ code, pts: unitTopPoints?.(code) || [], base: !!safe(() => unitIsBase?.(code), false) /* #4209 */ })), []),
    grade: g?.pts?.length ? { element: gradeElement, cutoff: g.cutoff, unit: g.unit, pts: g.pts } : null,
    drillingPts: safe(() => drillingPoints?.() || [], []),
    mapContacts: safe(() => (mapLayers || []).filter((l) => (l.geomType || "polygon") === "polygon" && l.styleField).flatMap((l) => extractMapContacts(l, l.styleField).contacts), []),
  };
}
