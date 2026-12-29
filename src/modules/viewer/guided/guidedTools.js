// TASKS.csv #3908 (the #3901 redesign, batch P7a) — the guided tools: each is one sentence, one question answered from the data first, and
// a "Build it for me" that runs an existing engine (the stack and implicit runs of modellingRuns.js) with settings from src/lib/auto/.
// A tool is a plain object; GuidedTool.jsx draws every one the same way. English strings are tr() keys, translated where they are drawn.
//
// ctx: { rows (the lithology log rows), intercepts() (desurveyed tops of each logged interval, lib/viewer/boundaryIntercepts.js), collars,
//        hasTerrain, describe(code), roleOf(code), isCover(code), target(code): the run's key (mcode:<code> when Modelling codes name it) }
// tool: { id, title, line, sentence, question, multi, help, expertPane,
//         feed(ctx) -> null | why it cannot (a sentence), suggest(ctx) -> { value, reason }, choices(ctx) -> [unit],
//         contacts(ctx, value) -> the contacts autoSurface sizes the model from, check(ctx, value) -> null | why it cannot,
//         notes(ctx, value) -> [sentence], run(api, value), prefill(api, value) }
import { stackOrder, suggestBody, suggestCover, coverAdvice } from "../../../lib/auto/autoUnits.js";
import { coverExplicitDef } from "../../../lib/coverExplicit.js"; // TASKS.csv #4307
import { codedRuns, collarCover, overburdenBases } from "../../../lib/modellingCodes.js"; // TASKS.csv #3997; overburdenBases: #5076
import { t as tr, fmtNum } from "../../../lib/i18n.js";
import { alongName, notForTonnes } from "../../../lib/alongText.js"; // #5990
import { autoGradeShell } from "../../../lib/auto/autoGradeShell.js";
import { autoBlockModel } from "../../../lib/auto/autoBlockModel.js";
import { gradeRunScope, gradeRunIntervals } from "../../../lib/auto/gradeRunSamples.js"; // TASKS.csv #5068, #5069, #5071
import { mergeTouchingIntervals } from "../../../lib/viewer/intervals.js"; // TASKS.csv #5075
import { computeMeshVolume } from "../../../lib/volumetrics.js";
import { limitCutText } from "../../../lib/shellWithheld.js"; // TASKS.csv #5721
import { volumeWithheld, shellMisses } from "../../../lib/paneSteps.js"; // TASKS.csv #4257
const WEAK_FACES = 50; // TASKS.csv #4204 — an open sheet of fewer faces is not a shell to report
import { faultPlan, minutesOf } from "../../../lib/auto/autoFault.js";
import { gempyRate } from "../../../lib/gempyLimits.js";
import { barrenDefault, unsampledReady } from "../../../lib/unsampledFill.js";
import { NUMERIC_CELL_DEFAULT, GRADE_SHELL_SEARCH_DEFAULT } from "../../../lib/estimationMeta.js";
import { getUnsampledChoice, setUnsampledChoice } from "../../../lib/unsampledChoices.js";
import { gradeUnitLabel } from "../../../lib/geochemColumns.js";
import { desurveyHole, pointOnTrace } from "../../../lib/desurvey.js";
import { isNotRecorded } from "../../../lib/notRecorded.js"; // TASKS.csv #3932 batch 3 — the Alteration halo's choices
import { leadCommodity } from "../../../lib/preferredElement.js"; // TASKS.csv #4179 — the pure rule (lib/useLeadCommodity.js reads the store)
import { valueIn } from "../../../lib/geochem.js";
import { belowDetectionShares } from "../../../lib/dataQcBelowDetection.js"; // #4179 — results above the detection floor
import { pointFlagLayers } from "../../../lib/pointFlagHalo.js"; // TASKS.csv #4210
import { isNotLogged } from "../../../lib/notLogged.js"; // TASKS.csv #4011 — and the pane's own rule (#1740): 'N/A' is no assemblage, not offered
import { fig } from "../../../lib/metreUnits.js"; // TASKS.csv #5334

const noLogs = (ctx) => (ctx.rows.length ? null : tr("No lithology log yet: import one (Add data) and this tool reads it."));
const unitsByHoles = (ctx) => stackOrder(ctx.rows).units.map((u) => u.unit);
// TASKS.csv #3997 — a rock that starts most holes at the collar is the cover (Century's limestone): not a layer's top, not a body
const coverOf = (ctx, code) => (ctx.isCover?.(code) ? null : collarCover(codedRuns(ctx.rows, null, null), code));

// TASKS.csv #5077 — the linked groups a choice of rocks spans (more than one: no hole fixes the order between them), else null
const unlinked = (groups) => tr("No hole cuts both {a} and {b}: their order is not known.", { a: groups[0].join(", "), b: groups.slice(1).map((g) => g.join(", ")).join("; ") });
function spansGroups(ctx, value) {
  const hit = stackOrder(ctx.rows).groups.map((g) => g.filter((u) => value.includes(u))).filter((g) => g.length);
  return hit.length > 1 ? hit : null;
}
export const ROCK_LAYERS = {
  id: "layers",
  title: "Rock layers",
  line: "Rocks that stack like pages.",
  sentence: "Builds the surfaces between rocks that lie in layers, one under the other, from the contacts in your logs.",
  question: "Which rocks form layers?",
  multi: true,
  help: "stratigraphic-stack",
  expertPane: "stack",
  feed: noLogs,
  // TASKS.csv #4218 (Kendal review) — a cover code over one rock was offered as two layers ('These 2 rocks lie in the same order'), and the stack then built nothing:
  // the cover is not a layer of the pile, so two rocks under it are needed
  suggest(ctx) {
    const s = stackOrder(ctx.rows);
    // TASKS.csv #5077 — rocks no hole links are not one stack: the largest linked group is proposed, and the order between groups is said to be unknown
    if (s.groups.length > 1) return { value: s.groups[0], reason: unlinked(s.groups) };
    const few = tr("Fewer than two rocks lie in a steady order down the holes: tick the ones that form layers."); // one sentence, said in two cases (#5077: words)
    if (s.order.filter((u) => !ctx.isCover?.(u)).length < 2) return { value: s.order.filter((u) => !ctx.isCover?.(u)), reason: few };
    return s.order.length >= 2
      ? { value: s.order, reason: tr("These {n} rocks lie in the same order, top to bottom, in most of the holes that cut them.", { n: s.order.length }) }
      : { value: s.order, reason: few };
  },
  // the layered ones first, in their order, then the rest by how many holes cut them
  choices(ctx) { const s = stackOrder(ctx.rows); return [...s.order, ...s.units.map((u) => u.unit).filter((u) => !s.order.includes(u))]; },
  ordered(ctx, picked) { const s = stackOrder(ctx.rows), rank = [...s.order, ...s.bodies, ...s.units.map((u) => u.unit)]; return [...picked].sort((a, b) => rank.indexOf(a) - rank.indexOf(b)); },
  check: (ctx, value) => (value.length < 2 ? tr("Tick at least two rocks: a layer is drawn between two of them.")
    : spansGroups(ctx, value) ? unlinked(spansGroups(ctx, value)) /* #5077 — set that order in the Stratigraphic stack pane */
    : value.filter((u) => !ctx.isCover?.(u)).length < 2 ? tr("Only one rock under {cover}.", { cover: value.filter((u) => ctx.isCover?.(u)).join(", ") }) : null), // #4218
  contacts: (ctx, value) => ctx.intercepts().filter((c) => value.includes(String(c.unit))),
  notes: (ctx, value) => { const c = value[0] ? coverOf(ctx, value[0]) : null; return c?.cover && c.onto.length > 1 ? [coverAdvice(value[0], c, { stack: true })] : []; }, // #3997
  run: (api, value) => api.runStackModel(value),
  prefill: (api, value) => api.setStackUnits(value),
};

// TASKS.csv #3908 step 3 — one rock as a shape that cuts the others: the implicit run on that unit. The run draws a cross-cutting shape only
// for a rock it reads as one (a dyke, vein, breccia or intrusion: its name, or its role in Modelling codes); any other rock it draws as the
// top of a layer, so the tool says where to mark it instead of building the wrong surface (found live on WA lode gold: "cl").
export const BODY_ROLES = new Set(["dyke", "vein", "breccia", "intrusion", "cross-cutting"]); // exported: an AI app's build_surface picks the tool by role (#3932)
export const BODIES = {
  id: "bodies",
  title: "Intrusions and bodies",
  line: "The top of a rock that cuts the others.",
  sentence: "Builds the top surface of an intrusion, dyke or breccia, not a solid. Dykes: Veins and dykes.",
  question: "Which rock?",
  multi: false,
  help: "implicit-surface",
  expertPane: "implicit",
  feed: noLogs,
  suggest(ctx) {
    const b = suggestBody(ctx.rows, (u) => BODY_ROLES.has(ctx.roleOf(u)));
    return b ? { value: b.unit, reason: b.reason } : { value: "", reason: tr("No rock stands out as cutting the others: choose the one to build as a body.") };
  },
  choices: unitsByHoles,
  check: (ctx, value) => (!value ? tr("Choose a rock first.")
    : BODY_ROLES.has(ctx.roleOf(value)) ? null : coverOf(ctx, value)?.cover ? coverAdvice(value, coverOf(ctx, value)) /* #3997 */ : tr("Read as a layered rock, only {code}'s top would be drawn.", { code: value })),
  contacts: (ctx, value) => ctx.intercepts().filter((c) => String(c.unit) === value),
  notes: () => [],
  fix: (ctx, value) => (value && !BODY_ROLES.has(ctx.roleOf(value)) && !coverOf(ctx, value)?.cover ? { role: "intrusion", label: tr("Use as intrusion", { code: value }) } : null), // #4211
  run: (api, value, ctx) => api.runImplicitModel(ctx.target(value)), // mcode:<code> when Modelling codes give it its role (live: RSO marked overburden)
  prefill: (api, value, ctx) => api.setImplicitTarget(ctx.target(value)),
};

// TASKS.csv #3908 step 4 — the base of the cover or weathered zone: the implicit run on a code whose role is overburden draws its BASE
// (#1684). A code read as rock would give its top, the wrong surface, so the tool stops and says where to mark it as cover.
// The contacts: where the cover ends on a logged unit, down each hole. TASKS.csv #5076 (audit 37) — read as the run reads them (lib/modellingCodes.js
// overburdenBases): the deepest end of the code was taken, so cover logged again at the toe hid the valid base above it (OB 0-1, rock 1-2, OB 2-3: none)
function coverBases(ctx, code) {
  const role = (name) => (ctx.isCover?.(name) ? "overburden" : ctx.roleOf?.(name) || "stratigraphic");
  const { bases } = overburdenBases(codedRuns(ctx.rows, null, null), null, role, (run) => String(run.code) === code);
  const at = new Map();
  for (const b of bases) (at.get(b.hole_id) || at.set(b.hole_id, []).get(b.hole_id)).push(b.md);
  return ctx.intercepts().filter((c) => (at.get(c.hole_id) || []).some((md) => Math.abs(Number(c.from) - md) < 0.01));
}
// TASKS.csv #5112 — the cover codes that tie (suggestCover's tied, #5087), once per log (the list labels every code); the card marks them ' (tie)'
const tiedCover = new WeakMap();
const coverTies = (ctx) => { const rows = ctx?.rows; if (!rows) return []; if (!tiedCover.has(rows)) tiedCover.set(rows, suggestCover(rows, ctx.describe)?.tied || []); return tiedCover.get(rows); };
export const COVER = {
  id: "cover",
  title: "Cover and weathering",
  line: "The loose or weathered blanket under the ground surface.",
  sentence: "Builds the base of the cover or weathered zone: where it ends, down each hole, as one surface under the ground.",
  question: "Which code is the cover?",
  multi: false,
  help: "cover-weathering",
  expertPane: "implicit",
  feed: noLogs,
  suggest(ctx) {
    const c = suggestCover(ctx.rows, ctx.describe);
    if (c?.tied) return { value: "", reason: tr("{list} tie: choose the one logged as cover.", { list: c.tied.join(", ") }) }; // #5087 — none picked
    return c ? { value: c.unit, reason: c.reason } : { value: "", reason: tr("No code starts most of the holes: choose the one logged as cover.") };
  },
  choices: unitsByHoles,
  label: (code, ctx) => (coverTies(ctx).includes(code) ? tr("{code} (tie)", { code }) : code), // #5112 — why nothing is picked, in the list itself
  check: (ctx, value) => (!value ? tr("Choose a code first.")
    : ctx.isCover(value) ? null : tr("Read as a rock, {code}'s top would be drawn, not its base.", { code: value })),
  contacts: coverBases,
  // TASKS.csv #4211 (Kendal review) — the card named the cover, then refused until it was marked overburden in Modelling codes, a pane the Basic ribbon
  // does not show: the card sets the role itself (one Undo) and builds
  fix: (ctx, value) => (value && !ctx.isCover(value) ? { role: "overburden", label: tr("Use as cover", { code: value }) } : null),
  notes: (ctx) => (ctx.hasTerrain ? [] : [tr("No terrain in the project: the ground is taken from the collar heights.")]),
  run: (api, value, ctx) => api.runImplicitModel(ctx.target(value)), // mcode:<code> when Modelling codes give it its role (live: RSO marked overburden)
  prefill: (api, value, ctx) => api.setImplicitTarget(ctx.target(value)),
  // TASKS.csv #4307 — the other route: an Explicit surface that follows the terrain, the cover bases already in it as picks; the Explicit pane builds it
  actions: [{ label: "Follow the terrain", when: (ctx, value) => !!value && ctx.isCover(value) && coverBases(ctx, value).length >= 3,
    run: (api, value, ctx) => { const def = coverExplicitDef({ code: value, contacts: coverBases(ctx, value), defs: api.explicitDefs }); if (def) { api.prefillExplicit(def); api.openPane("explicit"); } } }],
};

// TASKS.csv #3909 (batch P7b) — thin sheets with a thickness: the Vein / dyke run on a Veins log value, or on a lithology code the run reads as a
// vein or dyke ("litho:<code>", #2226). It has its own reach and thickness rules, so the automatic part here is the plain check that enough holes
// cut the sheet, and the reason says which.
const holesWith = (rows, test) => new Set(rows.filter(test).map((r) => r.hole_id)).size;
// per choice: the holes that cut it and its intervals per hole. Many per hole is a vein SET or stockwork, not one sheet (the Vein run refuses it,
// found live on WA lode gold: QTZ, about 17 per hole), so those are offered last and stopped with a plain verdict
export const SET_PER_HOLE = 3;
// TASKS.csv #5075 (audit 37) — counted as the Vein run counts them: back-to-back or overlapping (#5649) rows of one code in a hole are one intercept (mergeTouchingIntervals;
// four touching one-metre rows per hole read as a vein set and were refused), rows apart stay separate
const validRow = (r) => r.from != null && r.to != null && !isNaN(r.from) && !isNaN(r.to) && Number(r.to) > Number(r.from);
function veinChoices(ctx) {
  const out = new Map();
  const add = (k, r) => { const e = out.get(k) || { holes: new Set(), rows: [] }; e.holes.add(r.hole_id); if (validRow(r)) e.rows.push(r); out.set(k, e); };
  for (const r of ctx.veins) if (r.value != null && r.value !== "") add(String(r.value), r);
  for (const r of ctx.rows) { const v = String(r.value); if (BODY_ROLES.has(ctx.roleOf(v)) && ctx.roleOf(v) !== "breccia") add(`litho:${v}`, r); }
  return [...out].map(([k, e]) => ({ key: k, holes: e.holes.size, perHole: mergeTouchingIntervals(e.rows).length / e.holes.size }))
    .sort((a, b) => (a.perHole > SET_PER_HOLE) - (b.perHole > SET_PER_HOLE) || b.holes - a.holes);
}
const veinLabel = (k) => (k.startsWith("litho:") ? k.slice(6) : k);
export const VEINS = {
  id: "veins",
  title: "Veins and dykes",
  line: "Thin sheets, from where the holes cut them.",
  sentence: "Builds a thin sheet with a thickness through the places where the holes cut a vein or dyke.",
  question: "Which vein or dyke?",
  multi: false,
  help: "vein-dyke",
  expertPane: "vein",
  feed: (ctx) => (veinChoices(ctx).length ? null : tr("No veins or dykes logged: a Veins log, or a lithology code read as a vein or dyke, is needed.")),
  suggest(ctx) {
    const c = veinChoices(ctx)[0];
    return { value: c.key, reason: tr("{v} is cut in {n} holes, more than any other vein or dyke logged.", { v: veinLabel(c.key), n: c.holes }) };
  },
  choices: (ctx) => veinChoices(ctx).map((c) => c.key),
  label: veinLabel,
  check: (ctx, value) => (value ? null : tr("Choose a vein or dyke first.")),
  auto(ctx, value) {
    const v = veinLabel(value), n = value.startsWith("litho:") ? holesWith(ctx.rows, (r) => String(r.value) === v) : holesWith(ctx.veins, (r) => String(r.value) === v);
    const c = veinChoices(ctx).find((x) => x.key === value);
    if (c && c.perHole > SET_PER_HOLE) return { ok: false, values: null, reasons: [], notes: [], verdict: [tr("{v} is a vein set (about {k} per hole): split it in Modelling codes.", { v, k: fmtNum(Math.round(c.perHole)) })] };
    return n < 3
      ? { ok: false, values: null, reasons: [], notes: [], verdict: [tr("Only {n} holes cut {v}: a sheet needs three or more.", { n, v })] }
      : { ok: true, values: {}, reasons: [{ field: "holes", text: tr("{v} is cut in {n} holes: the sheet is drawn through those intercepts, with the thickness logged there.", { v, n }) }], notes: [], verdict: null };
  },
  prepare: () => {},
  ready: () => true,
  contacts: () => [],
  notes: () => [],
  run: (api, value, ctx, values) => api.runVeinModel(value, values?.card), // #5589: the card's dip / dip direction
  prefill: (api, value) => api.setVeinTarget(value),
  asksAttitude: true,
};

// TASKS.csv #3932 batch 3 — an alteration halo from the Alteration log, as its pane runs it (modellingRuns.js runAlterationModel: 1 inside the intervals
// with the code, 0 in every other logged alteration interval, so the halo closes between them). For the AI tool build_alteration, and since TASKS.csv #4011
// (Matt: "yes make the alteration card visible") a Start here card after Veins and dykes; Change these opens the Alteration pane on the code. Refused when
// fewer than three holes log the code, or when nothing logged is another alteration (no zero to close the halo); 'not recorded' codes are neither.
function altChoices(ctx) {
  const by = new Map();
  for (const r of ctx.alt || []) {
    if (isNotLogged(r.value) || isNotRecorded(r.value)) continue;
    const k = String(r.value), e = by.get(k) || { holes: new Set(), rows: 0, m: 0 }, len = Number(r.to) - Number(r.from);
    e.holes.add(r.hole_id); e.rows++; if (len > 0) e.m += len; by.set(k, e);
  }
  // TASKS.csv #4219 (Kendal review) — a tie on holes went to the first code by name (CHL, 87 m, over EP's 1,376 m in the same 5 holes): then the logged metres
  return [...by].map(([code, e]) => ({ code, holes: e.holes.size, rows: e.rows, m: e.m })).sort((a, b) => b.holes - a.holes || b.m - a.m || a.code.localeCompare(b.code));
}
// TASKS.csv #4205 (Kendal review) — the card ended on 'Built: Alteration halo: CHL … see the messages under the sidebar' for a halo 99 % far from the logs. One halo's
// record (modellingRuns.js runAlterationModel's params) -> the card's lines
// One line: the volume, or no volume and the share that withheld it (the shares and why: the Alteration pane's Result step and Help, less text: Main 2026-11-30)
export function haloResult(s) {
  const p = s?.params || {};
  if (p.volumeWithheld) return [tr("{name}: no volume.", { name: s.name })]; // why: the Result step's Volume row (its tooltip)
  if (!Number.isFinite(p.volumeM3)) return [];
  const v = fig(fmtNum(p.volumeM3));
  return [p.reachLimitM ? tr("{name}: about {v} m³ (reach {d} m).", { name: s.name, v, d: +p.reachLimitM.toFixed(1) /* #5726 */ }) /* #5590 */ : tr("{name}: about {v} m³.", { name: s.name, v }), limitCutText(p) /* #5721 */].filter(Boolean);
}
export const ALTERATION = {
  id: "alteration",
  title: "Alteration halo",
  line: "A halo round one alteration, from the holes that log it.",
  sentence: "Builds the volume round one alteration code.",
  question: "Which alteration?",
  multi: false,
  help: "alteration-modelling",
  expertPane: "alteration",
  // TASKS.csv #4210 — a point log of flags (SWIR minerals) is a halo source in the Alteration pane: named, rather than "an Alteration log is needed"
  feed: (ctx) => { if (altChoices(ctx).length) return null; const p = pointFlagLayers(ctx.custom)[0]; return p ? tr("{name}: build its halo in 3D Modelling › Alteration.", { name: p.name }) : tr("No alteration logged: an Alteration log is needed."); },
  suggest(ctx) {
    const [c, next] = altChoices(ctx);
    return { value: c.code, reason: next?.holes === c.holes /* #4219 — no reason on a tie (the Grade card's rule, #4179); the order is by metres */ ? null : tr("{v} is logged in {n} holes, more than any other alteration.", { v: c.code, n: c.holes }) };
  },
  choices: (ctx) => altChoices(ctx).map((c) => c.code),
  label: (k) => k,
  check: (ctx, value) => (value ? null : tr("Choose an alteration code first.")),
  auto(ctx, value) {
    const all = altChoices(ctx), c = all.find((x) => x.code === value), n = c ? c.holes : 0;
    if (n < 3) return { ok: false, values: null, reasons: [], notes: [], verdict: [tr("Only {n} holes log {v}: a halo needs three or more.", { n, v: value })] };
    if (all.length < 2) return { ok: false, values: null, reasons: [], notes: [], verdict: [tr("Every alteration interval logged is {v}: with no other alteration logged, nothing closes the halo between the holes.", { v: value })] };
    return { ok: true, values: {}, reasons: [{ field: "holes", text: tr("{v} is logged in {n} holes.", { v: value, n }) }], notes: [], verdict: null };
  },
  prepare: () => {},
  ready: () => true,
  contacts: () => [],
  notes: () => [],
  result: (made) => made.flatMap(haloResult), // TASKS.csv #4205 — the volume (or why there is none) and the two shares, from the run's record
  run: (api, value) => api.runAlterationModel(value),
  prefill: (api, value) => api.setAlterationTarget?.(value), // #4011 — the pane opens on the code
};

// TASKS.csv #3909 — a fault from the measured picks: the Structural modelling run on one structure type of the structure log (picks with a
// dip and a dip direction). Suggested: the type named like a fault, with the most picks. Stopping the model at the fault (two fault blocks) is
// the full pane's choice, so the card says where it is.
const FAULT_WORDS = /\b(fault|flt|fz|shear|sz|brittle|gouge|crush)\w*/i;
function faultChoices(ctx) {
  const by = new Map();
  for (const s of ctx.structures) {
    const has = (v) => v != null && v !== "" && Number.isFinite(Number(v)); // Number(null) is 0: a pick with no dip is not a measurement
    if (s.value == null || s.value === "" || !has(s.dip) || !has(s.azimuth)) continue;
    // TASKS.csv #5086 (audit 37) — one type per the run's key (runStructuralModel and the plan match in upper case): 'Fault' and 'fault' were two choices
    // of two picks each, both refused. key: the spelling logged most (a tie: the first by code order, whatever the row order)
    const u = String(s.value).toUpperCase(), e = by.get(u) || { key: "", picks: 0, holes: new Set(), spell: new Map() };
    e.picks++; e.holes.add(s.hole_id); e.spell.set(String(s.value), (e.spell.get(String(s.value)) || 0) + 1); by.set(u, e);
  }
  for (const e of by.values()) e.key = [...e.spell].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  return [...by.values()].sort((a, b) => FAULT_WORDS.test(b.key) - FAULT_WORDS.test(a.key) || b.picks - a.picks);
}
export const FAULTS = {
  id: "faults",
  title: "Faults",
  line: "A break that cuts and shifts the rocks.",
  sentence: "Builds a fault surface through your measured fault picks, from their positions, dips and directions.",
  question: "Which measurements are the fault?",
  multi: false,
  help: "structural-modelling",
  expertPane: "structural",
  feed: (ctx) => (faultChoices(ctx).length ? null : tr("No measured fault picks. Drawn faults: 3D Modelling › Faults.")), // #4221
  suggest(ctx) {
    const c = faultChoices(ctx)[0];
    return FAULT_WORDS.test(c.key)
      ? { value: c.key, reason: tr("{v} reads like a fault and has {n} measured picks in {h} holes.", { v: c.key, n: c.picks, h: c.holes.size }) }
      : { value: "", reason: tr("No structure type reads like a fault: choose the one that is.") };
  },
  choices: (ctx) => faultChoices(ctx).map((c) => c.key),
  check: (ctx, value) => (value ? null : tr("Choose the fault measurements first.")),
  // TASKS.csv #3919 — the engine's time for every pick, said before the run; when it is long, a quick first model (declustered picks) is offered
  // first and is the default. The model's resolution is autoSurface's quick one either way (lib/auto/autoFault.js).
  modeQuestion: "How quickly?",
  plan(ctx, value) {
    const key = `${value}|${ctx.structures.length}`;
    if (ctx.faultPlanKey !== key) { ctx.faultPlanKey = key; ctx.faultPlan = faultPlan({ collars: ctx.collars, picks: ctx.structures.filter((s) => String(s.value).toUpperCase() === String(value).toUpperCase()), rate: gempyRate().rate }); }
    return ctx.faultPlan;
  },
  modes(ctx, value) {
    const p = this.plan(ctx, value);
    if (!p.ok || !p.quick) return null;
    return [
      { key: "quick", label: tr("A quick first model: {k} of the {n} picks, spread through the holes, about {m} min", { k: p.quick.n, n: p.all.n, m: minutesOf(p.quick.seconds) }) },
      { key: "all", label: tr("Every pick: about {m} min", { m: minutesOf(p.all.seconds) }) },
    ];
  },
  auto(ctx, value, mode) {
    const c = faultChoices(ctx).find((x) => x.key.toUpperCase() === String(value).toUpperCase()); // #5086 — any spelling of the type
    if (!c || c.picks < 3) return { ok: false, values: null, reasons: [], notes: [], verdict: [tr("Only {n} {v} picks with a dip and a direction: a fault surface needs three or more.", { n: c?.picks || 0, v: value })] };
    const p = this.plan(ctx, value);
    if (!p.ok) return { ok: false, values: null, reasons: [], notes: [], verdict: p.verdict };
    const quick = p.quick && mode !== "all";
    const reasons = [quick
      ? { field: "picks", text: tr("{k} of the {n} {v} picks, one per {b} m down each hole and at least one in each of its {h} holes: about {m} min instead of {all}.", { k: p.quick.n, n: c.picks, v: value, b: p.quick.binM, h: c.holes.size, m: minutesOf(p.quick.seconds), all: minutesOf(p.all.seconds) }) }
      : { field: "picks", text: tr("{n} {v} picks in {h} holes, with their dips and directions: the surface is fitted through them.", { n: c.picks, v: value, h: c.holes.size }) }];
    const notes = quick ? [tr("A quick first model. Refine it under Change these, with every pick and a finer resolution, in a longer run.")] : [];
    return { ok: true, values: { resolution: p.resolution, rows: quick ? p.quick.rows : null }, reasons, notes, verdict: null };
  },
  contacts: () => [],
  notes: () => [tr("Which models stop at this fault: Change these (Structural modelling).") /* #4260 — shorter (the word count of (11)) */],
  run: (api, value, ctx, values) => api.runStructuralModel(value, values?.rows ? { rows: values.rows } : undefined),
  prefill: (api, value) => api.setStructuralTarget(value),
};

// TASKS.csv #3909 — a grade model: the grade shell at a cut-off read from the grades (lib/auto/autoGradeShell.js), its cells, search and holes per
// cell from the drilling (lib/auto/autoBlockModel.js), along the trend the trend helper set (#3910) when there is one. The card gives the volume
// above the cut-off and says it is not a resource estimate; tonnes and grade-tonnage stay in All tools (Matt's decision 9).
// Sample positions: the collar's, down the hole as if vertical, for the suggestion and the cut-off (no position used); for the blocks
// (#3922: the grid round the grades is counted from them) each sample's centre on its hole's trace, from ctx.survey (minimum curvature).
const tracesKept = new WeakMap(); // ctx -> Map(hole_id -> trace)
function traceOf(ctx, c) {
  let m = tracesKept.get(ctx);
  if (!m) {
    m = new Map(); tracesKept.set(ctx, m);
    const by = new Map();
    for (const s of ctx.survey || []) (by.get(s.hole_id) || by.set(s.hole_id, []).get(s.hole_id)).push(s);
    m.by = by;
  }
  if (!m.has(c.hole_id)) { let t = null; try { t = desurveyHole(c, m.by.get(c.hole_id) || [], ctx.gradePrep?.desurveyMethod); } catch { t = null; } m.set(c.hole_id, t?.length ? t : null); } // desurveyMethod: #5070, the run's
  return m.get(c.hole_id);
}
function gradeSamples(ctx, sym, placed = false, scope = gradeRunScope(ctx.collars, ctx.assays, ctx.gradePrep)) {
  const at = new Map(scope.collars.map((c) => [c.hole_id, c])), out = [];
  // #5068 — the rows the run reads (no pXRF, inserts or excluded totals); #5069 — of the holes it reads; #5071 — overlaps resolved, the cap applied
  for (const a of gradeRunIntervals(scope.assays, sym, ctx.assayElements, ctx.gradePrep)) {
    const v = a.value, c = at.get(a.hole_id);
    if (!Number.isFinite(v) || !c) continue;
    const mid = (Number(a.from) + Number(a.to)) / 2, t = placed && Number.isFinite(mid) ? traceOf(ctx, c) : null;
    // TASKS.csv #5070 — placed as the run places them (estimation.js samplePointsFromIntervals): no trace, or a midpoint off its ends, is no sample (a row
    // past the toe was clamped onto the trace, or set below the collar, and moved the cut-off and search)
    if (placed && (!t || mid > t[t.length - 1].md + 0.01 || mid < t[0].md - 0.01)) continue;
    const p = t ? pointOnTrace(t, mid) : null;
    out.push({ hole_id: a.hole_id, from: Number(a.from), to: Number(a.to), value: v, ...(a.lt ? { lt: true } : {}) /* #5072 */, ...(p || { x: Number(c.x), y: Number(c.y), z: Number(c.z) - (Number.isFinite(mid) ? mid : 0) }) });
  }
  return out;
}
// the Grade shell pane's Shell choice, as the run reads it (modellingRuns.js shellModePref): the grid round the grades is a Tight shell's
const tightShell = () => { try { const m = localStorage.getItem("geostrix.shellMode"); return m !== "envelope" && m !== "auto"; } catch { return true; } };
// shown as the shell names it: a precious metal stored in ppm reads g/t (#2218)
const ownCell = (c) => (c > 0 && c !== NUMERIC_CELL_DEFAULT ? c : ""); // TASKS.csv #5932 — the standard cell is the pane's untouched one (""), as it was when it was told by its 50 m: the run refines or refits it
const elementUnit = (ctx, sym) => gradeUnitLabel(sym, ctx.assayElements.find((e) => e.symbol === sym)?.unit || "");
export const GRADE = {
  id: "grade",
  title: "Grade model",
  line: "Where the metal is, as a shell above a cut-off.",
  sentence: "Builds a shell around the grades above a cut-off read from your assays, with cells and a search sized from your drilling.",
  question: "Which metal?",
  multi: false,
  help: "grade-shell",
  expertPane: "shell",
  feed: (ctx) => (ctx.assayElements.length ? null : tr("No assays yet: import them (Add data) and this tool reads them.")),
  // TASKS.csv #4179 (Kendal review) — 'Au has the most assays with a grade above zero (n)' on a copper-molybdenum project: every element had the same number of values
  // above zero (a '<x' result is stored at x / 2), so the first element won a tie. Now: the element shown in the 3D view, else the project's lead commodity
  // by its own assays (the rule the other tools open on, any deposit type: lib/preferredElement.js), else the element with the most results above its
  // detection floor (flagged and half-limit values left out), and a count is said only when it is not a tie.
  suggest(ctx) {
    const syms = ctx.assayElements.map((e) => e.symbol);
    const shown = (ctx.shownElements || []).find((s) => syms.includes(s));
    if (shown) return { value: shown, reason: tr("{el} is shown in the 3D view.", { el: shown }) };
    const units = Object.fromEntries(ctx.assayElements.map((e) => [e.symbol, e.unit])), lead = ctx.assays?.length ? leadCommodity(ctx.assays, (s, sym) => valueIn(s, sym, "ppm", units)) : null;
    if (lead && syms.includes(lead)) return { value: lead, reason: tr("{el} is the project's lead metal by its assays.", { el: lead }) };
    const counts = belowDetectionShares(ctx.assays, ctx.assayElements).map((s) => ({ sym: s.symbol, n: s.n - s.below })).sort((a, b) => b.n - a.n);
    const best = counts[0] || { sym: syms[0], n: 0 };
    return { value: best.sym, reason: counts[1] && counts[1].n === best.n ? null : tr("{el} has the most assays above detection ({n}).", { el: best.sym, n: best.n }) };
  },
  choices: (ctx) => ctx.assayElements.map((e) => e.symbol),
  check: (ctx, value) => (value ? null : tr("Choose a metal first.")),
  auto(ctx, sym) {
    const scope = gradeRunScope(ctx.collars, ctx.assays, ctx.gradePrep); // #5069 — the checked holes only, when the run reads only them
    const samples = gradeSamples(ctx, sym, true, scope), unit = elementUnit(ctx, sym);
    const gs = autoGradeShell({ collars: scope.collars, samples, unit, tight: tightShell(), trend: ctx.gradeTrend || null });
    if (!gs.ok) return gs;
    const bm = autoBlockModel({ collars: scope.collars, samples, hasDensity: ctx.hasDensity });
    if (!bm.ok) return bm;
    // TASKS.csv #3922 (Matt: settings read from the data, done right) — the cells about half the drill spacing, the search about three spacings, the
    // grid only round the grades, counted under the block budget (lib/auto/autoGradeShell.js); GeoStrix's standard 50 m / 200 m (#3921) only when
    // the drilling gives no spacing, and said so. autoBlockModel still gives the verdicts, the holes per block and the density note (its blocks
    // and search, sized over the whole project, are not used: 500 m on Macpass's 21 km spread)
    // the grid's own count is said after the run, from the run's record (result below): the estimate here counts the raw samples, the run its
    // composites and the unsampled core (Macpass: 621,149 here, 735,652 in the run)
    const reasons = [...gs.reasons.filter((r) => r.field !== "box"), ...bm.reasons.filter((r) => r.field === "minHoles")];
    const notes = [...gs.notes, ...bm.notes];
    // TASKS.csv #4257 (Kendal review, #4230's follow-up) — the shell stopped where the estimate ran out (the search's reach round the samples at the cut-off), an open
    // surface with no volume. It is closed there, as the pane's 'Close shell artificially' does: a virtual layer of no-data round the grid (lib/marchingCubes.js),
    // no extra blocks and no second run, so it costs nothing on a small computer. The result says that part of the volume is the search's (the run's closure)
    if (ctx.gradeTrend) reasons.push({ field: "trend", text: tr("It follows the trend helper's trend.") });
    // TASKS.csv #5530 — said by the result, from the run's record: 'No trend is set: the shell grows evenly in every direction' stood on a shell searched along the plane of its grades
    // TASKS.csv #3920 — the unsampled core inside the sampled holes: barren by default at half the lowest grade; the user's own choice if made
    const saved = getUnsampledChoice("gradeShell", sym);
    if (saved?.mode === "unknown") reasons.push({ field: "unsampled", text: tr("Unsampled core inside the sampled holes is read as not known (your choice in the grade shell pane).") });
    else if (saved?.mode === "barren" && saved.value != null && saved.value !== "") reasons.push({ field: "unsampled", text: tr("Unsampled core inside the sampled holes is read as barren at {v} {unit} (your value in the grade shell pane).", { v: saved.value, unit }) });
    else if (saved?.mode !== "log") { const d = barrenDefault(scope.assays, sym); reasons.push({ field: "unsampled", text: d.lowest != null ? tr("Unsampled core in the sampled holes is read as barren at {v} {unit}, half the lowest {el} grade ({low} {unit}).", { v: d.value, unit, el: sym, low: d.lowest }) : tr("Unsampled core inside the sampled holes is read as barren at 0: no sample is above zero.") }); }
    // the grade shell's own settings, in the order api.numeric lists them: metal, cut-off, cell across, cell height, search radius, holes
    return { ok: true, values: { list: [sym, gs.values.cutoff, ownCell(gs.values.cellSize), gs.values.cellHeight ?? "" /* #5521 */, gs.values.searchRadius ?? GRADE_SHELL_SEARCH_DEFAULT, bm.values.minHoles], fromData: !!gs.values.fromData }, reasons, notes, verdict: null };
  },
  prepare(api, v) {
    v.list.forEach((x, i) => api.numeric.set[i](x));
    api.closeShell?.set(true); // #4257
    // TASKS.csv #3920 — never stop on the unsampled-metres question: an unfinished choice (barren with its value cleared, a log not picked) goes
    // back to the default, barren at half the lowest grade; a finished choice of the user's is kept
    const sym = v.list[0], c = getUnsampledChoice("gradeShell", sym);
    if (c && c.mode !== "unknown" && !(c.mode === "barren" && (c.value == null || unsampledReady("barren", c.value))) && !(c.mode === "log" && c.logKey && Number(c.factor) > 0)) setUnsampledChoice("gradeShell", sym, { mode: "barren", value: undefined });
  },
  ready: (api, v) => v.list.every((x, i) => String(api.numeric.now[i]) === String(x)) && (!api.closeShell || api.closeShell.now === true), // #4257
  contacts: () => [],
  notes: () => [],
  // TASKS.csv #4204 — every shell made is an open sheet of a few faces: the card does not say 'Built' (GuidedTool)
  weak: (made, api) => made.length > 0 && made.every((s) => { const g = api?.meshOf?.(s.id)?.geometry; if (!g) return false; const mv = computeMeshVolume(g); return !mv.watertight && mv.triangleCount < WEAK_FACES; }),
  result(made, ctx, api) {
    const out = [];
    for (const s of made) {
      // the shell's enclosed volume, as the run's own message computes it (lib/volumetrics.js), from its mesh
      // the cell the run used: a run over the block budget refits it (#1416), said here instead of the cell chosen (#3922: the one set before the run)
      const chosen = Number(api?.numeric?.now?.[2]) > 0 ? Number(api.numeric.now[2]) : NUMERIC_CELL_DEFAULT;
      if (Number(s.params?.cellSizeM) > chosen) out.push(tr("The run used {c} m cells, not {d} m: at {d} m this area needs more blocks than the budget allows.", { c: s.params.cellSizeM, d: chosen }));
      // #3922 — the grid round the grades, as the run made it (its record's gradeAreas), when it saved blocks
      const ga = s.params?.gradeAreas;
      if (ga?.nodes > 0 && ga.drilledNodes > 1.05 * ga.nodes) out.push(ga.grids === 1
        ? tr("Grid only near these grades: {n} blocks, not {d}.", { n: fmtNum(ga.nodes), d: fmtNum(ga.drilledNodes) })
        : tr("Grid only near these grades: {n} blocks in {a} areas, not {d}.", { n: fmtNum(ga.nodes), a: ga.grids, d: fmtNum(ga.drilledNodes) }));
      // TASKS.csv #4204 (Kendal review) — an open sheet of 2 faces was given '360,000 m³ above the cut-off': a volume only for a closed shell, else what was built
      const geo = api?.meshOf?.(s.id)?.geometry, mv = geo ? computeMeshVolume(geo) : null, vol = mv ? (mv.watertight ? mv.volumeM3 : 0) : Number(s.params?.volumeM3);
      if (mv && !mv.watertight) out.push(tr("{name} is an open surface of {f} faces, not a closed shell: no volume.", { name: s.name, f: fmtNum(mv.triangleCount) }));
      else if (volumeWithheld(s)) out.push(tr("Closed at its limit: no volume.")); // #4257 — the volume would be mostly the search radius's
      else if (shellMisses(s)) out.push(tr("Holds {n} of {m} composites: no volume.", { n: fmtNum(s.params.compositesInShell.inside), m: fmtNum(s.params.compositesInShell.above) })); // #5521
      else if (vol > 0) out.push(tr("{name}: {v} m³ above the cut-off.", { name: s.name, v: fig(fmtNum(Number(vol.toPrecision(3)))) }));
      if (s.closure === "artificial" && !volumeWithheld(s) && !shellMisses(s)) out.push(tr("Partly closed at its search or reach limit: volume depends on it."));
      if (!s.params?.anisotropy) { // #5530
        const pl = [...new Set((s.params?.searchPlanes || []).filter(Boolean).sort((a, b) => b.composites - a.composites).map((p) => tr("{dip}° towards {dir}°", { dip: Math.round(p.dip), dir: String(Math.round(p.dipAzimuth) % 360).padStart(3, "0") })))];
        out.push(s.params?.searchAlong ? `${alongName(s.params.searchAlong)}. ${notForTonnes()}` /* #5990 */ : pl.length ? tr("Searched along the plane of the grades: {list}.", { list: pl.slice(0, 3).join("; ") }) : tr("No trend is set: the shell grows evenly in every direction."));
      }
    }
    out.push(tr("Where the grade is, not a resource estimate. Tonnes are in All tools."));
    return out;
  },
  actions: [{ label: "Set a trend", run: (api) => api.openPane("settings") }],
  run: (api, value, ctx, values) => api.runNumericModel(values?.fromData && values.list[2] ? { cellFromData: values.list[2] } : undefined), // #3922: a refit at the data's cell is said
  prefill: () => {}, // Build or not, the grade shell pane holds what was chosen (set before the run)
};

// in the Start here card's order: what lies on top first
export const GUIDED_TOOLS = [COVER, ROCK_LAYERS, BODIES, VEINS, ALTERATION /* TASKS.csv #4011 */, FAULTS, GRADE];
export const toolById = (id) => GUIDED_TOOLS.find((t) => t.id === id) || null;
export { unitsByHoles };
