// TASKS.csv #4070 — the 3D Modelling panes as steps; the Grade shell and the Strat. stack first (Matt's layout C, "steps, like the Guide", 2026-11-24): the numbers each step shows, kept pure so they
// are tested apart from the pane (test/stepPane4070.test.mjs).
import { arrMax } from "./arrayStats.js"; // #371 — no spread into Math.max
//   1 Element  — the elements with a lab value, most samples first, with their counts
//   2 Cut-off  — quick values from the samples (P75, P90 the suggested one, P95) and the share of samples at or above a cut-off
//   3 Shape    — one choice over two settings the run already reads (shellMode, shellPlaneSearch)
//   4 Result   — the run's own record (params) in numbers: composites inside, the share beyond the drilling, the surface's data support

// rows: assay rows { values: { [symbol]: number } }; symbols: the elements to count -> [{ symbol, n }], most samples first (ties keep the given order)
// lead (TASKS.csv #4232 (1)): the project's lead commodity, first whatever its count (the Kendal buttons were 'Au, Ag, Al, As, B', every element on 1,220)
export function elementCounts(rows, symbols, lead = null) {
  const n = new Map((symbols || []).map((s) => [s, 0]));
  for (const r of rows || []) for (const s of n.keys()) if (Number.isFinite(r?.values?.[s])) n.set(s, n.get(s) + 1);
  return [...n].map(([symbol, k], i) => ({ symbol, n: k, i })).sort((a, b) => (b.symbol === lead) - (a.symbol === lead) || b.n - a.n || a.i - b.i).map(({ symbol, n: k }) => ({ symbol, n: k }));
}

// the positive values, sorted -> { p75, p90, p95 } at 3 significant figures (P90: the same rank the pane's proposal uses), null when there are none
export function quickCutoffs(sorted) {
  const v = (sorted || []).filter((x) => Number.isFinite(x) && x > 0);
  if (!v.length) return null;
  const at = (q) => +v[Math.floor(q * (v.length - 1))].toPrecision(3);
  return { p75: at(0.75), p90: at(0.9), p95: at(0.95) };
}

// the share (0..1) of the values at or above the cut-off; null without values or a cut-off
export function shareAbove(values, cutoff) {
  const v = (values || []).filter(Number.isFinite);
  if (!v.length || !Number.isFinite(cutoff)) return null;
  return v.filter((x) => x >= cutoff).length / v.length;
}

// step 3: the shape the two settings give, and the settings a shape sets. Tight along the composites' plane is the default (Matt, 2026-11-20; #3655):
// "trend". "auto" (per drilled area, #3673) is not one of the three; it stays in Fine-tune's Shell list and reads back as "auto".
export const SHELL_SHAPES = ["tight", "smooth", "trend"];
export function shapeOf(shellMode, planeSearch) {
  if (shellMode === "envelope") return "smooth";
  if (shellMode === "tight") return planeSearch ? "trend" : "tight";
  return "auto";
}
export function shapeSettings(shape) {
  if (shape === "smooth") return { shellMode: "envelope" };
  if (shape === "tight") return { shellMode: "tight", planeSearch: false };
  if (shape === "trend") return { shellMode: "tight", planeSearch: true };
  return { shellMode: "auto" };
}

// TASKS.csv #4257 (Main, after #4204 / #4205) — a shell closed artificially at the search radius whose wall holds over WALL_WITHHOLD of its vertices or its area: its
// volume is mostly the search radius's, not the grades', so no figure is printed (the guided card and the pane's Result). Below that share it is printed.
export const WALL_WITHHOLD = 0.2; // Main: a fifth, so a shell near a quarter is clearly withheld
export const wallShareOf = (surface) => Math.max(Number(surface?.params?.wallShare) || 0, Number(surface?.params?.wallAreaShare) || 0);
// TASKS.csv #5720 — why a surface's volume is withheld: "far" (mostly far from the logs) | "samples" (misses its own) | "one" (one logged hole, no spacing) | "wall"
// (closed at the search radius) | null. A run writes the first three on its record; one rule here for every place that shows, lists or exports a volume.
export const withheldWhy = (surface) => (surface?.params?.volumeWithheld ? surface.params.volumeWithheldWhy || "samples"
  : surface?.closure === "artificial" && wallShareOf(surface) > WALL_WITHHOLD ? "wall" : null);
export const volumeWithheld = (surface) => withheldWhy(surface) !== null;
// for the record of a solid made from these surfaces: a volume withheld for one of them is withheld for it too
export function inheritWithheld(...surfaces) {
  const s = surfaces.find((x) => withheldWhy(x));
  if (!s) return {};
  const why = withheldWhy(s), d = s.params.farFromLogs?.beyondM ?? s.params.volumeWithheldBeyondM;
  return { volumeWithheld: true, volumeWithheldWhy: why, volumeWithheldFrom: s.params.volumeWithheldFrom || s.name, ...(why === "far" && d > 0 ? { volumeWithheldBeyondM: d } : {}) };
}

// TASKS.csv #5521 — a shell that holds under half of its own composites: its volume is no measure of the grade (131,000 m3 of a 1.57 Mm3 lens was printed)
export const shellMisses = (surface) => { const c = surface?.params?.compositesInShell; return !!(c && c.above && c.inside * 2 < c.above); };

// the shell's volume to 3 figures; from a million m³ in Mm³ (#5853: "1,600,000 m³" broke over two lines beside the composites)
export const shellVolumeText = (m3) => (m3 >= 1e6 ? `${Number((m3 / 1e6).toPrecision(3)).toLocaleString()} Mm³` : `${Number(m3.toPrecision(3)).toLocaleString()} m³`);

// step 4: the numbers of one shell from its record. surface: { params: { compositesInShell, beyondDrilling, ... }, surfaceSupportCounts }; volume: { volumeM3,
// watertight } or null. -> { inside, above, insideLow, beyond, beyondLevel, interpolated, volumeM3, open, okCounts } (okCounts: #4112, a kriged shell)
export function shellResult(surface, volume) {
  const p = surface?.params || {};
  const cs = p.compositesInShell || null;
  const sc = surface?.surfaceSupportCounts || p.surfaceSupportCounts || null;
  const total = sc ? Object.values(sc).reduce((t, x) => t + (Number(x) || 0), 0) : 0;
  const beyond = Number.isFinite(p.beyondDrilling?.share) ? p.beyondDrilling.share : null;
  return {
    inside: cs ? cs.inside : null, above: cs ? cs.above : null, insideLow: shellMisses(surface), finer: p.thinCells || null, // finer: #5521, the cells its thickness asks for
    beyond, beyondLevel: beyond == null ? null : beyond >= 0.5 ? "high" : beyond >= 0.05 ? "some" : "low", // the run's own thresholds (#2757: a notice from 5 %, an error from 50 %)
    interpolated: total ? (Number(sc.interpolated) || 0) / total : null,
    volumeM3: volume && volume.watertight && Number.isFinite(volume.volumeM3) && !volumeWithheld(surface) ? volume.volumeM3 : null, open: !!volume && !volume.watertight,
    partly: surface?.closure === "artificial" && !volumeWithheld(surface) && !!volume?.watertight, // #5540 — a figure that rests on the radius says so, as the card does
    withheld: volumeWithheld(surface), wallShare: p.wallShare != null || p.wallAreaShare != null ? wallShareOf(surface) : null, // #4257
    okCounts: p.okCounts || null,
    // TASKS.csv #4217 (Kendal review) — what the volume hangs on, from the run's own record (params.alongHoles, #3785 / #3876): the share held by one hole, and
    // the shell's runs down the holes against the runs at the cut-off (a shell much thicker than its runs: the cells, not the cut-off)
    oneHole: Number.isFinite(p.alongHoles?.oneHoleVolumeShare) ? p.alongHoles.oneHoleVolumeShare : null,
    runsIn: Number.isFinite(p.alongHoles?.insideRunMedianM) ? p.alongHoles.insideRunMedianM : null, runsAt: Number.isFinite(p.alongHoles?.atCutoffRunMedianM) ? p.alongHoles.atCutoffRunMedianM : null,
    thick: Number.isFinite(p.alongHoles?.insideRunMedianM) && Number.isFinite(p.alongHoles?.atCutoffRunMedianM) && p.alongHoles.insideRunMedianM >= 3 * p.alongHoles.atCutoffRunMedianM,
  };
}

// TASKS.csv #5779 — the logged holes and intervals a unit is modelled from. rows: Lithology; codes: its logged values (null: every row); shown: { [hole]: false }
export function unitCount(rows, codes = null, shown = null) {
  const holes = new Set(); let intervals = 0;
  for (const r of rows || []) if ((!codes || codes.includes(r.value)) && shown?.[r.hole_id] !== false) { holes.add(r.hole_id); intervals++; }
  return { holes: holes.size, intervals };
}

// the Result step of the surface tools (Strat. stack, Implicit surface, Structural modelling): the surfaces of the newest run (they share params.runId, #1101) in
// numbers. surfaces: the generated surfaces, oldest first; only: which surface a run is looked up by (default: any) -> { runId, n, names, typicalMissM (the median of
// the surfaces' typical misses), worstMissM, left, of } | null
export function runResult(surfaces, only = () => true) {
  const list = surfaces || [];
  const last = [...list].reverse().find((s) => s?.params?.runId && only(s));
  if (!last) return null;
  const run = list.filter((s) => s?.params?.runId === last.params.runId);
  const fits = run.map((s) => s.params.contactFit).filter(Boolean);
  const typ = fits.map((f) => f.typicalMissM).filter(Number.isFinite).sort((a, b) => a - b);
  const worst = fits.map((f) => f.worstMissM).filter(Number.isFinite);
  const left = run.reduce((t, s) => t + (s.params.contactsWithoutSurface?.left || 0), 0);
  const of = run.reduce((t, s) => t + (s.params.contactsWithoutSurface?.of || s.params.contactFit?.points || 0), 0);
  return { runId: last.params.runId, n: run.length, names: run.map((s) => s.name), typicalMissM: typ.length ? typ[Math.floor((typ.length - 1) / 2)] : null,
    worstMissM: worst.length ? arrMax(worst) : null, left, of };
}
// the Strat. stack's own: a run is looked up by its stratigraphic contacts
export const stackResult = (surfaces) => runResult(surfaces, (s) => s.type === "stratigraphic_contact");
// TASKS.csv #5779 — with the result in view under Build, each pane shows its own tool's newest run, not the other's (one engine call, told apart by the name it gives)
const picksRun = (s) => /^(Structure|Fault): /.test(s.name || "");
export const structuralResult = (surfaces) => runResult(surfaces, (s) => /^Structure: /.test(s.name || ""));
export const implicitResult = (surfaces) => runResult(surfaces, (s) => String(s.params.tool || "").startsWith("implicit surface") && !picksRun(s));

// TASKS.csv #5586 — how far a vein's walls stand from the contacts it was built from, when that is more than its own mean true thickness (else null): the
// vein is offset by a fault, or the code is two veins. A fitted vein sits within centimetres of its contacts. params: a vein surface's record
export const veinMissM = (p) => (p?.contactResidualRmsM > 0 && p.trueThicknessMeanM > 0 && p.contactResidualRmsM > p.trueThicknessMeanM ? p.contactResidualRmsM : null);
// TASKS.csv #5585 — a vein solid's volume between the holes and past them, as built -> { between, past } | null (not recorded, or the solid was edited or cut
// since). volumeM3: the solid's volume now, where known. Holes in groups the Search does not join (fans from pads) have no such split -> { groups, joinM }
export function veinParts(p, volumeM3 = null) {
  if (p?.holeGroups > 1 && p.joinSearchM > 0) return p.manuallyEdited || p.truncatedBy?.length ? null : { groups: p.holeGroups, joinM: p.joinSearchM };
  const between = p?.volumeBetweenHolesM3, past = p?.volumePastHolesM3;
  if (!(between >= 0) || !(past >= 0) || p.manuallyEdited || p.truncatedBy?.length) return null;
  return volumeM3 != null && Math.abs(volumeM3 - between - past) > 0.01 * (between + past) ? null : { between, past };
}

// TASKS.csv #5591 — how much of a vein solid, as built, stands above the ground -> { percent, upToM } | null (little or none, not recorded, or cut since)
export const veinAbove = (p, volumeM3 = null) => (p?.aboveGroundPercent > 0 && veinParts(p, volumeM3) ? { percent: p.aboveGroundPercent, upToM: p.aboveGroundUpToM } : null);
// TASKS.csv #6054 — the waste bands inside a vein solid, as built -> { m3, holes } | null (none, or cut since)
export const veinWaste = (p, volumeM3 = null) => (p?.wasteBandHoles?.length && veinParts(p, volumeM3) ? { m3: p.wasteInsideM3, holes: p.wasteBandHoles } : null);
// TASKS.csv #5616 — an automatic Search set by 1/20 of the unit's length, at least twice the 1.5 x usual spacing: the solid runs that far past the holes ->
// { searchM, usualM } | null (not so, or the solid was edited or cut since). volumeM3: as veinParts
export const veinFarSearch = (p, volumeM3 = null) => (p?.searchUsualM > 0 && veinParts(p, volumeM3) ? { searchM: Math.round(p.searchRadiusM), usualM: p.searchUsualM } : null);

// the Vein / dyke pane's Result step: the newest vein landing (its walls and solid share one record, params.generatedAt) in numbers -> { key, target, surfaces,
// intercepts, meanM, minM, maxM, dip, dipDir, shape, source, rmsM, pinchOut } | null
export function veinResult(surfaces) {
  const v = (surfaces || []).filter((s) => String(s?.params?.tool || "").startsWith("vein/dyke"));
  if (!v.length) return null;
  const p = v[v.length - 1].params;
  return { key: p.generatedAt || null, target: p.target, surfaces: v.filter((s) => s.params.generatedAt === p.generatedAt && s.params.target === p.target).length,
    intercepts: p.intercepts, meanM: p.trueThicknessMeanM, minM: p.trueThicknessMinM, maxM: p.trueThicknessMaxM, dip: p.dip, dipDir: p.dipDir, shape: p.shape,
    source: p.attitudeSource, coreCodes: p.coreCodes || null /* #6014 */, rmsM: p.contactResidualRmsM, pinchOut: !!p.pinchOut, missM: veinMissM(p), parts: veinParts(p), patchy: !!p.patchyUnit, far: veinFarSearch(p), two: p.twoVeins, barren: p.barrenHoles || [], twice: p.holesCutTwice || [], waste: veinWaste(p), sheetOf: p.sheetOf || null /* #5985: the figures are this sheet's alone */, above: veinAbove(p), faults: p.endedOnFaults || null, line: p.tracedLine || null /* TASKS.csv #4103 — a vein surface from a traced line: no intercepts, no thickness */ };
}

// the Alteration pane's Result step: the newest halo or unit body (indicator envelope) -> { key, target, samples, altered, farShare, beyondShare, closure,
// cellM, searchM } | null (the shares: 0..1, null when the run did not measure them)
export function alterationResult(surfaces) {
  const v = (surfaces || []).filter((s) => /^(alteration halo|unit body)/.test(String(s?.params?.tool || "")));
  if (!v.length) return null;
  const p = v[v.length - 1].params;
  return { key: p.generatedAt || null, surface: v[v.length - 1], target: p.target, samples: p.samplePoints ?? null, altered: p.alteredSamplePoints ?? null,
    inside: p.samplesInside?.inside ?? null, insideOf: p.samplesInside?.of ?? null, // #4220 — the code's points the body holds (the row read altered / all)
    farShare: Number.isFinite(p.farFromLogs?.share) ? p.farFromLogs.share : null, beyondShare: Number.isFinite(p.beyondDrilling?.share) ? p.beyondDrilling.share : null,
    farM: p.farFromLogs?.beyondM ?? 50, // #5590: not recorded only with the reach limit on, where it is 50 m
    farBeforeLimit: p.shareFarBeforeLimit ?? null, // #5695
    closure: p.closure || null, cellM: p.cellSizeM ?? null, searchM: p.searchRadiusM ?? null, reachM: p.reachLimitM ?? null, reachCut: !!p.reachCut, reachCutBetween: p.reachCutBetween ?? null, // #5590; #5721
    volumeM3: Number.isFinite(p.volumeM3) && !p.volumeWithheld ? p.volumeM3 : null, withheld: p.volumeWithheld ? p.volumeWithheldWhy || "samples" : null }; // #4205 — the volume, or why there is none
}

// the Undrilled zones pane's Result step (#4070 part 3): a run's numbers -> { coveredPct, unitV, openV, zones, ignoredZones, drilled, planned } | null.
// result: the pane's run (unitCells, coveredCells, cellVolume, uncoveredCells, ignored { cells, zones }, zones [], holes { drilled, planned }): volumes in m3
export function undrilledNumbers(result) {
  if (!result || !(result.unitCells > 0)) return null;
  const cv = result.cellVolume || 0;
  return { coveredPct: (100 * result.coveredCells) / Math.max(1, result.unitCells), unitV: result.unitCells * cv, openV: Math.max(0, (result.uncoveredCells - (result.ignored?.cells || 0)) * cv),
    zones: result.zones?.length || 0, ignoredZones: result.ignored?.zones || 0, drilled: result.holes?.drilled || 0, planned: result.holes?.planned || 0 };
}
