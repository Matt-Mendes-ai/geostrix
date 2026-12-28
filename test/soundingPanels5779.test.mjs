// TASKS.csv #5779 (group 14) — MT / AMT soundings and FDEM 1D on cards, with their plots in the main area. The real panes and store; the engine is a stand-in; made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { buildStore, mount, wait, until } from "./helpers/twoTabStore.mjs";

const runs = [];
globalThis.__engine = (request, o) => new Promise((done) => { runs.push({ request, o, done }); o.signal.addEventListener("abort", () => done({ ok: false, cancelled: true })); });
const jobNames = [...fs.readFileSync(new URL("../src/lib/desktopJobs.js", import.meta.url), "utf8").matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
const fake = { name: "fake-engine", setup(b) {
  b.onResolve({ filter: /desktopJobs\.js$/ }, () => ({ path: "desktop", namespace: "fake" }));
  b.onLoad({ filter: /^desktop$/, namespace: "fake" }, () => ({ loader: "js", contents: jobNames.map((n) => `export const ${n} = ${n === "runEm1dJob" ? "(request, o) => globalThis.__engine(request, o)" : "async () => ({ ok: false })"};`).join("\n") }));
} };
const B = await buildStore(`export { default as Mt } from "./src/components/MtSoundingsPane.jsx"; export { default as Fdem } from "./src/components/FdemPane.jsx"; export { setLanguage } from "./src/lib/i18n.js";`, { plugins: [fake] });
const events = new EventTarget();
for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) globalThis[k] = events[k].bind(events);
// a canvas that only counts what is painted on it: the section is painted off the page and shown as an image
let painted = 0;
globalThis.document = { activeElement: null, body: {}, documentElement: {}, createElement: (t) => (t === "canvas" ? { getContext: () => ({ scale() {}, fillRect() { painted++; } }), toDataURL: () => `data:image/png;base64,${painted}` } : {}) };

const words = (n) => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : (n?.children || []).map(words).join(""));
const host = (v, f) => v.root.findAll((n) => typeof n.type === "string" && f(n.props, n));
const fixture = (n) => fs.readFileSync(new URL(`fixtures/geophys4070/${n}`, import.meta.url), "utf8");
async function pane(which) {
  const v = await mount(B), given = { layers: { geophys_pts: [] }, surveys: {}, called: null };
  const draw = () => v.put(() => React.createElement(B[which], { layers: given.layers, geophysSurveys: given.surveys, project: { epsg: 28351 }, projectIsEmpty: false, setEpsg() {}, onClose() {}, resultSlot: null,
    setLayers: (f) => { given.layers = f(given.layers); draw(); }, updateGeophysSurvey: (name, patch) => { given.called = name; given.surveys = { ...given.surveys, [name]: { ...given.surveys[name], ...patch } }; draw(); } }));
  draw();
  const file = () => host(v, (p, n) => n.type === "input" && p.type === "file")[0];
  await until(file, "the pane"); await wait();
  const give = async (list) => { file().props.onChange({ target: { files: list.map(([name, text]) => ({ name, text: async () => text })), value: "x" } }); await wait(400); };
  const by = (label) => host(v, (p) => p["aria-label"] === label)[0];
  const button = (text) => host(v, (p, n) => n.type === "button" && words(n) === text)[0];
  const press = async (b) => { b.props.onClick({ preventDefault() {}, stopPropagation() {}, currentTarget: {} }); await wait(); };
  const plots = (k) => { const at = host(v, (p) => p[`data-${k}-plots`] != null)[0]; return at && [host(v, (p) => p.className === "cp-bar")[0], at]; }; // the title's row, which holds the switch too, and the plots
  const said = () => host(v, (p) => /^(status|alert)$/.test(p.role || "")).map(words).join(" ");
  return { v, given, draw, give, by, button, press, plots, said, text: () => words(v.root), folds: () => host(v, (p, n) => n.type === "details").map((n) => !!n.props.open) };
}
const edi = (k, id) => [`mt_${k}.edi`, fixture(`mt_SYNTHETIC_${k}.edi`).replaceAll(`SYN0${k}`, id || `SYN0${k}`)];
const CSV = fixture("fdem_dualem_SYNTHETIC.csv");
const CAUTION = "The 3D depths are a Niblett–Bostick transform: a 1D estimate, wrong under a 3D body. Interpret the contractor's 2D / 3D inversion (Block models) instead.";

test("MT / AMT: the files' card closes after an import; what to show, the caution in full, and the pseudosection beside the station's curves", async () => {
  const m = await pane("Mt");
  assert.match(m.text(), /No MT soundings yet\./); assert.ok(m.button("Import EDI files…")); assert.equal(m.plots("mt"), undefined);
  assert.deepEqual(m.folds(), [true]);
  await m.give([1, 2, 3, 4, 5].map((k) => edi(k)));
  assert.deepEqual(m.folds(), [false], "closed once the files are in"); assert.equal(m.said(), "", "nothing to heed");
  assert.match(m.text(), /5 stations · 0\.1–10,000 Hz/); assert.match(m.text(), /Impedances checked against the file's own apparent resistivity\./);
  assert.ok(m.text().includes(CAUTION)); assert.match(m.text(), /80 depth points/);
  const p = words(m.plots("mt")); for (const t of ["Survey line", "5 stations · 1,908 m", "Shallow (short periods) at the top. Click a column for its curves.", "Elevation 312 m, 16 frequencies."]) assert.ok(p.includes(t), t);
  // the arrows stop at the ends; the name opens the whole list; a column picks its station
  const list = () => m.by("MT station"), at = () => list().props.value;
  assert.equal(at(), "SYN01"); assert.ok(m.by("Previous").props.disabled); assert.deepEqual(list().props.children.map((o) => o.props.value), ["SYN01", "SYN02", "SYN03", "SYN04", "SYN05"]);
  await m.press(m.by("Next")); assert.equal(at(), "SYN02");
  list().props.onChange({ target: { value: "SYN05" } }); await wait(); assert.equal(at(), "SYN05"); assert.ok(m.by("Next").props.disabled);
  const column = host(m.v, (q, n) => n.type === "rect" && q.onClick && words(n).startsWith("SYN03"))[0]; column.props.onClick({}); await wait(); assert.equal(at(), "SYN03");
  await m.press(m.button("Phase")); assert.ok(words(m.plots("mt")).startsWith("Survey line5 stations · 1,908 mPhaseDeterminant"));
});

test("MT / AMT: two lines are picked on the card, their stations stay with them; a file that is not read is said above the cards", async () => {
  const m = await pane("Mt");
  await m.give([edi(1, "10N100"), edi(2, "10N200"), edi(3, "20N100"), ["bad.edi", "nothing here"], ["dc.dat", "x"]]);
  assert.match(m.said(), /Not read: .*Not EDI files, not read here: dc\.dat/s);
  const line = () => m.by("MT line"); assert.equal(line().props.value, "10N");
  assert.match(words(m.plots("mt")), /^Survey line 10N2 stations/);
  line().props.onChange({ target: { value: "20N" } }); await wait();
  assert.match(words(m.plots("mt")), /^Survey line 20N1 station(?!s)/); assert.ok(m.by("Next").props.disabled && m.by("Previous").props.disabled);
});

test("what was read is on the cards again, in the language on screen, after a language change opens the panels anew", async () => {
  const m = await pane("Mt"); await m.give([1, 2, 3].map((k) => edi(k))); const f = await pane("Fdem"); await f.give([["dualem.csv", CSV]]);
  try {
    await B.setLanguage("fr"); for (const p of [m, f]) { p.v.put(() => null); await wait(); p.draw(); await wait(200); }
    assert.match(m.text(), /Impédances vérifiées avec la résistivité apparente du fichier lui-même\./); assert.doesNotMatch(m.text(), /Impedances checked/);
    assert.doesNotMatch(f.text(), /Ground elevation from the column/); assert.match(f.text(), /dem_elevation_m/);
  } finally { await B.setLanguage("en"); }
});

const layers = 4, answer = (n, bad = 0) => ({ thick: [1, 2, 4], condMs: Array.from({ length: n }, (_, j) => [5, 10, 20, 40].map((v) => v + j)), doi: Array.from({ length: n }, () => 3.2), chi: Array.from({ length: n }, (_, j) => (j < bad ? 2.5 : 0.9)), pred: Array.from({ length: n }, () => [4, 3, 6, 5, 9, 7]) });
async function inverted(csv = CSV, bad = 0) {
  const f = await pane("Fdem"); await f.give([["dualem.csv", csv]]);
  f.by("Sensor height (m)").props.onChange?.({ target: { value: "0.5" } }); f.by("Sensor height (m)").props.onBlur?.({ target: { value: "0.5" } }); await wait();
  await f.press(f.button("Invert")); const run = runs.pop(); return { f, run, end: async (r) => { run.done(r || { ok: true, data: answer(run.request.data.length, bad) }); await wait(200); } };
}

test("FDEM 1D: the soundings and errors close to one line after a run; the figures, the section as an image and the sounding below it", async () => {
  const before = painted, { f, run, end } = await inverted();
  assert.equal(run.request.height, 0.5);
  run.o.onProgress({ message: "Sounding 3 of 79" }); await wait(); assert.match(f.text(), /Sounding 3 of 79/); assert.ok(f.button("Cancel")); assert.equal(f.plots("fdem"), undefined);
  await end();
  const t = f.text(), n = run.request.data.length;
  assert.match(t, new RegExp(`dualem\\.csv${n} soundings · 6 coil pairs · 0\\.5 m`)); assert.match(t, /±10 % \+ 0\.1 mS\/m/);
  assert.match(t, /Misfit, median0\.91 = fits the errorsDOI, median3\.2 mSoundings at 2 or less100 %Soundings at 1 or less100 %/);
  assert.match(t, /The depth of investigation is the depth above which 80% of the data's sensitivity lies: an approximation, not Aarhus Workbench's calibrated DOI\./);
  const p = f.plots("fdem"), image = p[1].findAll((q) => q.type === "image")[0];
  assert.match(image.props.href, /^data:image\/png/); assert.equal(painted - before, n * layers, "every layer of every sounding, once"); assert.equal(p[1].findAll((q) => q.type === "canvas").length, 0);
  assert.match(words(p), /^Section.*Conductivity.*Black: the depth of investigation; paler below it\. Click for a sounding\.‹Sounding 1›misfit 0\.9.*Readings and modelreadingmodel/s);
  assert.ok(f.by("Previous").props.disabled); await f.press(f.by("Next")); assert.match(words(f.plots("fdem")), /Sounding 2/);
  await f.press(f.button("Add the models to 3D")); assert.equal(f.given.called, "dualem (1D models)"); assert.ok(f.given.layers.geophys_pts.length > 0); assert.ok(f.button("Replace the models in 3D"));
});

test("FDEM 1D: a run stopped or failed says so and leaves the cards; a poor fit is marked; several lines are stepped through", async () => {
  const a = await inverted(); await a.f.press(a.f.button("Cancel")); await wait(200); assert.match(a.f.said(), /Cancelled\./); assert.equal(a.f.plots("fdem"), undefined);
  const b = await inverted(); await b.end({ ok: false, error: "no layers" }); assert.match(b.f.said(), /The inversion failed\./); assert.ok(b.f.button("Invert"));
  const c = await inverted(CSV, 1e6); await c.end(); assert.equal(host(c.f.v, (p) => p["data-level"] === "high").length, 1);
  const rows = CSV.trim().split(/\r?\n/), two = [`${rows[0]},Line`, ...rows.slice(1).map((r, k) => `${r},${k < 40 ? 10 : 20}`)].join("\n");
  const d = await inverted(two); await d.end();
  const names = host(d.f.v, (p, n) => n.type === "select" && n.props.children?.length === 2 && words(n) === "1020"); assert.equal(names.length, 1, "the lines, behind the line's name");
  names[0].props.onChange({ target: { value: "20" } }); await wait(); assert.equal(host(d.f.v, (p, n) => n.type === "select" && words(n) === "1020")[0].props.value, 20);
});

test("FDEM 1D: lines named with letters are drawn after a run and stepped through (nothing was drawn)", async () => {
  const rows = CSV.trim().split(/\r?\n/), named = [`${rows[0]},Line`, ...rows.slice(1).map((r, k) => `${r},${k < 40 ? "A" : "B"}`)].join("\n");
  const { f, run, end } = await inverted(named); await end();
  assert.deepEqual([...new Set(run.request.line)], ["A", "B"]);
  const image = () => f.plots("fdem")[1].findAll((q) => q.type === "image").length;
  const list = () => host(f.v, (p, n) => n.type === "select" && words(n) === "AB")[0];
  assert.equal(list()?.props.value, "A"); assert.equal(image(), 1); assert.match(words(f.plots("fdem")), /‹Sounding 1›/);
  list().props.onChange({ target: { value: "B" } }); await wait();
  assert.equal(list().props.value, "B"); assert.equal(image(), 1); assert.match(words(f.plots("fdem")), /‹Sounding \d+›/);
});

test("FDEM 1D: Aarhus Workbench models alone are drawn with no run offered; no elevation and no height are said", async () => {
  const head = ["/INFO", "/Aarhus Workbench export file. File created: 01-01-2026 10:00:00.", "/WB VERSION", "/6.7.1.0", "/DUMMY", "/9999", "/COORDINATE SYSTEM", "/WGS 84 UTM zone 51S (epsg:32751)", "/NUMBER OF LAYERS", "/3",
    "/ LINE_NO UTMX UTMY RECORD ELEVATION NUMDATA RESDATA RESTOTAL RHO_1 RHO_2 RHO_3 DEP_TOP_1 DEP_TOP_2 DEP_TOP_3 DEP_BOT_1 DEP_BOT_2 DOI_CONSERVATIVE DOI_STANDARD"];
  const w = await pane("Fdem"); await w.give([["models.xyz", [...head, "0 458200 6563400 1 312 4 1.05 0.97 200 100 50 0 0.5 1.5 0.5 1.5 1.0 2.0", "0 458200 6563410 2 312 4 1.27 0.97 200 100 50 0 0.5 1.5 0.5 1.5 0.8 1.9"].join("\n")]]);
  assert.match(w.text(), /Aarhus Workbench's models\./); assert.equal(w.button("Invert"), undefined); assert.ok(w.plots("fdem")); assert.ok(w.button("Add the models to 3D"));
  const f = await pane("Fdem"), rows = CSV.trim().split(/\r?\n/).map((r) => r.split(",").filter((_, i) => i !== 2 && i !== 11).join(","));
  await f.give([["flat.csv", rows.join("\n")]]); assert.match(f.text(), /The file has no elevation column: the models can be drawn here, but not placed in 3D\./);
  await f.press(f.button("Invert")); assert.match(f.said(), /Enter the height the instrument was carried at/);
  f.by("Sensor height (m)").props.onChange({ target: { value: "0.5" } }); f.by("Sensor height (m)").props.onBlur?.({ target: { value: "0.5" } }); await wait(); assert.ok(host(f.v, (p, n) => p["data-done"] && /Enter the height/.test(words(n)))[0], "ticked once it is given"); // #5973
});
