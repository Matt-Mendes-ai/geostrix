// TASKS.csv #4093 (AI app access, batch 5, piece D) — level_surveys: the Level surveys dialog's own method rules and Write, driven with the choices the call names. The dialog is stood in for here (its
// state, setters and write, with levelling's real rules for which method is allowed); the real dialog is run in the live check. Every project here is made up.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { levelAction } from "../src/components/useMcpLevelling.js";
import { runChange } from "../src/lib/mcpActions.js";
import { levelledSymbol, MIN_TIES, MIN_STAT } from "../src/lib/levelling.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const defs = JSON.parse(read("../electron/mcpToolDefs.json")), by = Object.fromEntries(defs.map((d) => [d.name, d]));
const sleep = async () => {};

function dialog({ ties = { ok: true, n: 14, factor: 1.3512, low: 1.1, high: 1.7, huber: { a: 0.1, b: 0.9 } }, stats = { ok: true }, existing = [], surveys = [{ key: "project samples", count: 80 }, { key: "Public 2012", count: 120 }, { key: "Lab B", count: 30 }] } = {}) {
  const st = { medium: "soil", symbol: "Cu", column: "source", refPick: "", surPick: "", radiusM: 25, methodPick: null, msg: "old", wrote: null, closed: false, samples: [], elements: [] };
  const media = ["rock chip", "soil"], elements = [{ symbol: "Cu", unit: "ppm" }, { symbol: "Zn", unit: "ppm" }], columns = ["source", "year"];
  const api = {
    setMedium: (m) => { st.medium = m; }, setSymbol: (x) => { st.symbol = x; }, setColumn: (c) => { st.column = c; }, setRefPick: (k) => { st.refPick = k; }, setSurPick: (k) => { st.surPick = k; }, setRadiusM: (r) => { st.radiusM = r; },
    setMethodPick: (m) => { st.methodPick = m; }, setMsg: (m) => { st.msg = m; }, onClose: () => { st.closed = true; }, levelledSymbol, MIN_TIES, MIN_STAT,
  };
  const g = () => {
    const keys = surveys.map((x) => x.key);
    const reference = keys.includes(st.refPick) ? st.refPick : keys.includes("project samples") ? "project samples" : keys[0];
    const survey = keys.includes(st.surPick) && st.surPick !== reference ? st.surPick : keys.find((k) => k !== reference);
    const fit = { ties, stats, nReference: 80, nSurvey: 120 };
    const canTies = !!ties.ok, canStat = !!stats.ok, canHuber = !!ties.huber;
    const method = st.methodPick === "quantile" && canStat ? "quantile" : st.methodPick === "huber" && canHuber ? "huber" : canTies ? "ties" : null;
    const col = levelledSymbol(st.symbol);
    return { ...st, ...api, surfaceSamples: st.samples.length ? st.samples : [{ medium: "soil", values: { Cu: 5 }, attrs: {} }], surfaceElements: [...elements, ...existing.map((s) => ({ symbol: s }))], elements, media, columns, surveys, reference, survey, fit, method, canTies, canStat, canHuber,
      preview: method ? { reference: { median: 40.2 }, before: { median: 31.1 }, after: { median: 42.0 } } : null,
      write: () => { st.wrote = { col, method, reference, survey, medium: st.medium, radiusM: st.radiusM }; st.samples = [{ medium: st.medium, values: { [col]: 1 }, attrs: { [`${col}_basis`]: "reference survey: value as reported" } }, { medium: st.medium, values: { [col]: 2 }, attrs: { [`${col}_basis`]: "levelled" } }, { medium: st.medium, values: { [col]: 3 }, attrs: { [`${col}_basis`]: "levelled" } }, { medium: "rock chip", values: { [col]: 9 }, attrs: {} }]; } };
  };
  return { st, g };
}
const run = (d, a) => levelAction(d.g, a, { sleep });

test("level_surveys: the choices go in, the dialog's own method decides, Write is pressed, the numbers come back; the dialog is closed", async () => {
  const d = dialog();
  const r = await run(d, { element: "zn", medium: "SOIL", reference: "project samples", survey: "Public 2012", radius_m: 40 });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual([r.changed, r.name, r.element, r.medium, r.column, r.reference, r.survey, r.method], ["calculated element", "Zn_lev", "Zn", "soil", "source", "project samples", "Public 2012", "ties"]);
  assert.deepEqual([r.tie_sites, r.factor, r.factor_low, r.factor_high, r.median_before, r.median_after, r.median_reference], [14, 1.351, 1.1, 1.7, 31.1, 42, 40.2]);
  assert.deepEqual([r.levelled_samples, r.reference_samples], [2, 1], "counted in the sample type written, by the basis column");
  assert.deepEqual([d.st.symbol, d.st.radiusM, d.st.wrote.method, d.st.wrote.reference, d.st.wrote.survey, d.st.closed], ["Zn", 40, "ties", "project samples", "Public 2012", true]);
  // defaults: the dialog's own (the project's samples as the reference, the first other survey)
  const e = dialog(); const r2 = await run(e, {});
  assert.equal(r2.ok, true); assert.deepEqual([r2.reference, r2.survey, r2.name], ["project samples", "Public 2012", "Cu_lev"]);
  // huber on the same ties
  const h = dialog(); const r3 = await run(h, { method: "huber" });
  assert.equal(r3.method, "huber"); assert.equal(h.st.methodPick, "huber");
});

test("level_surveys: quantile matching only when asked, labelled statistical; ties and the other methods refused with the dialog's reasons", async () => {
  const none = { ok: false, n: 2, huber: null }; // too few shared sites
  let d = dialog({ ties: none });
  let r = await run(d, {});
  assert.equal(r.ok, false); assert.match(r.error, new RegExp(`2 shared site\\(s\\) between 'project samples' and 'Public 2012'; ${MIN_TIES} needed\\. A larger 'radius_m' finds more; 'quantile' is the statistical fallback`));
  assert.equal(d.st.wrote, null, "nothing written");
  r = await run(dialog({ ties: none }), { method: "quantile" });
  assert.equal(r.ok, true); assert.equal(r.method, "quantile"); assert.match(r.warning, /statistical quantile matching assumes both surveys sampled the same population/); assert.equal(r.tie_sites, undefined);
  r = await run(dialog({ ties: none, stats: { ok: false } }), { method: "quantile" });
  assert.match(r.error, new RegExp(`Quantile matching needs ${MIN_STAT} measured samples in each survey \\(here 80 and 120\\)`));
  r = await run(dialog({ ties: { ok: true, n: 9, factor: 1.2, low: 1, high: 1.4, huber: null } }), { method: "huber" });
  assert.match(r.error, /Huber line needs more shared sites/);
  assert.match((await run(dialog(), { method: "regression" })).error, /'method' is 'ties'/);
  assert.match((await run(dialog(), { radius_m: 0 })).error, /'radius_m' is the distance in metres/);
});

test("level_surveys: unknown names are listed; one survey only, the same survey twice, and a levelled column already there are refused; nothing is replaced", async () => {
  assert.match((await run(dialog(), { medium: "stream" })).error, /No sample type 'stream'\. The types: 'rock chip', 'soil'/);
  assert.match((await run(dialog(), { element: "Au" })).error, /No element 'Au' to level\. The elements: Cu, Zn/);
  assert.match((await run(dialog(), { column: "lab" })).error, /'lab' does not tell surveys apart here\. The columns: 'source', 'year'/);
  assert.match((await run(dialog(), { survey: "Nope" })).error, /No survey 'Nope' under 'source' in soil\. The surveys: 'project samples', 'Public 2012', 'Lab B'/);
  assert.match((await run(dialog({ surveys: [{ key: "project samples", count: 80 }] }), {})).error, /One survey under this column/);
  assert.match((await run(dialog(), { reference: "Lab B", survey: "Lab B" })).error, /must be two different surveys/);
  const used = dialog({ existing: ["Cu_lev"] });
  const r = await run(used, {});
  assert.equal(r.ok, false); assert.match(r.error, /'Cu_lev' already exists: GeoStrix does not replace a levelled column/); assert.equal(used.st.wrote, null);
  assert.match((await levelAction(() => ({ surfaceSamples: [], elements: [] }), {}, { sleep })).error, /no surface samples to level/);
});

function standIn(replyFor) {
  if (!globalThis.window) globalThis.window = new EventTarget();
  const on = (e) => { const { action, payload } = e.detail; const r = replyFor(action, payload); if (r) payload.reply(r); };
  window.addEventListener("geostrix-module-action", on);
  return () => window.removeEventListener("geostrix-module-action", on);
}
test("level_surveys as a change: Geochem is asked, a short answer, the surface column is in the undo history and the toast's Undo takes out exactly that column", async () => {
  const seen = [];
  const off = standIn((action, p) => { seen.push([action, p.method, p.element]); return action === "mcp-level-surveys" ? { ok: true, changed: "calculated element", name: "Cu_lev", element: "Cu", medium: "soil", method: "ties", tie_sites: 14, factor: 1.35 } : null; });
  try {
    const s = { tab: null, undoCheckpoint() {}, goToModule: (t) => { s.tab = t; },
      surfaceSamples: [{ medium: "soil", values: { Cu: 5, Cu_lev: 6 }, attrs: { Cu_lev_basis: "levelled", lab: "A" }, bdl: ["Cu", "Cu_lev"] }, { medium: "soil", values: { Cu: 9 }, attrs: {} }, { medium: "rock chip", values: { Cu: 9, Cu_lev: 99 }, attrs: { Cu_lev_basis: "x" } }],
      surfaceElements: [{ symbol: "Cu" }, { symbol: "Cu_lev" }], setSurfaceSamples: (f) => { s.surfaceSamples = f(s.surfaceSamples); }, setSurfaceElements: (f) => { s.surfaceElements = f(s.surfaceElements); } };
    const toasts = [];
    const r = await runChange("level_surveys", { element: "Cu", method: "ties" }, { getStore: () => s, client: "Claude Desktop", settle: async () => {}, toast: (t) => toasts.push(t) });
    assert.equal(r.ok, true, r.error); assert.equal(s.tab, "geochem"); assert.deepEqual(seen.at(-1), ["mcp-level-surveys", "ties", "Cu"]);
    assert.ok(JSON.stringify(r.data).length < 400, "a short answer");
    assert.match(toasts[0].message, /^Claude Desktop: added the levelled column 'Cu_lev'$/);
    toasts[0].undo();
    assert.deepEqual(s.surfaceElements.map((e) => e.symbol), ["Cu"]);
    assert.deepEqual(s.surfaceSamples[0], { medium: "soil", values: { Cu: 5 }, attrs: { lab: "A" }, bdl: ["Cu"] }, "the soil sample's levelled value, its basis and its bdl mark are gone; its own values stay");
    assert.deepEqual(s.surfaceSamples[2].values, { Cu: 9, Cu_lev: 99 }, "another sample type is not touched");
    // a refusal from the dialog is the answer; nothing is toasted
    off();
    const off2 = standIn((a) => (a === "mcp-level-surveys" ? { ok: false, error: "2 shared site(s) between 'a' and 'b'; 3 needed." } : null));
    const t2 = [];
    const r2 = await runChange("level_surveys", {}, { getStore: () => s, client: "x", settle: async () => {}, toast: (t) => t2.push(t) });
    off2(); assert.equal(r2.ok, false); assert.match(r2.error, /shared site/); assert.equal(t2.length, 0);
  } finally { off(); }
});

test("wiring: the dialog carries its hook, Geochem its route, the schema is plain", () => {
  assert.match(read("../src/components/LevellingPanel.jsx"), /useMcpLevelling\(\(\) => \(\{ surfaceSamples, surfaceElements, elements, media, medium, setMedium, symbol, setSymbol, columns, column, setColumn, surveys, reference, survey, setRefPick, setSurPick, setRadiusM, fit, method, setMethodPick, canTies, canStat, canHuber, preview, write, setMsg, onClose, levelledSymbol, MIN_TIES, MIN_STAT \}\)\);/);
  const geo = read("../src/modules/GeochemModule.jsx");
  assert.match(geo, /useModuleAction\(\["mcp-level-surveys"\], \(_a, p\) => \{ setLevellingOpen\(true\); requestModuleAction\("mcp-levelling-run", p\); \}\);/);
  assert.ok(geo.indexOf("const [levellingOpen, setLevellingOpen]") < geo.indexOf('useModuleAction(["mcp-level-surveys"]'), "the route comes after the state it sets");
  assert.match(by.level_surveys.description, /^Makes a change in GeoStrix:/);
  assert.equal(by.level_surveys.annotations.readOnlyHint, false); assert.equal(by.level_surveys.annotations.openWorldHint, false); assert.equal(by.level_surveys._meta, undefined, "instant");
  assert.deepEqual(Object.keys(by.level_surveys.inputSchema.properties), ["element", "medium", "column", "reference", "survey", "radius_m", "method"]);
  assert.deepEqual(by.level_surveys.inputSchema.properties.method.enum, ["ties", "huber", "quantile"]);
});
