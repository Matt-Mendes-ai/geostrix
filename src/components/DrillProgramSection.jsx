// TASKS.csv #3962 (P2) — "Drill program" under Probable grade (Targeting > Planned holes): a suggested program from the pads, scored by the
// rule the geologist picks, each hole's value per dollar (per metre with no drilling rate), chosen greedily "as if drilled"
// (lib/drillPlanner/program.js, in the worker). The table says why each hole is where it is, and draws the diminishing-returns line;
// the holes are added as planned holes in one Undo step, named by the project's own series, each with its prediction frozen on it.
// Per-hole grade x metres only: no tonnes, no contained metal (Matt, 2026-11-22). Design: Review data\Drill planner\design.md 1.3-1.5, 3.
import React, { useMemo, useRef, useState } from "react";
import { useStore } from "../lib/store.jsx";
import { setKept, useKeptResult } from "../lib/keptState.js"; // #5337
import { landed, noJob } from "../lib/projectJobs.js"; // #5337
import { t as trRaw } from "../lib/i18n.js";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #5860
import { currencyOf, withCurrency, moneyText } from "../lib/currency.js";
import { drilledCollars } from "../lib/collarStatus.js";
import { drilledSiteSpacing } from "../lib/evidenceSources.js";
import { minSpacingFrom } from "../lib/plannedHoleChecks.js";
import { judgedCollarZ, distanceText } from "../lib/collarFill.js"; // TASKS.csv #4274 — a new pad's Elev goes through the same rule as every other collar route (#3335 / #3818 / #4265)
import { collarHoleTypes, rateFor } from "../lib/drillProgram.js";
import { programNames } from "../lib/holeSeries.js";
import { terrainGroundAt } from "../lib/viewer/geomath.js";
import { collarGround } from "../lib/pitShell.js";
import { buildMeshQuery, intervalsInsideMesh, isMeshClosed } from "../lib/meshQuery.js";
import { padsFromCollars, padZSource, candidateHoles, insideRuns, PROGRAM_DEFAULTS } from "../lib/drillPlanner/program.js";
import { resolveTarget, resolveRunPads, parseDips, scenarioOf, scenarioChanges } from "../lib/drillPlanner/programInputs.js"; // TASKS.csv #5119-#5123, #5136
import { askConfirm } from "../lib/confirmDialog.js";
import { runPlanner, runProgram, tooLongText } from "../lib/drillPlanner/drillPlannerClient.js";
import { maxReachBins } from "../lib/drillPlanner/holePrediction.js";
import { whatChanged, dataStamp } from "../lib/drillPlanner/adaptive.js"; // TASKS.csv #3962 (P3)
import { add_program_holes } from "../lib/drillPlanner/mcpPlanner.js"; // TASKS.csv #3962 (P5) — an AI app's suggested program, added here
import { assayStamps } from "../lib/assayStamp.js";
import { CheckingAssays, useAssayStamp } from "./useAssayStamp.jsx"; // TASKS.csv #6087
import { rowsOf } from "../lib/rowTable.js";
import { modelStamp, predictionRecord, fmt } from "../lib/drillPlanner/predictionInputs.js";
import { saveFile } from "../lib/desktop.js";
import { stampEpsg } from "../lib/provenance.js";
import { programCsvText } from "../lib/drillPlanner/programExport.js";
import { version as APP_VERSION } from "../../package.json";
import AdvancedFold from "./AdvancedFold.jsx";
import StepPane from "./StepPane.jsx";
import { StepBox, UnitBox, PictureChoice, Squares, PanelFigures } from "./tileParts.jsx"; // TASKS.csv #5779 (Matt, 2026-12-26: "as drawn"): style A
import { AboveIcon, DetailsIcon, WandIcon } from "./TargetRows.jsx";
import { RightMark } from "./foldMarks.jsx";
import { Download, Plus } from "./icons.js";
import { ProgramRows, ruleOptions } from "./PlannedHoleGradeRows.jsx";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5362
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5592
import { programOrigin } from "../lib/plannedOrigin.js"; // TASKS.csv #6001
import { shownDay } from "../lib/localDate.js"; // TASKS.csv #5871

const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)", lineHeight: 1.4 };
let resultSeq = 0;
const large = (v) => (v >= 1000 ? Math.round(v).toLocaleString() : fmt(v));
// project data and export files stay English (CLAUDE.md): the same sentence, filled without translating
const english = (k, v) => String(k).replace(/\{(\w+)\}/g, (_, n) => (v && v[n] != null ? v[n] : ""));

export default function DrillProgramSection({ source, unit, step, prepare, rulesOf, onCutoff, collars, survey, plannedHoles, surfaces, busyElsewhere, sources = [], unitFor = () => unit, stepFor = () => step, method = null, hidden = false, modelField = null, ruleFields = null }) {
  const storeAll = useStore();
  const { project, terrain, assays, addPlannedHole, setDrillPrograms, undoCheckpoint, startProjectJob, getProjectToken } = storeAll;
  const projectKey = getProjectToken?.().key ?? ""; // #5337 — a suggested program belongs to the project it was run in
  const programs = project?.drillPrograms || []; // TASKS.csv #3962 (P3): kept with the project, like the drill rates
  const assaysNow = useAssayStamp(rowsOf(assays)), stampNow = assaysNow == null ? null : dataStamp(assaysNow, collars); // #6087: null while a big table's is worked out
  const cur = currencyOf(project), tr = (k, v) => withCurrency(trRaw(k, v), cur);
  const rates = project?.drillRates || {};
  const drilled = useMemo(() => drilledCollars(collars).collars, [collars]);
  const drilledPads = useMemo(() => padsFromCollars(drilled), [drilled]);
  const [newPads, setNewPads] = useState([]);
  const pads = useMemo(() => [...drilledPads, ...newPads], [drilledPads, newPads]);
  const [unticked, setUnticked] = useState(() => new Set());
  const [padE, setPadE] = useState(null), [padN, setPadN] = useState(null), [padZ, setPadZ] = useState(null);
  const siteSpacing = useMemo(() => drilledSiteSpacing(collars), [collars]);
  // TASKS.csv #4269 — Max. length started from a fixed 250 m on a project whose holes run 395 to 605 m: it starts from the drilled median (to 50 m)
  const autoMaxLength = useMemo(() => { const L = drilled.map((c) => Number(c.length)).filter((v) => v > 0).sort((a, b) => a - b); return L.length ? Math.max(100, Math.round(L[L.length >> 1] / 50) * 50) : PROGRAM_DEFAULTS.maxLength; }, [drilled]);
  const closed = useMemo(() => (surfaces || []).filter((s) => s.positions && s.indices && isMeshClosed(s.positions, s.indices).closed), [surfaces]);
  const [target, setTarget] = useState({ id: "", name: "" }); // #5119: the surface's id; its name only to say which one is gone
  const [azStep, setAzStep] = useState(PROGRAM_DEFAULTS.azStep), [dipsText, setDipsText] = useState(PROGRAM_DEFAULTS.dips.join(", ")), [maxLength, setMaxLength] = useState(null); // null: not typed, so the drilled holes' median length (autoMaxLength, #4269)
  const [type, setType] = useState("");
  const hasRate = rateFor(rates, type) != null; // #4906: for the type to be drilled, not any type
  const [maxHoles, setMaxHoles] = useState(PROGRAM_DEFAULTS.maxHoles), [perPad, setPerPad] = useState(PROGRAM_DEFAULTS.perPad), [maxMetres, setMaxMetres] = useState(null), [budget, setBudget] = useState(null);
  const autoSpacing = useMemo(() => minSpacingFrom(drilledSiteSpacing(collars)), [collars]);
  const [spacing, setSpacing] = useState(null);
  const minSpacing = spacing ?? autoSpacing ?? 0;
  const [rule, setRule] = useState("balanced"), [kappa, setKappa] = useState(PROGRAM_DEFAULTS.kappa);
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0);
  const error = useKeptResult(projectKey, "drill.programError"), setError = (v) => setKept(projectKey, "drill.programError", v);
  const result = useKeptResult(projectKey, "drill.program"), setResult = (v) => setKept(projectKey, "drill.program", v);
  const added = useKeptResult(projectKey, "drill.added"), setAdded = (v) => setKept(projectKey, "drill.added", v);
  const abort = useRef(null);
  const [padsOpen, setPadsOpen] = useState(false), [details, setDetails] = useState(false);
  const resKey = useMemo(() => (result ? ++resultSeq : null), [result]); // #5779 — a new result is brought into view, with the choices folded above it
  const ground = useMemo(() => (terrain ? (x, y) => terrainGroundAt(terrain, x, y) : collarGround(collars, survey)), [terrain, collars, survey]);
  const dipList = useMemo(() => parseDips(dipsText), [dipsText]); // #5136: a typed list is used as typed or refused
  const dips = dipList.dips;
  const dipsBad = dipList.bad.length > 0; // typed tokens are all judged: a non-blank list with no valid dip has bad tokens


  const padName = (p, t = tr) => (p.isNew ? t("New pad {n}", { n: p.n }) : p.holes.length > 1 ? t("{hole} pad (+{n})", { hole: p.holes[0], n: p.holes.length - 1 }) : t("{hole} pad", { hole: p.holes[0] }));
  const addPad = () => {
    if (!Number.isFinite(padE) || !Number.isFinite(padN)) return;
    // TASKS.csv #4274 (Kendal review) — the new pad took the raw ground between the collars at ANY distance, with no word and no z_source (a pad 2.0 km out was accepted, and one 550 m out got
    // 542.18 where the ground is 621.6). Now by the one rule: a typed Elev stands as typed; else the terrain, or the collars' ground within the fixed limit (collarFill.js), else nothing is made up
    let z, zSource;
    if (Number.isFinite(padZ)) { z = padZ; zSource = "typed"; }
    else {
      const j = judgedCollarZ(terrain ? ground : null, terrain ? null : ground, siteSpacing, padE, padN);
      if (j?.far) { setError(tr("No Elev: the nearest collar is {d} away, over {lim}. Type it.", { d: distanceText(j.f.nearestM), lim: distanceText(j.f.farLimM) })); return; }
      if (!j || !Number.isFinite(j.z)) { setError(tr("No elevation there: load a terrain or move the pad.")); return; }
      z = j.z; zSource = j.source;
    }
    setNewPads((l) => [...l, { id: `new:${l.length + 1}`, n: l.length + 1, x: padE, y: padN, z, zSource, holes: [], isNew: true }]);
    setPadE(null); setPadN(null); setPadZ(null); setError(null);
  };

  // the section's inputs as a program keeps them (pads by position: drilled pads' ids follow the collars and shift when one is added)
  const currentInputs = () => ({
    target: target.name || null, targetId: target.id || null, pads: pads.filter((p) => !unticked.has(p.id)).map((p) => ({ x: p.x, y: p.y, z: p.z, isNew: !!p.isNew })), newPads, // #5119 / #5120: the surface's id, each pad's kind
    azStep: Math.max(5, Number(azStep) || PROGRAM_DEFAULTS.azStep), dips: dips.length ? dips : PROGRAM_DEFAULTS.dips, maxLength: Number(maxLength ?? autoMaxLength) || PROGRAM_DEFAULTS.maxLength, type,
    limits: { maxHoles: Number(maxHoles) || PROGRAM_DEFAULTS.maxHoles, perPad: Number(perPad) || 0, maxMetres: Number(maxMetres) || 0, budget: hasRate ? Number(budget) || 0 : 0 }, minSpacing, rule, kappa,
  });
  // TASKS.csv #4269 — when nothing fits, the line says why and what to change (it was in the folded More: 'From 72 candidates (72 twins …)')
  const noFitText = (r) => {
    return tr("No hole fits: {t} of {n} are twins, {b} beyond the drilling.", { t: r.counts?.twins || 0, n: r.candidates, b: r.counts?.beyond || 0 });
  };
  const suggest = () => {
    if (dipsBad) { setError(badDipsText()); return; }
    runWith(currentInputs(), null, pads.filter((p) => !unticked.has(p.id))); // #5120: the pads ticked now, by their ids
  };
  const badDipsText = () => tr("Not valid: {list}.", { list: dipList.bad.join(", ") });
  // TASKS.csv #3962 (P3) — a saved program re-run on today's data, as many holes as it still has to drill: What changed against them
  // #5123 (GS-460): with the grade model and rules it was made with; when they are gone or the data's desurvey method changed, the geologist says so and the version records it
  const rerun = async (prog) => {
    const v = prog.versions[prog.versions.length - 1], left = plannedHoles.filter((h) => h.programId === prog.id && !h.asDrilledHoleId);
    const was = v.scenario || (prog.element ? { element: prog.element, unit: prog.unit } : null);
    const found = was?.sourceId ? sources.find((o) => o.id === was.sourceId && o.element === was.element) : null;
    const src = found || source, u = found ? unitFor(found) : unit, st = found ? stepFor(found) : step;
    const rules = found && was.rules?.cutoff != null ? { ...was.rules } : null;
    const changes = scenarioChanges(was, scenarioOf(src, u, st, rules || {}, method)).filter((k) => !(rules && ["cutoff", "minLength", "maxInternalDilution"].includes(k)));
    if (changes.length) {
      if (!(await askConfirm(tr("Re-run with today's settings?")))) return; // the version records which ones (scenario.changed)
    }
    runWith({ ...prog.inputs, limits: { ...prog.inputs.limits, maxHoles: Math.max(1, left.length) } }, { prog, version: v.n, left }, null, { source: src, unit: u, step: st, rules, changes });
  };

  const runWith = async (inp, rerunOf, padsNow = null, scn = null) => {
    setBusy(true); setError(null); setResult(null); setAdded(null); setProgress(0);
    const ac = new AbortController(); abort.current = ac;
    const done = () => { if (abort.current !== ac) return; setBusy(false); abort.current = null; };
    const job = startProjectJob ? startProjectJob({ label: trRaw("Drill planner"), cancel: () => ac.abort() }) : noJob(trRaw("Drill planner"));
    const stamped = assayStamps.whole(rowsOf(assays)); // #6087: of the assays this run reads
    const sc = scn || { source, unit, step, rules: null, changes: [] }; // #5122 / #5123: the grade model and rules this run uses, kept with its result
    try {
      const found = resolveTarget(closed, inp); // #5119: by id; a gone surface or an ambiguous old name is never an unrestricted search
      if (found.error === "missing") { setError(tr("\"{name}\" is not shown in 3D: show it.", { name: found.name })); return; }
      if (found.error) { setError(tr("Surfaces share \"{name}\": pick one.", { name: found.name })); return; }
      const target = found.surface;
      const prep = await prepare(ac.signal, setError, true, sc.source);
      if (!prep) return;
      const { model, values, points } = prep;
      const rules = sc.rules || rulesOf(values); if (!sc.rules) onCutoff(rules.cutoff);
      const q = target ? buildMeshQuery(target.positions, target.indices) : null;
      const insideOf = q ? (trace) => insideRuns(intervalsInsideMesh(q, trace).intervals) : null;
      const azimuths = []; for (let a = 0; a < 360 - 1e-9; a += inp.azStep) azimuths.push(Math.round(a * 10) / 10);
      const runPads = padsNow || resolveRunPads(inp.pads, inp.newPads, drilledPads, inp.newPads || []).pads; // #5120: the pads ticked now, or a saved program's pads one to one by kind
      const { candidates, outside, capped } = candidateHoles(runPads, { azimuths, dips: inp.dips, maxLength: inp.maxLength, minLength: rules.minLength, insideOf });
      if (capped) { setError(tr("More than {n} candidates: tick fewer pads or a coarser step.", { n: PROGRAM_DEFAULTS.maxCandidates })); return; } // asked, never sampled (design.md 1.3)
      const longest = candidates.reduce((t, c) => Math.max(t, c.length), 0), cap = maxReachBins(4); // #5162: a hole too long to forecast is said before anything runs
      if (longest / sc.step > cap) { setError(tooLongText({ m: Math.floor(longest / sc.step), max: cap, s: Math.ceil(longest / cap * 10) / 10 })); return; }
      if (!candidates.length) { setError(target ? tr("No hole crosses \"{name}\" for {m} m: add a nearer pad or allow longer holes.", { name: target.name, m: fmt(rules.minLength) }) : tr("Tick at least one pad.")); return; }
      const drilledPts = { x: Float64Array.from(points, (p) => p.x), y: Float64Array.from(points, (p) => p.y), z: Float64Array.from(points, (p) => p.z), ids: points.map((p) => String(p.hole_id)) };
      const searchRadius = sc.source.searchRadiusM || model.vg.range;
      const r = await runProgram({ kind: "program", model, candidates, rules, opts: { rule: inp.rule, kappa: inp.kappa, step: sc.step, searchRadius, minSpacing: inp.minSpacing, rates, type: inp.type, pads: Object.fromEntries(runPads.map((p) => [p.id, { isNew: !!p.isNew }])), drilled: drilledPts, limits: inp.limits } }, { signal: ac.signal, onProgress: (f) => setProgress(0.8 * f) });
      // the holes' predictions from the drilling alone (200 runs), the ones the table shows and each hole keeps
      const byId = new Map(candidates.map((c) => [c.id, c]));
      const holes = r.chosen.map((h) => ({ id: h.id, trace: byId.get(h.id).trace, inside: byId.get(h.id).inside })); // #5117: each hole's own target intervals
      const preds = holes.length ? await runPlanner({ kind: "predict", model, holes, rules, opts: { step: sc.step, searchRadius } }, { signal: ac.signal, onProgress: (f) => setProgress(0.8 + 0.2 * f) }) : {};
      const changed = rerunOf ? whatChanged(rerunOf.left, r.chosen) : null;
      const stamp = dataStamp(await stamped, collars);
      done(); if (!(await landed(job))) return; // #5337 — into the project it started in; nothing awaited from here to the writes
      const toes = Object.fromEntries(r.chosen.map((h) => { const t = byId.get(h.id).trace; return [h.id, t[t.length - 1]]; })); // #5124: where a changed design now ends
      setResult({ ...r, stamp, preds, rules, model, values, inputs: inp, scenario: scenarioOf(sc.source, sc.unit, sc.step, rules, method), src: sc.source, unit: sc.unit, step: sc.step, toes, rerunOf, changed, candidates: candidates.length, outside, capped, target: target?.name || null, money: r.chosen.some((h) => h.money), padNames: Object.fromEntries(runPads.map((p) => [p.id, padName(p)])), padShort: Object.fromEntries(runPads.map((p) => [p.id, p.isNew ? padName(p) : p.holes[0]])), padZSource: Object.fromEntries(runPads.map((p) => [p.id, padZSource(p)]).filter(([, s]) => s)), padEnglish: Object.fromEntries(runPads.map((p) => [p.id, padName(p, english)])), type: inp.type });
      if (rerunOf) { // the re-run is the program's next version, said with what it changed
        const v = { n: rerunOf.prog.versions.length + 1, date: new Date().toISOString(), stamp, scenario: { ...scenarioOf(sc.source, sc.unit, sc.step, rules, method), ...(sc.changes?.length ? { changed: sc.changes } : {}) }, holes: r.chosen.map((h) => ({ order: h.order, x: h.x, y: h.y, azimuth: h.azimuth, dip: h.dip, length: h.length, score: h.score })), changes: { keep: changed.keep.length, drop: changed.drop.length, add: changed.add.length } };
        setDrillPrograms((ps) => ps.map((p) => (p.id === rerunOf.prog.id ? { ...p, versions: [...p.versions, v] } : p)));
      }
    } catch (e) {
      if (!e?.cancelled) setError(e?.message || String(e));
    } finally { job.end(); done(); }
  };

  // the hole names the project's own series gives, one after another; each hole's from the holes nearest to it (#6000)
  const namesFor = (rows) => programNames(rows.map(({ h }) => h), collars, plannedHoles);
  // a hole's reason, from the numbers the program kept (program.js facts): how far the nearest drilled hole is, how little the model knows there;
  // "near known grade" only within half the variogram's range of a drilled hole (live: "near" at 64 m read wrong)
  const why = (h, t = tr) => {
    const f = h.facts, p = Math.round((f.pHit || 0) * 100);
    if (!f.nearestHole) return t("Far from the drilling: the model knows little there.");
    if (f.unknown != null && f.unknown >= 0.6) return t("Into ground the model knows little, {m} m from {hole}.", { m: f.nearestM, hole: f.nearestHole });
    if (f.pHit >= 0.6 && f.nearestM <= (result?.model?.vg?.range || Infinity) / 2) return t("Near known grade, {m} m from {hole}: a {p} % chance of an intercept.", { m: f.nearestM, hole: f.nearestHole, p });
    return t("Between holes, {m} m from {hole}: a {p} % chance of an intercept.", { m: f.nearestM, hole: f.nearestHole, p });
  };
  const money = (v) => (result?.money ? moneyText(cur, Math.round(v).toLocaleString()) : tr("{v} m", { v: Math.round(v).toLocaleString() }));
  const rows = result ? result.chosen.map((h, i) => ({ h, i, pred: result.preds[h.id] })) : [];
  const above = result ? Math.max(0, result.line) : 0;

  const addHoles = (n, only = null) => {
    if (metresBlock()) return; // TASKS.csv #5362
    if (!result || !n) return;
    const pick = (only ? rows.filter(({ h }) => only.has(h.id)) : rows.slice(0, n)), names = namesFor(pick);
    const stamp = modelStamp(result.src, result.model, result.values), date = new Date().toISOString(); // #5122: the grade model the run was made with, not the one picked since
    const programId = result.rerunOf?.prog.id || `prog_${Date.now().toString(36)}`;
    try { undoCheckpoint?.(); } catch { /* no history */ }
    const ids = [];
    pick.forEach(({ h, pred }, k) => {
      const hole = { name: names[k], x: h.x, y: h.y, z: h.z, azimuth: h.azimuth, dip: h.dip, length: h.length, type: result.type || "", programId, status: "proposed", ...(result.padZSource?.[h.pad] ? { zSource: result.padZSource[h.pad] } : {}) /* #4274 */, notes: english("Suggested by the drill program ({rule}, #{n}): {why}", { rule: ruleName(result.rule, english), n: h.order, why: why(h, english) }), origin: programOrigin({ model: (storeAll.voxelModels || []).find((m) => m.id === result.src.id), name: result.src.name, element: result.src.element, cutoff: result.rules.cutoff, unit: result.unit, number: h.order, count: rows.length }, date) /* #6001 */ };
      ids.push(addPlannedHole({ ...hole, ...(pred ? { prediction: predictionRecord(pred, { source: result.src, model: result.model, rules: result.rules, hole, stamp, date }) } : {}) }));
    });
    // TASKS.csv #3962 (P3) — the program kept with the project: its inputs and its versions (the holes chosen, the data stamp), so it can be re-run
    if (!result.rerunOf) setDrillPrograms((ps) => [...ps, { id: programId, date, element: result.src.element, unit: result.unit, rule: result.rule, kappa: result.kappa, inputs: result.inputs,
      versions: [{ n: 1, date, stamp: result.stamp /* #6087: the data the run read, not the data now */, scenario: result.scenario, holes: pick.map(({ h }, k) => ({ plannedId: ids[k], order: h.order, x: h.x, y: h.y, azimuth: h.azimuth, dip: h.dip, length: h.length, score: h.score })) }] }]);
    try { undoCheckpoint?.(trRaw("Add the suggested drill program")); } catch { /* no history */ }
    setAdded({ n: pick.length, first: names[0], last: names[names.length - 1] });
  };
  const ruleName = (k, t = trRaw) => ({ balanced: t("Balanced"), hit: t("Most likely to hit"), metal: t("Most metal found"), learn: t("Learn the most") }[k]);

  const exportCsv = () => {
    if (!result) return;
    const content = programCsvText({ rows, names: namesFor(rows), above, money: result.money, cur, unit: result.unit, type: result.type, why: (h) => why(h, english), padName: (id) => result.padEnglish[id] || id,
      rule: result.rule, ruleName: ruleName(result.rule, english), kappa: result.kappa, source: result.src, model: result.model, rules: result.rules, step: result.step, target: result.target, version: APP_VERSION, epsg: stampEpsg(project) });
    saveFile({ suggestedName: `drill_program_${result.src.element}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content });
  };

  const off = busy || busyElsewhere || !!metresBlock(); // TASKS.csv #5362
  const ticked = pads.filter((p) => !unticked.has(p.id)).length, n = result?.chosen.length || 0, shownUnit = result ? gradeUnitLabel(result.src.element, result.unit) : "";
  const whole = (h) => (result.money ? tr("#{n} from {pad}: az {a}° / dip {d}° / {L} m, {cost} (total {cum})", { n: h.order, pad: result.padNames[h.pad] || h.pad, a: h.azimuth, d: h.dip, L: h.length, cost: money(h.cost), cum: money(h.cumCost) }) : tr("#{n} from {pad}: az {a}° / dip {d}° / {L} m (total {cum})", { n: h.order, pad: result.padNames[h.pad] || h.pad, a: h.azimuth, d: h.dip, L: h.length, cum: money(h.cumCost) }));
  return (
    <div data-drill-program="" hidden={hidden}>
      <StepPane id="program" label={tr("Drill program")} column needsMetres
        fold={<><b>{ruleName(result?.rule || rule)}</b> <span><bdi>{(result?.src || source).element}</bdi> · {tr("up to {n}", { n: result?.inputs?.limits?.maxHoles ?? maxHoles })}</span></>}
        steps={[
          { key: "model", label: tr("Target"), body: (<div className="tl-pair">
            {modelField}
            <label className="tl-field"><span>{tr("Target")}</span><div className="tl-box"><select value={target.id} onChange={(e) => setTarget({ id: e.target.value, name: closed.find((s) => s.id === e.target.value)?.name || "" })} disabled={off}>
              <option value="" title={tr("Anywhere the model reaches")}>{tr("Anywhere")}</option>
              {closed.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div></label>
          </div>) },
          { key: "rule", label: tr("Rule"), body: (<>
            <div className="tl-pics-four"><PictureChoice label={tr("Rule")} options={ruleOptions().map((o) => [...o, off])} value={rule} onChange={setRule} /></div>
            {rule === "balanced" && <div className="tl-slider">
              <input type="range" min={0} max={2} step={0.25} value={kappa} onChange={(e) => setKappa(Number(e.target.value))} disabled={off} aria-label={tr("Balance")} aria-valuetext={`κ ${kappa}`} title={`κ ${kappa}`} style={{ "--at": `${50 * kappa}%` }} />
              <div className="tl-line"><small>{tr("Known grade")}</small><small>{tr("Unknown")}</small></div>
            </div>}
          </>) },
          { key: "pads", label: tr("Pads"), body: (<>
            <div className="tl-pair">
              <StepBox label={tr("Holes, up to")} value={maxHoles} min={1} max={100} onChange={(v) => setMaxHoles(v ?? 1)} disabled={off} />
              <div className="tl-field"><span>{tr("Pads")}</span><button type="button" data-btn-own="" className="tl-box tl-box--open" aria-expanded={padsOpen} aria-label={tr("Pads: {k} of {n} ticked", { k: ticked, n: pads.length })} onClick={() => setPadsOpen(!padsOpen)}><bdi>{tr("{k} of {n}", { k: ticked, n: pads.length })}</bdi><RightMark /></button></div>
            </div>
            {padsOpen && <div className="sp-stack">
              <div style={{ ...small, maxHeight: 160, overflowY: "auto" }}>
                {pads.map((p) => (
                  <label key={p.id} style={{ display: "flex", gap: 6, alignItems: "center", minHeight: 22 }}>
                    <input type="checkbox" checked={!unticked.has(p.id)} onChange={(e) => setUnticked((s) => { const n = new Set(s); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n; })} disabled={off} />
                    <span>{padName(p)}{p.isNew && Number.isFinite(p.z) ? ` · ${tr("Elev")} ${Math.round(p.z * 10) / 10} m` : ""}</span>{/* #4274 — the new pad's Elev is shown when it is added */}
                  </label>))}
              </div>
              <div className="tl-pair" style={{ alignItems: "end" }}>
                <UnitBox label={tr("New pad E")} value={padE ?? ""} onChange={setPadE} disabled={off} />
                <UnitBox label={tr("New pad N")} value={padN ?? ""} onChange={setPadN} disabled={off} />
                <UnitBox label={tr("New pad Elev")} value={padZ ?? ""} onChange={setPadZ} disabled={off} />
                <button type="button" onClick={addPad} disabled={off || !Number.isFinite(padE) || !Number.isFinite(padN)} className="gs-btn" style={{ width: "100%", justifyContent: "center" }}>{tr("Add pad")}</button>
              </div>
            </div>}
          </>) },
        ]}
        fineTune={<>
          <AdvancedFold summary={tr("Fine-tune…")} style={{ marginBottom: 0 }} data-fine-tune="program" note={<bdi>{tr("angles, lengths, budget")}</bdi>}><div className="sp-stack">
            {ruleFields}
            <div className="tl-pair">
              <UnitBox label={tr("Azimuth step (°)")} value={azStep} min={5} max={180} onChange={(v) => setAzStep(v ?? PROGRAM_DEFAULTS.azStep)} disabled={off} />
              <StepBox label={tr("Max. length (m)")} value={maxLength ?? autoMaxLength} suggested={maxLength == null} min={10} onChange={setMaxLength} disabled={off} />
            </div>
            <label className="tl-field"><span>{tr("Dips (°)")}</span><div className="tl-box"><input dir="ltr" value={dipsText} onChange={(e) => setDipsText(e.target.value)} disabled={off} aria-invalid={dipsBad || undefined} placeholder={PROGRAM_DEFAULTS.dips.join(", ")} /></div>{dipsBad && <span role="alert" style={{ color: "var(--color-danger-fg)" }}>{badDipsText()} <button type="button" className="gs-btn gs-btn--sm" onClick={() => setDipsText(PROGRAM_DEFAULTS.dips.join(", "))} disabled={off} style={{ width: "auto" }}>{tr("Reset")}</button></span>}{/\d,\d/.test(dipsText) && <span role="note" style={{ color: "var(--color-warn-text)" }}>{tr("Write -62.5 with a point.")}</span> /* TASKS.csv #4287 (3): -62,5 ran as -62 and 5 (dropped) with no word */}</label>
            <div className="tl-pair">
              <label className="tl-field"><span>{tr("Hole type")}</span><div className="tl-box"><input list="drill-program-types" value={type} onChange={(e) => setType(e.target.value)} disabled={off} /></div>
                <datalist id="drill-program-types">{collarHoleTypes(collars).map((t) => <option key={t} value={t} />)}</datalist></label>
              <StepBox label={tr("Holes per pad")} value={perPad} min={1} onChange={(v) => setPerPad(v ?? 1)} disabled={off} />
              <UnitBox label={tr("Max. metres")} value={maxMetres ?? ""} placeholder={tr("none")} onChange={setMaxMetres} disabled={off} />
              <UnitBox label={tr("Budget ($)")} value={budget ?? ""} placeholder={hasRate ? tr("none") : tr("no rate set")} title={hasRate ? undefined : tr("No drilling rate: compared per metre.")} onChange={setBudget} disabled={off || !hasRate} />
              <UnitBox label={acrossLabel(tr("Min. spacing (m)"))} value={minSpacing || ""} placeholder={tr("none")} onChange={(v) => setSpacing(v == null ? 0 : Math.max(0, v))} disabled={off} />
            </div>
          </div></AdvancedFold>
          {error && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{error}</div>}
          {busy && <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
            <span style={{ flex: 1 }} role="status">{tr("Suggesting… {p} %", { p: Math.round(progress * 100) })}</span>
            <button type="button" onClick={() => abort.current?.abort()} className="gs-btn gs-btn--sm" style={{ width: "auto" }}>{tr("Cancel")}</button>
          </div>}
        </>}
        action={busy ? null : { label: tr("Suggest a program"), onClick: suggest, disabled: off || dipsBad, icon: <WandIcon size={17} /> }}
        result={{ key: resKey, body: result && (n ? <PanelFigures tiles={[
          [tr("Holes"), n],
          [tr("Metres"), <>{Math.round(result.chosen[n - 1].cumMetres).toLocaleString()} <small style={{ display: "inline", fontWeight: 400 }}>m</small></>],
          result.money && [tr("Cost"), money(result.chosen[n - 1].cumCost)], /* TASKS.csv #4287 (2): no rate, no cost */
          [tr("Expected grade × metres"), large(rows.reduce((t, r) => t + (r.pred?.gtMean || 0), 0))],
          [tr("Expected holes with an intercept"), fmt(rows.reduce((t, r) => t + (r.pred?.pHit || 0), 0))],
        ]} /> : <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{noFitText(result)}</div>),
        after: result && (<>
      {result?.changed && (
        <div data-what-changed="" role="status" className="tl-card" style={{ gap: 4, fontSize: "var(--font-size-xs)", color: "var(--color-text)", lineHeight: 1.5 }}>
          <div style={{ fontWeight: 600 }}>{tr("What changed (version {n})", { n: result.rerunOf.prog.versions.length + 1 })}</div>
          {result.changed.keep.length > 0 && <div>{tr("Still suggested: {list}.", { list: result.changed.keep.map((k) => `${k.hole.name} (#${k.order})`).join(", ") })}</div>}
          {result.changed.drop.length > 0 && <div style={{ color: "var(--color-warn-text)" }}>{tr("Consider dropping: {list}.", { list: result.changed.drop.map((h) => h.name).join(", ") })}</div>}
          {result.changed.add.length > 0 && <div>{tr("Consider adding: {list}.", { list: result.changed.add.map((c) => { const e = result.toes?.[c.id]; return e ? tr("#{n} {pad} {a}° / {d}° / {L} m, {e} E, {nn} N, {z} Elev", { n: c.order, pad: result.padNames[c.pad] || "", a: c.azimuth, d: c.dip, L: c.length, e: Math.round(e.x), nn: Math.round(e.y), z: Math.round(e.z) }) : `#${c.order} ${result.padNames[c.pad] || ""} ${c.azimuth}° / ${c.dip}°`; }).join(", ") })}</div>}
          {result.changed.add.length > 0 && <button type="button" onClick={() => addHoles(1, new Set(result.changed.add.map((c) => c.id)))} className="gs-btn gs-btn--sm" style={{ width: "100%", marginTop: 4 }}>{tr(result.changed.add.length === 1 ? "Add the new one" : "Add the {n} new ones", { n: result.changed.add.length })}</button>}
        </div>
      )}
          {n > 0 && <div className="tl-card" data-program-result=""><ProgramRows rows={rows} above={above} padOf={(h) => result.padShort?.[h.pad] || result.padNames[h.pad] || h.pad} whole={whole} why={why} /></div>}
          <Squares items={[ /* a re-run adds only its new holes, from What changed */
            n > 0 && !result.rerunOf && { id: "all", Icon: Plus, label: tr("Add all {n}", { n }), onClick: () => addHoles(n) },
            n > 0 && !result.rerunOf && above > 0 && above < n && { id: "above", Icon: AboveIcon, label: tr("Add above line"), title: tr("Add the {n} above the line", { n: above }), onClick: () => addHoles(above) },
            n > 0 && !result.rerunOf && { id: "csv", Icon: Download, label: tr("CSV"), title: tr("Export the program (CSV)"), onClick: exportCsv },
            { id: "details", Icon: DetailsIcon, label: tr("Details"), onClick: () => setDetails(!details), on: details },
          ]} />
          {added && <div role="status" style={small}>{tr(added.n === 1 ? "Added {first}." : "Added {first} to {last}.", added)}</div>}
          {details && <details open><summary style={{ display: "none" }} /><div data-program-details="" className="tl-card" style={small}>
            <div>{tr("Suggests holes from the pads, the best value per $ first, each chosen as if the ones before it were drilled. A suggestion: you decide.")}</div>
            <div>{tr("{symbol} ≥ {cutoff} {unit}, dilution ≤ {dil} m, min {min} m", { symbol: result.src.element, cutoff: fmt(result.rules.cutoff), unit: shownUnit, dil: fmt(result.rules.maxInternalDilution), min: fmt(result.rules.minLength) })}</div>
            <div>{tr("From {c} candidates ({t} twins, {b} beyond the drilling).", { c: result.candidates, t: result.counts.twins, b: result.counts.beyond })}{result.outside > 0 && " " + tr("{n} never crossed the target.", { n: result.outside })}</div>
            {!result.money && <div>{tr("No drilling rate: compared per metre.")}</div>}
          </div></details>}
        </>) }} />
      {programs.length > 0 && (
        <div data-drill-programs="" className="tl-card" style={{ marginTop: 10, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>
          {programs.slice(-3).reverse().map((prog) => {
            const mine = plannedHoles.filter((h) => h.programId === prog.id), drilledN = mine.filter((h) => h.asDrilledHoleId).length, v = prog.versions[prog.versions.length - 1];
            // TASKS.csv #3962 (P5) — suggested by an AI app (run_drill_planner) and not added yet: added here in one Undo step, as add_program_holes does
            if (prog.scenario && mine.length === 0) return (
              <div key={prog.id} data-drill-program-row="" style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
                <span style={{ flex: 1 }}>{tr(v.holes.length === 1 ? "Program of {date} by {by}: {n} hole suggested, not added." : "Program of {date} by {by}: {n} holes suggested, not added.", { date: shownDay(prog.date), by: prog.by || "?", n: v.holes.length })}</span>
                <button type="button" disabled={off} onClick={() => { try { undoCheckpoint?.(); } catch { /* no history */ } add_program_holes({ program_id: prog.id, holes: "all" }, { ...storeAll, plannedHoles }); try { undoCheckpoint?.(trRaw("Add the suggested drill program")); } catch { /* no history */ } }} className="gs-btn gs-btn--sm" style={{ width: "auto" }}>{tr("Add")}</button>
              </div>);
            return (
              <div key={prog.id} data-drill-program-row="" style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4 }}>
                <span style={{ flex: 1 }}>{tr(mine.length === 1 ? "Program of {date}: {n} hole, {k} drilled." : "Program of {date}: {n} holes, {k} drilled.", { date: shownDay(prog.date), n: mine.length, k: drilledN })}
                  {stampNow == null && <>{" "}<CheckingAssays /></>}
                  {stampNow != null && v.stamp !== stampNow && <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("New data since.")}</span>}
                  {v.stamp === stampNow && v.scenario?.method && method && v.scenario.method !== method && <span style={{ color: "var(--color-warn-text)" }}>{" "}{tr("Desurvey method changed.")}</span> /* #5135: a method-only change is not new data */}</span>
                <button type="button" onClick={() => rerun(prog)} disabled={off || !mine.length || drilledN === mine.length} className="gs-btn gs-btn--sm" style={{ width: "auto" }}>{tr("Re-run")}</button>
              </div>);
          })}
        </div>
      )}
    </div>
  );
}
