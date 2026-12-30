// TASKS.csv #6091 (Matt, 2026-12-30: "Build as drawn") — what the project report is made from, for its window, its Layout pages and the check whether those pages are still right. One source, so a page
// can never be told out of date by figures it does not print. Loaded with the report window, or with Layout's panel of a report table; never at startup.
import { originContext, originText } from "./PlannedHoleWhy.jsx";
import { reportModels, inversionCount } from "../lib/projectReportModels.js";
import { originOfHole, originStates, stampMatters } from "../lib/plannedOrigin.js";
import { reportTables, dayText, longDay } from "../lib/projectReportText.js";
import { reportAgain, reportsOn } from "../lib/reportSheet.js";
import { measureTableText } from "../lib/collarTable.js";
import { layoutFontStack } from "../lib/layoutFonts.js";
import { projectCredits } from "../lib/credits.js";
import { collarGridName } from "../lib/gridName.js";
import { sheetText } from "../lib/sheetText.js";
import { assayStamps } from "../lib/assayStamp.js";
import { t as tr } from "../lib/i18n.js";

export const heading = () => tr("Project report"); // the window's name, and what its tables say they are a copy of

// stamp: useAssayStamp's (null: not known yet). unsure: nothing may say or be sent as "current" before it is known (#6087)
export function reportFacts({ project, collars, generatedSurfaces, voxelModels, plannedHoles }, stamp) {
  const ctx = originContext({ project, generatedSurfaces, voxelModels, plannedHoles }, stamp), { models, earlier } = reportModels({ generatedSurfaces, voxelModels, stamp });
  const unsure = stamp == null && (models.some((m) => m.stale == null) || ctx.holes.some((h) => stampMatters(h, originOfHole(h, ctx.programs), ctx.models)));
  const holes = () => ctx.holes.map((hole) => { const origin = originOfHole(hole, ctx.programs); return { hole, origin, kind: origin?.kind, states: originStates(hole, origin, ctx.models, stamp), text: originText(hole, ctx) }; });
  return { project, collars, ctx, models, earlier, inversions: inversionCount(voxelModels), unsure, holes };
}

// the record a report page keeps of what it was made from: a short code of the values, never of printed words (another language would change those). In it: each model's id, run, state of its assays
// and figures; each planned hole's id, name, place, direction, target, state and reason; the coordinate system. Not in it: names of layers and models, colours, what is visible, the date of the report
const RECORD = 1; // raise it when what goes in changes: a page with another number is not called out of date
const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
export function reportBasis(facts) {
  const p = facts.project || {}, byId = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0), xyz = (o) => (o ? [num(o.x), num(o.y), num(o.z)] : null);
  const models = facts.models.map((m) => [String(m.id), m.date, m.edited, m.stale, m.made, m.checks, m.facts || null, m.limit]).sort(byId);
  const holes = facts.holes().map(({ hole: h, states }) => [String(h.id), h.name, xyz(h), num(h.azimuth), num(h.dip), num(h.length), xyz(h.target), states, (h.reason || "").trim(), h.zSource || ""]).sort(byId);
  const text = JSON.stringify([models, holes, p.crsSet === false ? [p.localGrid?.name || collarGridName(facts.collars) || ""] : [p.epsg ?? null]]);
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
  return `${RECORD}:${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}`;
}

// the tables and the page's own lines, today
export function reportNow(facts, now = Date.now()) {
  const { project, collars, models, inversions } = facts, page = (n, of) => sheetText("Page {n} of {of}", { n, of }), name = String(project?.title || project?.name || "").trim();
  return {
    tables: reportTables({ models, holes: facts.holes(), project, collars }), from: heading(), basis: reportBasis(facts), measure: measureOf(),
    line: (n, of) => [sheetText("Models and planned holes, {date}. Not a resource estimate: no volumes, tonnes or mean grades.", { date: longDay(now) }), inversions > 0 && sheetText("Geophysical inversions not listed: {n}.", { n: inversions }), of > 1 && `${page(n, of)}.`].filter(Boolean).join(" "),
    head: (n, of) => [name, dayText(now), page(n, of), sheetText("Not a resource estimate")].filter(Boolean).join(" · "),
  };
}
export const measureOf = (font) => measureTableText(layoutFontStack(font));
export const creditOf = (store) => projectCredits(store.terrain, store.rasters, store.project?.dataCredit);

// the reports on these pages that are out of date: made from other values than today's. One without a record, or with another version's, is not called that
export const outdated = (pages, basis) => reportsOn(pages).filter((r) => r.basis && r.basis !== basis && r.basis.split(":")[0] === String(RECORD));
export async function outdatedNow(store, pages) {
  if (!reportsOn(pages).some((r) => r.basis)) return null;
  const facts = reportFacts(store, await assayStamps.whole(store.assays)), runs = outdated(pages, reportBasis(facts)).map((r) => r.run);
  return runs.length ? { facts, runs } : null;
}
// put today's report into the pages of these: one change to the pages, so one Ctrl+Z brings the old report back
export function makeAgain(store, facts, runs) {
  const now = reportNow(facts), credit = creditOf(store), stamp = Date.now();
  store.changeLayoutPages((pages) => runs.reduce((at, run, i) => { const r = reportAgain(at.pages, run, { ...now, credit, measureOf, stamp: stamp + i }); return r ? { pages: r.pages, show: at.show || r.first } : at; }, { pages, show: null }));
}
