// TASKS.csv #5990 (Matt, 2026-12-28: "Test then build the surface") — what the Grade shell and Grade estimation share when their search follows a surface: which surfaces can be
// followed, what is said about the one picked, and what a model keeps of it. The distances: lib/surfaceFrame.js. A surface through the ore: lib/oreSurface.js. Pure.
import { heightSurfaces } from "./estimationHeights.js";
import { heightsPrint } from "./heightsPrint.js";
import { structureClass } from "./mapStructures.js";
import { oreRuns } from "./oreSurface.js";
import { ACROSS, surfaceFrame } from "./surfaceFrame.js";
import { alongReach } from "./viewer/alongReach.js";

// said when: over 5 % of the ore lies farther from the surface than two thirds of the way to the next holes (a second lode: 0 of 240 made-up lodes with one, 30 of 40 with two); a hole's
// ore misses what its neighbours say by over 0.4 of its own length (there it was no better than the samples' plane: set on 52 made-up bends, checked on 16 others)
export const FAR_SHARE = 0.05, BENDS_FAST = 0.4, STRUCT_DEG = 15, STRUCT_MIN = 5, SECOND_SHARE = 0.25;
const NOT_A_SHEET = new Set(["mineralization_envelope", "alteration_envelope", "geophysical_shell"]); // a shell left open is no surface to follow

export const alongSurfaces = (surfaces) => heightSurfaces(surfaces).filter((s) => !NOT_A_SHEET.has(s.type));
export const alongGeometry = (s, searchM = 0, acrossM = 0) => ({ vertices: Float64Array.from(s.vertices), indices: Uint32Array.from(s.indices), across: searchM > 0 && acrossM > 0 ? Math.max(1, searchM / acrossM) : ACROSS, ...(s.params?.missM?.[0] != null && s.params.runM > 0 ? { bendM: s.params.missM[0] / s.params.runM, runM: s.params.runM } : {}) }); // acrossM: typed; none: the search over ACROSS // what the engine takes as opts.surface

// A second lode beside the one a made surface goes through: said where the ore is not "far", when over a quarter of the holes have a second run of ore off the surface and at least two of the
// four nearest holes have one on the same side, about as far out. Set on 1,026 made-up drillings, checked on 1,710 others, with up to 3 % stray ore in the wall rock: where "far" is silent it
// speaks for 1 of 900 with one lode and for 84 of 91 with two parallel ones. A lode that splits off for part of the length mostly stays unsaid here ("far" says two thirds of those).
function secondLode(points, grade, frame, runM) {
  const gap = Math.max(6, runM), H = oreRuns(points, grade).map(({ runs }) => { const most = runs.reduce((m, r) => Math.max(m, r.gt), 0), S = runs.filter((r) => r.gt >= 0.25 * most).map((r) => ({ r, off: frame.offset(...r.mid) })); return { at: frame(...runs[0].mid), out: S.filter((s) => Math.abs(s.off) - s.r.len / 2 > gap).map((s) => s.off) }; });
  if (H.filter((h) => h.out.length).length <= SECOND_SHARE * H.length) return null;
  const n = H.filter((h) => { if (!h.out.length) return false; const near = H.filter((o) => o !== h).map((o) => [(o.at[0] - h.at[0]) ** 2 + (o.at[1] - h.at[1]) ** 2, o]).sort((a, b) => a[0] - b[0]).slice(0, 4); return h.out.some((x) => near.filter(([, o]) => o.out.some((y) => x * y > 0 && Math.abs(x - y) <= Math.max(5, 0.25 * Math.abs(x)))).length >= 2); }).length;
  return n > SECOND_SHARE * H.length ? { is: "second", n, total: H.length } : null;
}
// GeoStrix drew this surface through the ore of these samples: what the hole-out check needs to make it again without a hole. grade null: drawn through another element's ore.
// null: a surface from elsewhere
export const madeSurface = (s, el, unit) => (s?.params?.tool === "surface through the ore" ? { grade: s.params.element === el && s.params.unit === unit ? s.params.cutoff : null } : null);

// surface: { vertices, indices, across, bendM (how far its ore misses its neighbours, of its own length) and runM (that length), if it was made through the ore }; points: the placed composites, real metres;
// structures: the project's structure rows { hole_id, depth, value, dip, azimuth } -> { warnings: [{ is: "far", p, m } | { is: "second", n, total } | { is: "bends" } | { is: "structures", d, n, total }],
// spacingM: the usual distance along it from a hole in ore to the next ones }
export function alongChecks(surface, points, grade, { structures = [], codeClasses = null } = {}) {
  const at = points.filter((p) => p.value >= grade), frame = surfaceFrame(surface, surface), out = [];
  if (!frame || !at.length) return { warnings: out, spacingM: 0 };
  const spacingM = alongReach(points, grade, surface)?.spacingM || 0, m = (2 / 3) * spacingM;
  if (m > 0) { const n = at.reduce((s, p) => s + (Math.abs(frame.offset(p.x, p.y, p.z)) > m ? 1 : 0), 0); if (n > FAR_SHARE * at.length) out.push({ is: "far", p: Math.round((100 * n) / at.length), m: Math.round(m) }); }
  if (!out.length && surface.runM > 0) { const two = secondLode(points, grade, frame, surface.runM); if (two) out.push(two); }
  if (surface.bendM > BENDS_FAST) out.push({ is: "bends" });
  // the veins and contacts measured in the ore, against the surface beside them
  const by = new Map(); for (const p of at) (by.get(p.hole_id) || by.set(p.hole_id, []).get(p.hole_id)).push(p);
  let n = 0, total = 0; const D = Math.PI / 180, e = 0.5;
  for (const s of structures) {
    const dip = Number(s.dip), az = Number(s.azimuth), md = Number(s.depth); if (s.dip == null || s.azimuth == null || ![dip, az, md].every(Number.isFinite) || !["vein", "contact"].includes(structureClass(s.value, codeClasses))) continue;
    const p = by.get(s.hole_id)?.find((q) => md >= q.from && md <= q.to); if (!p) continue;
    const g = [frame.offset(p.x + e, p.y, p.z) - frame.offset(p.x - e, p.y, p.z), frame.offset(p.x, p.y + e, p.z) - frame.offset(p.x, p.y - e, p.z), frame.offset(p.x, p.y, p.z + e) - frame.offset(p.x, p.y, p.z - e)], l = Math.hypot(...g); if (!(l > 0)) continue;
    total++; if (Math.abs(Math.sin(dip * D) * Math.sin(az * D) * g[0] + Math.sin(dip * D) * Math.cos(az * D) * g[1] + Math.cos(dip * D) * g[2]) / l < Math.cos(STRUCT_DEG * D)) n++;
  }
  if (total >= STRUCT_MIN && n * 2 > total) out.push({ is: "structures", d: STRUCT_DEG, n, total });
  return { warnings: out, spacingM };
}

// what a model keeps (params.searchAlong): the surface, and a print that tells a later one from it. searchM: the search along it
export const alongRecord = (s, searchM, across = ACROSS) => ({ id: s.id, name: s.name, points: s.vertices.length / 3, print: heightsPrint(`surface:${s.id}`, { surfaces: [s] }), alongM: +searchM.toFixed(1), acrossM: +(searchM / across).toFixed(1) });
// rec: that record -> null (as it was) | "changed" | "gone"
export function alongStale(rec, surfaces) {
  if (!rec?.id) return null;
  const s = (surfaces || []).find((x) => x.id === rec.id);
  return !s ? "gone" : heightsPrint(`surface:${s.id}`, { surfaces: [s] }) === rec.print ? null : "changed";
}
