// TASKS.csv #6001 (Matt, 2026-12-29: "as drawn") — the project report's Models: what each model was made from, its OWN checks as its run recorded them, its limit, and whether its assays changed
// since. Nothing is computed again and nothing is guessed: a figure the run did not record is not listed, and a model with no check says so. No volumes, tonnes or mean grades: the report is not a
// resource statement. Geological and grade models only: not mine-design results, undrilled zones, sensitivity runs, inversions or an estimate's by-products (support index, kriging variance).
// Pure: figures and codes here, the words in lib/projectReportText.js.
import { isStaleStamp } from "./layerStamp.js";
import { buildLineages } from "./surfaceLineage.js";
import { gradeUnitLabel } from "./geochemColumns.js";
import { fileLabel } from "./modelSource.js";

const NOT_LISTED = /^(conceptual pit shell|benched pit design|stope outlines|dump \/ stockpile|development opening|solid from design strings|undrilled zones|sensitivity)/;
const by = (tool, start) => String(tool || "").startsWith(start), fin = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const cutOf = (p) => (fin(p.cutoff) == null ? null : { v: p.cutoff, unit: gradeUnitLabel(p.element, p.unit) });
// one surface or solid -> { kind, made, checks, limit }
function surfaceFigures(s) {
  const p = s.params || {}, t = p.tool, checks = [];
  if (by(t, "imported solid") || (!t && p.sourceFile)) return { kind: "imported", made: { file: p.sourceFile || null }, checks: null, limit: null }; // the file's name only: its checks were made elsewhere
  if (by(t, "numeric grade shell")) {
    const cut = cutOf(p), c = p.compositesInShell, u = p.surfaceSupportCounts, all = u ? (u.interpolated || 0) + (u.extrapolated || 0) + (u.unsupported || 0) : 0, one = fin(p.alongHoles?.oneHoleVolumeShare);
    if (c?.above > 0) checks.push({ id: "inside", n: c.inside, of: c.above, share: c.inside / c.above, cut });
    if (all > 0) checks.push({ id: "sides", share: (u.interpolated || 0) / all });
    if (one != null) checks.push({ id: "oneHole", share: one, warn: one >= 0.05 }); // the pane's own line for "some" (GradeShellPane)
    const reach = fin(p.reachLimit?.fromCompositesAtCutoffM);
    return { kind: "tool", made: { element: p.element, cut, n: p.samplePoints, composited: p.composited !== false, lengthM: fin(p.compositeLengthM), cap: fin(p.capValue), unit: gradeUnitLabel(p.element, p.unit), method: p.method, cellM: fin(p.cellSizeM) }, checks, limit: reach == null ? null : { id: "within", m: reach, cut } };
  }
  if (by(t, "alteration halo") || by(t, "unit body")) {
    const c = p.samplesInside, reach = fin(p.reachLimitM);
    if (c?.of > 0) checks.push({ id: "code", n: c.inside, of: c.of, share: c.inside / c.of, code: p.target });
    return { kind: p.sourceLayer === "Lithology" ? "unit" : "tool", made: { layer: p.sourceLayer, code: p.target, method: p.method, cellM: fin(p.cellSizeM) }, checks, limit: reach == null ? null : { id: "stops", m: reach, code: p.target } };
  }
  const fit = fin(p.contactFit?.typicalMissM) ?? fin(p.contactResidualRmsM), loo = fin(p.midplaneLooRmsM) ?? fin(p.looRmsM);
  if (fit != null) checks.push({ id: "fit", m: fit });
  if (loo != null) checks.push({ id: "leftOut", m: loo });
  if (by(t, "vein/dyke") || by(t, "vein solid")) return { kind: "tool", made: { code: p.target, intercepts: fin(p.intercepts), cellM: fin(p.cellSizeM) }, checks, limit: null };
  return { kind: "tool", made: { points: fin(p.sourcePoints) }, checks, limit: null };
}
// TASKS.csv #6077 (Codex, v0.2.49; Matt, 2026-12-30: "Build as drawn") — what an estimate rests on, each figure from its own record; null: not recorded, and said so. The blocks between holes are
// counted from the class each block carries; the share far from samples is that of ALL blocks (params.farShare, kept since #6077), not the one at a shell's cut-off the run's own window shows.
function supportFacts(m) {
  const p = m.params || {}, cells = m.cells || [], d = p.drilledBlocks, set = p.set, borrowed = set?.primary && set.primary !== p.element && !p.ownChecks; // before #6077 a set's other elements kept the first one's checks
  let between = 0, known = 0;
  for (const c of cells) if (c.support) { known++; if (c.support === "interpolated" && c.oneSided !== true) between++; }
  return { between: known && known === cells.length ? { n: between, of: known } : null, mean: !borrowed && fin(p.estimateCheck?.departPct) != null ? { pct: p.estimateCheck.departPct } : null,
    far: fin(p.farShare?.share) != null ? { share: p.farShare.share, m: p.farShare.spacingM } : null, empty: !borrowed && d?.holes > 0 ? { n: d.holesWithNone, of: d.holes } : null,
    cap: fin(p.capValue) == null ? { none: true } : fin(p.capAudit?.pctMetalRemoved) == null ? null : { pct: p.capAudit.pctMetalRemoved } };
}
// which of them need care, strongest first: fewer than half the blocks between holes; the mean 10 % or more off the nearest neighbour's; half or more of the blocks far from samples; a hole with no
// block along it; a cap that takes 10 % or more of the metal
export const warningsOf = (f) => [["between", f.between && f.between.n < f.between.of / 2], ["mean", Math.abs(f.mean?.pct ?? 0) >= 10], ["far", f.far?.share >= 0.5], ["empty", f.empty?.n > 0], ["cap", f.cap?.pct >= 10]].filter(([, on]) => on).map(([id]) => id);
function blockFigures(m) {
  const p = m.params || {}, h = p.holeOutCheck, unit = gradeUnitLabel(p.element, p.unit), checks = [];
  if (!by(m.source, "estimate-")) return { kind: "block", made: { file: p.file || p.sourceFile || fileLabel(m.source) }, checks: m.source === "geoml" ? [] : null, limit: null }; // a file's: the file's name only
  if (fin(h?.rmse) != null) {
    const top = Math.max(h.rmse, fin(h.averageRmse) ?? 0) * 1.07 || 1, scored = { n: h.compositesScored, of: h.composites, holes: h.holesScored, ofHoles: h.holes };
    checks.push({ id: "holeOut", value: h.rmse, unit, share: h.rmse / top, scored });
    if (fin(h.averageRmse) != null) checks.push({ id: "average", value: h.averageRmse, unit, share: h.averageRmse / top });
  }
  const facts = supportFacts(m);
  return { kind: "block", made: { n: p.samplePoints, composited: p.composited !== false, lengthM: fin(p.compositeLengthM), cap: fin(p.capValue), unit, method: p.method, searchM: p.searchRadiusWasUnlimited ? null : fin(p.searchRadiusM), blockM: fin(p.cellSizeM) }, checks, facts: { ...facts, scored: checks[0]?.scored || null }, warnings: warningsOf(facts), limit: null };
}

// the surfaces that are one model: a stack's by the run they share (#1101), a vein's walls and solid by their run's own second. -> the key of the group
const groupOf = (s) => { const p = s.params || {}; return p.runId || (by(p.tool, "vein/dyke") ? `vein|${p.target}|${p.generatedAt}|${p.sheetOf?.[0] ?? ""}` : s.id); };
const colorOf = (s) => s.style?.color || (Number.isFinite(s.color) ? `#${s.color.toString(16).padStart(6, "0")}` : null); // as the Model list's square
const isStack = (s) => by(s.params?.tool, "stratigraphic stack");

// generatedSurfaces, voxelModels: the project's; stamp: assayStamp of the assays now
// -> { models: [{ id, name, names: a stack's units, tool, kind: "tool" | "unit" | "imported" | "stack" | "block", made, checks: [..] ([]: not checked; null: not GeoStrix's to check), limit, stale, stamped, grades, date, edited, color,
//      facts, warnings: an estimate's only }],
//      earlier: how many earlier runs of a model that was run again are left out }
const staleOf = (items, stamp) => { const own = items.map((x) => x.params?.assayStamp).filter(Boolean); return !own.length ? false : stamp == null ? null : own.some((s) => isStaleStamp(s, stamp)); }; // TASKS.csv #6087 — null: not known yet
export function reportModels({ generatedSurfaces = [], voxelModels = [], stamp = null } = {}) {
  const listed = generatedSurfaces.filter((s) => s && !NOT_LISTED.test(String(s.params?.tool || ""))), out = [], groups = new Map();
  for (const s of listed) { const k = groupOf(s); groups.set(k, [...(groups.get(k) || []), s]); }
  const { byId } = buildLineages(listed), runs = new Map(); let earlier = 0;
  for (const [k, g] of groups) if (g[0].params?.stack && isStack(g[0])) runs.set(g[0].params.stack, k); // a Strat. stack run again: the newest run stands last
  for (const [k, g] of groups) {
    const p = g[0].params || {}, again = (s) => { const l = byId.get(s.id); return !!l && l.index < l.lineage.length - 1; };
    if (g.every(again) || (isStack(g[0]) && p.stack && runs.get(p.stack) !== k)) { earlier++; continue; }
    const lead = g.find((s) => s.type === "vein_solid") || g[0], base = { id: lead.id, tool: p.tool || null, date: p.generatedAt || p.builtAt || null, edited: g.map((s) => s.params?.lastManualEditAt).filter(Boolean).sort().at(-1) || null, stale: staleOf(g, stamp), stamped: g.every((s) => !!s.params?.assayStamp), grades: !!p.element, color: colorOf(lead) };
    if (isStack(g[0]) || (p.runId && g.length > 1)) {
      const match = g.map((s) => s.params?.logsMatch).filter(Boolean), miss = g.map((s) => fin(s.params?.contactFit?.typicalMissM)).filter((v) => v != null).sort((a, b) => a - b), points = g.reduce((n, s) => n + (s.params?.sourcePoints || 0), 0);
      out.push({ ...base, kind: "stack", name: g[0].name, names: g.map((s) => s.name), made: { points: points || null }, limit: null, checks: [...(match.length ? [{ id: "match", match }] : []), ...(miss.length ? [{ id: "fit", m: miss[Math.floor((miss.length - 1) / 2)] }] : [])] });
    } else out.push({ ...base, name: lead.name, ...surfaceFigures(lead) });
  }
  const blocks = voxelModels.filter((m) => m && (by(m.source, "estimate-") || m.source === "geoml" || ["csv", "blockmodel-csv", "omf", "geoh5", "gocad"].includes(m.source) /* UBC and Res3DInv files hold inversions */));
  const lines = buildLineages(blocks).byId;
  for (const m of blocks) {
    const l = lines.get(m.id);
    if (l && l.index < l.lineage.length - 1) { earlier++; continue; }
    out.push({ id: m.id, name: m.name, source: m.source, tool: m.params?.tool || null, date: m.params?.generatedAt || null, edited: null, stale: staleOf([m], stamp), stamped: !!m.params?.assayStamp, grades: !!m.params?.element, color: "blocks", ...blockFigures(m) });
  }
  return { models: out, earlier };
}
// TASKS.csv #6093 — inversion results are no models of geology or grade: not listed, and how many is said. Sensitivity runs are no result of their own.
export const inversionCount = (models = []) => models.filter((m) => m && ["simpeg", "ubc", "res3dinv"].includes(m.source)).length;
