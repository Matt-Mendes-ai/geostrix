// TASKS.csv #5216 (usability phase 5, slice 1; design note Review data\Usability phase 5 5216\design-note.md) — project-aware next-step suggestions. Local, deterministic checks of
// what the project holds name ONE useful next action, with its evidence, what the check assumes and what it cannot know. Pure: no React, no clock, no random, no network, no
// storage, no heavy library. A check is a function of the store's references only, memoized on them (as guideFacts is), so an import, an Undo and a project switch change the
// answer with no event wiring; dismissals live in nextStepsPrefs.js. A suggestion only POINTS at a Tasks row's route: it never changes the project. Loaded with the Tasks list
// (a lazy chunk), so it is not startup JavaScript.
// The first slice reads counts and flags only (a scan of the collars stops at the first hole with an attitude): the big tables (survey, logs, assays) are never read row by row,
// which a test checks on a 3,000-hole project. The heavier checks (a pass over the logs, the cached Data QC summary) are the next slice.
import { t as tr } from "./i18n.js";
import { taskRows } from "./startChecklistTasks.js";

export const GROUPS = ["prerequisite", "hygiene", "task", "housekeeping"];
// the fixed line for any check about a model or an estimate (none in this slice; a test pins the rule). The why() lines are English keys, not tr() calls here: the Why fold translates them where it draws them (as guideSteps' titles are), so they are text behind More
export const MODEL_LINE = () => "A model is a hypothesis. A resource estimate needs a qualified person and a reporting standard."; // English key: translated where drawn

const n = (a) => Number(a?.length) || 0;
const fin = (v) => v != null && v !== "" && Number.isFinite(Number(v));
const FIGURE = new Set(["image", "viewport", "drillplan", "table", "samplestable"]); // what a Layout page holds when it has a figure on it (the starter page has a title, north arrow, scale bar and credit)

// ---- the facts: one memoized read of the few things the checks need
const KEYS = ["collars", "survey", "sections", "layoutPages", "project", "rasters", "mapLayers", "boundaries", "surfaceSamples", "voxelModels"];
let memo = null;
export const clearNextFacts = () => { memo = null; }; // tests
export function nextFacts(s = {}) {
  if (memo && KEYS.every((k) => memo.refs[k] === s[k])) return memo.facts;
  const collars = s.collars || [];
  let attitude = false; // a hole with an azimuth and a dip: holes without are drawn vertical on purpose, so "no survey" asks for nothing then
  for (let i = 0; i < collars.length && !attitude; i++) attitude = fin(collars[i]?.azimuth) && fin(collars[i]?.dip);
  const facts = {
    holes: n(collars), attitude, stations: n(s.survey), sections: n(s.sections),
    figure: (s.layoutPages || []).some((p) => (p?.elements || []).some((e) => FIGURE.has(e?.type))),
    other: n(s.rasters) + n(s.mapLayers) + n(s.boundaries) + n(s.surfaceSamples) + n(s.voxelModels),
    crsUnset: s.project?.crsSet === false && !s.project?.localGrid,
  };
  memo = { refs: Object.fromEntries(KEYS.map((k) => [k, s[k]])), facts };
  return facts;
}

// ---- the checks. id; group (the order of choosing); row: the Tasks row whose label, verb and route it shares (act overrides the route); tasks: the chosen tasks that pull it
// forward inside its group; fires(facts); evidence(facts, rows) = the line you see (the Tasks words); sig(facts) = what the dismissal remembers (it changes when the evidence does);
// why() = the three short lines behind "Why": what it read, what it assumes, what it does not cover.
const holesWords = (rows) => rows.view.status; // "559 holes": the Tasks words
export const CHECKS = [
  { id: "empty", group: "prerequisite", row: "import", tasks: ["import"], fires: (f) => f.holes === 0 && f.other === 0, evidence: (f, r) => r.view.status, sig: (f) => `${f.holes}|${f.other}`,
    why: () => ({ based: "Whether any holes, maps or samples are loaded.", assumes: "You want drilling data; a project of maps alone is fine.", doesnt: "It stops as soon as anything is loaded." }) },
  { id: "crs", group: "prerequisite", row: "maps", tasks: ["maps"], fires: (f) => f.holes > 0 && f.crsUnset, evidence: (f, r) => `${holesWords(r)} · ${r.maps.status}`, sig: (f) => `${f.holes}|${f.crsUnset}`,
    why: () => ({ based: "The project's coordinate system and its holes.", assumes: "The placeholder EPSG:3156 is not a choice.", doesnt: "It can't tell your zone from the numbers. Choosing one only labels them." }) },
  { id: "survey", group: "prerequisite", row: "import", tasks: ["import", "view"], fires: (f) => f.holes > 0 && f.attitude && f.stations === 0, evidence: (f, r) => `${holesWords(r)} · ${tr("No survey")}`, sig: (f) => `${f.holes}|${f.stations}`,
    why: () => ({ based: "The holes' azimuth and dip, and the survey stations.", assumes: "Holes are drawn straight from the collar's azimuth and dip.", doesnt: "That is right for short holes, wrong for long deviated ones." }) },
  { id: "sections", group: "task", row: "sections", tasks: ["sections"], fires: (f) => f.holes > 0 && f.sections === 0, evidence: (f, r) => `${holesWords(r)} · ${tr("No section")}`, sig: (f) => `${f.holes}|${f.sections}`,
    why: () => ({ based: "The holes and the sections drawn.", assumes: "A section needs no logs or assays.", doesnt: "It doesn't know where you want one." }) },
  { id: "layout", group: "task", row: "maps", act: [["menu", "module-layout"]], btn: "Open", tasks: ["maps", "export"], fires: (f) => f.sections > 0 && !f.figure,
    evidence: (f) => `${tr(f.sections === 1 ? "{n} section" : "{n} sections", { n: f.sections })} · ${tr("No page")}`, sig: (f) => `${f.sections}|${f.figure}`,
    why: () => ({ based: "The sections drawn and what the Layout pages hold.", assumes: "You want to share a section as a page.", doesnt: "A page is a copy at a scale; the section stays editable." }) },
];

// store, { objective: the chosen task id, hidden: (id, sig) => bool, off: Set of switched-off ids, guideOpen } ->
//   { step: the ONE suggestion or null, pending: every check that fires (in order), hidden: ids set aside by Not now / Don't suggest }
// step: { id, group, row, tasks, label, evidence, sig, why (a function), act, btn }
export function nextSteps(store = {}, { objective = null, hidden = null, off = null, guideOpen = false, checks = CHECKS } = {}) { // checks: a test passes its own list
  const f = nextFacts(store), live = checks.filter((c) => c.fires(f));
  const rank = (c) => GROUPS.indexOf(c.group) * 10 + (c.group === "task" && objective && c.tasks.includes(objective) ? 0 : 5);
  const order = live.map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
  const rows = Object.fromEntries(taskRows(store).map((r) => [r.id, r]));
  const make = (c) => {
    const r = rows[c.row], sig = c.sig(f);
    return { id: c.id, group: c.group, row: c.row, tasks: c.tasks, label: r.label, evidence: c.evidence(f, rows), sig, why: c.why, model: !!c.model, act: c.act || r.act, btn: c.btn || r.btn };
  };
  const pending = order.map(make);
  const gone = pending.filter((p) => off?.has?.(p.id) || hidden?.(p.id, p.sig));
  const goneIds = new Set(gone.map((p) => p.id));
  return { step: guideOpen ? null : pending.find((p) => !goneIds.has(p.id)) || null, pending, hidden: gone.map((p) => p.id) };
}
export const nextStep = (store, opts) => nextSteps(store, opts).step;
