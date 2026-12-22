// TASKS.csv #5217 (usability phase 6, B5) — Geophysics and Targeting in Tasks and Next: two goals, three checks that only speak when the project holds what
// they are about, and one gravity lesson on the bundled Blake River sample. Synthetic fixtures only.
import test from "node:test";
import assert from "node:assert/strict";
import { TASKS, taskRows } from "../src/lib/startChecklistTasks.js";
import { CHECKS, nextSteps, clearNextFacts } from "../src/lib/startChecklistNext.js";
import { LEARN_PATHS, learnPath, pathForTask, learnStatus, needsSample, guideSurvives } from "../src/lib/learn/paths.js";
import { creditOf } from "../src/lib/learn/lazy.js";
import { pageById } from "../src/help/content.js";
import { SAMPLE_RANK } from "../src/lib/sampleCards.js";
import { RIBBON_COMMANDS } from "../src/lib/commandList.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const EMPTY = { collars: [], survey: [], layers: {}, assays: [], assayElements: [], rasters: [], plannedHoles: [], generatedSurfaces: [], geophysSurveys: {}, project: { crsSet: true, epsg: 26917 } };
const points = (name, n = 3) => Array.from({ length: n }, (_, i) => ({ x: i, y: i, value: i, _src: name }));
const withSurvey = (name = "grav.csv", method = "grav") => ({ ...EMPTY, layers: { geophys_pts: points(name) }, geophysSurveys: { [name]: { method } } });
const valueGrid = (extra = {}) => ({ id: "r1", name: "Grid", grid: { nx: 2, ny: 2, values: "" }, ...extra });
const shell = (tag) => ({ id: `impl_1_1_${tag}`, name: "shell" });
const rows = (s) => Object.fromEntries(taskRows(s).map((r) => [r.id, r]));
const pending = (s, opts) => { clearNextFacts(); return nextSteps(s, opts).pending; };
const found = (s, id) => pending(s).find((p) => p.id === id);

test("two goals, after Estimate grade", () => {
  const labels = TASKS.map((t) => t.label), at = labels.indexOf("Estimate grade");
  assert.deepEqual(labels.slice(at + 1, at + 3), ["Work with geophysics", "Plan drilling"]);
});
test("Work with geophysics: says what is loaded and opens the Geophysics tab", () => {
  const none = rows(EMPTY).geophys;
  assert.equal(none.status, "No survey"); assert.equal(none.btn, "Add"); assert.deepEqual(none.act, [["menu", "module-geophysics"]]);
  assert.equal(rows(withSurvey()).geophys.status, "1 survey"); assert.equal(rows(withSurvey()).geophys.btn, "Open");
  const two = { ...EMPTY, layers: { geophys_pts: [...points("a.csv"), ...points("b.csv")] } };
  assert.equal(rows(two).geophys.status, "2 surveys");
  assert.equal(rows({ ...EMPTY, rasters: [valueGrid()] }).geophys.status, "1 grid");
});
test("Plan drilling: needs holes (or planned holes) and opens Targeting", () => {
  const none = rows(EMPTY).plan;
  assert.equal(none.ok, false); assert.equal(none.btn, "Add"); assert.deepEqual(none.act, [["module", "open-start-dialog"]]);
  const holes = rows({ ...EMPTY, collars: [{ hole_id: "A" }] }).plan;
  assert.equal(holes.status, "1 hole"); assert.deepEqual(holes.act, [["menu", "module-targeting"]]);
  assert.equal(rows({ ...EMPTY, collars: [{ hole_id: "A" }], plannedHoles: [{ id: "p" }, { id: "q" }] }).plan.status, "2 planned");
});

test("survey with no grid: fires for a measured survey, until a grid of it (or of its method) is loaded", () => {
  const s = withSurvey();
  const n = found(s, "surveyGrid");
  assert.ok(n, "fires"); assert.equal(n.label, "Grid a survey"); assert.equal(n.evidence, "1 survey · No grid"); assert.equal(n.btn, "Open");
  assert.deepEqual(n.act, { tool: ["geophysics", "Point survey", "Grid"] });
  assert.equal(found({ ...s, rasters: [valueGrid({ provenance: { survey: "grav.csv" } })] }, "surveyGrid"), undefined, "gridded");
  assert.equal(found({ ...s, rasters: [valueGrid({ surveyMethod: "grav" })] }, "surveyGrid"), undefined, "a published grid of the same method (Blake River)");
  assert.ok(found({ ...s, rasters: [valueGrid({ surveyMethod: "mag" })] }, "surveyGrid"), "a magnetic grid does not grid the gravity stations");
  const two = { ...s, layers: { geophys_pts: [...points("grav.csv"), ...points("mag.csv")] }, geophysSurveys: { "grav.csv": { method: "grav" }, "mag.csv": { method: "mag" } }, rasters: [valueGrid({ surveyMethod: "grav" })] };
  assert.equal(found(two, "surveyGrid").evidence, "1 survey · No grid", "only the survey without one");
});
test("survey with no grid stays quiet where no grid is wanted", () => {
  assert.equal(found(EMPTY, "surveyGrid"), undefined, "no geophysics");
  assert.equal(found({ ...withSurvey(), geophysSurveys: { "grav.csv": { positionsOnly: true } } }, "surveyGrid"), undefined, "station positions only");
  for (const m of ["magsus_downhole", "lidar", "euler_depth", "em1d_cond", "res_app", "ip_app"]) assert.equal(found(withSurvey("d.csv", m), "surveyGrid"), undefined, m);
  assert.equal(found(withSurvey("Mag TMI (grid)", "mag"), "surveyGrid"), undefined, "points made from a grid");
});
test("grid with no CRS: only with no holes (the holes' own check already says it), until a CRS is chosen", () => {
  const s = { ...EMPTY, project: { crsSet: false }, rasters: [valueGrid()] };
  const n = found(s, "gridCrs");
  assert.ok(n); assert.equal(n.label, "Project CRS"); assert.equal(n.evidence, "1 grid · No CRS"); assert.deepEqual(n.act, [["menu", "set-epsg"]]);
  assert.equal(found({ ...s, project: { crsSet: true, epsg: 26917 } }, "gridCrs"), undefined);
  assert.equal(found({ ...s, project: { crsSet: false, localGrid: true } }, "gridCrs"), undefined);
  assert.equal(found({ ...s, collars: [{ hole_id: "A" }] }, "gridCrs"), undefined);
  assert.equal(found({ ...s, rasters: [{ id: "i", name: "photo" }] }, "gridCrs"), undefined, "a picture is not a grid");
  assert.equal(found({ ...s, rasters: [valueGrid({ geochem: {} })] }, "gridCrs"), undefined, "nor is a geochemistry grid geophysics");
});
test("a target with no planned hole: shells saved by Undrilled zones only; silent once any hole is planned", () => {
  const s = { ...EMPTY, collars: [{ hole_id: "A" }], generatedSurfaces: [shell("undrilled"), { ...shell("undrilled"), id: "impl_1_2_undrilled" }, shell("pit"), { id: "impl_2", name: "litho" }] };
  const n = found(s, "targets");
  assert.ok(n); assert.equal(n.row, "plan"); assert.equal(n.label, "Plan drilling"); assert.equal(n.evidence, "2 targets · No planned hole"); assert.deepEqual(n.act, [["menu", "module-targeting"]]);
  assert.equal(found({ ...s, plannedHoles: [{ id: "p" }] }, "targets"), undefined);
  assert.equal(found({ ...s, generatedSurfaces: [shell("pit"), shell("stope"), shell("voxelshell")] }, "targets"), undefined, "no targets: a value shell is often only a way to look at a block model");
});
test("the new checks carry a why, can be switched off and leave an empty project alone", () => {
  for (const id of ["surveyGrid", "gridCrs", "targets"]) {
    const c = CHECKS.find((x) => x.id === id); assert.ok(c, id);
    const w = c.why(); assert.ok(w.based && w.assumes && w.doesnt, id);
    assert.deepEqual(localeMissing([w.based, w.assumes, w.doesnt]), [], id);
  }
  assert.deepEqual(pending(EMPTY).map((p) => p.id), ["empty"]);
  clearNextFacts(); const r = nextSteps(withSurvey(), { off: new Set(["surveyGrid"]) }); assert.equal(r.step, null); assert.deepEqual(r.hidden, ["surveyGrid"]);
});
test("a big point layer is read once per table, not on every answer", () => {
  let reads = 0;
  const big = new Proxy(points("g.csv", 5000), { get(t, k, r) { if (typeof k === "string" && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
  const s = { ...EMPTY, layers: { geophys_pts: big } };
  clearNextFacts(); nextSteps(s); taskRows(s); const once = reads;
  assert.ok(once <= 5000, `${once}`);
  clearNextFacts(); nextSteps({ ...s }); taskRows(s); assert.equal(reads, once);
});

const p = () => learnPath("geophys");
test("the gravity lesson is plain data on Blake River: four steps, each a tool that exists, with Help and a tutorial", () => {
  assert.ok(p() && LEARN_PATHS.includes(p()), "src/lib/learn/geophys.js is listed");
  assert.equal(p().title, "Gravity survey");
  assert.equal(pathForTask("geophys"), p());
  assert.deepEqual(p().steps.map((s) => s.label), ["Point survey", "Grid", "Filter", "Look in 3D"]);
  assert.equal(p().sample.id, "blake"); assert.ok(SAMPLE_RANK.includes("blake"));
  const ids = new Set(TUTORIALS.map((t) => t.id));
  for (const s of p().steps) {
    assert.ok(pageById(s.help), `${s.id}: Help page ${s.help}`);
    for (const k of ["when", "needs", "result"]) assert.ok(String(pageById(s.help)[k] || "").length > 20, `${s.help}.${k}`);
    assert.ok(ids.has(s.tutorial), `${s.id}: tutorial ${s.tutorial}`);
    if (s.act?.tool) assert.ok(RIBBON_COMMANDS.some(([n, tab]) => n === s.act.tool[1] && tab === s.act.tool[0]), s.act.tool.join(" > "));
  }
  assert.deepEqual(localeMissing([...p().steps.map((s) => s.label), p().title]), []);
  assert.equal(creditOf("blake"), TUTORIALS.find((t) => t.id === "grid-a-survey").credit, "the manual's words");
  assert.ok(creditOf("blake").includes("Open Government Licence"));
});
test("the lesson's words claim only what the sample holds, and no BC sample", () => {
  const words = JSON.stringify(p()) + readSrc("src/lib/learn/geophys.js") + ["point-survey", "geotiff-gxf"].map((id) => ["when", "needs", "result"].map((k) => pageById(id)?.[k]).join(" ")).join(" ");
  assert.ok(!/harry|silvertip|perk.?rocky|woodjam|deposit|sulphide|intrusion|anomaly means|prospect/i.test(words));
});
test("learnStatus: the stations, then a grid made from them, then a filtered grid; an empty project is asked first", () => {
  assert.equal(needsSample(EMPTY, p()), true); assert.equal(needsSample(withSurvey(), p()), false);
  assert.equal(learnStatus(p(), EMPTY).at, 0);
  const published = { ...withSurvey(), rasters: [valueGrid({ surveyMethod: "grav", provenance: { tool: "Bundled sample" } })] };
  assert.deepEqual(learnStatus(p(), published).steps.map((s) => s.state), ["done", "next", "waiting", "waiting"], "the published grid is not the user's own");
  const gridded = { ...published, rasters: [...published.rasters, valueGrid({ id: "r2", provenance: { survey: "grav.csv" } })] };
  assert.equal(learnStatus(p(), gridded).at, 2);
  const filtered = { ...gridded, rasters: [...gridded.rasters, valueGrid({ id: "r3", filter: { kind: "vd1" } })] };
  assert.equal(learnStatus(p(), filtered).at, 3);
});

test("Find's first line and the Next row run a suggestion the same way: a pane control's route is not a list of steps", () => {
  for (const f of ["src/components/StartDialogsNext.jsx", "src/components/StartDialogsFind.jsx"]) {
    const src = readSrc(f);
    assert.ok(/runAct\((c\.)?step\.act, store\)/.test(src) && !/runSteps\((c\.)?step\.act\)/.test(src), f);
  }
});

test("the lesson survives the new tab its own sample opens (a project with work is never loaded over), and no other switch", () => {
  const work = { ...EMPTY, collars: [{ hole_id: "A" }] };
  assert.equal(needsSample(work, p()), true, "drilling alone still asks for the sample");
  assert.equal(guideSurvives(true, EMPTY, p()), true, "asked for the sample, and the tab that came is empty");
  assert.equal(guideSurvives(true, withSurvey(), p()), false, "a switch to another project ends the guide");
  assert.equal(guideSurvives(false, EMPTY, p()), false);
  const host = readSrc("src/components/LearnHost.jsx");
  assert.ok(/guideSurvives\(asked\.current, store, /.test(host) && /asked\.current = true; gesture\(`sample:/.test(host), "wired");
});
test("the Help says what is so: the user's grid will not match the published one, and not every filter gives a grid", () => {
  assert.match(pageById("point-survey").result, /compare your grid with the published one.*won't match exactly.*method and settings differ/);
  assert.match(pageById("geotiff-gxf").result, /keeps the original.*Euler.*points.*spectrum/);
  assert.match(CHECKS.find((c) => c.id === "surveyGrid").why().assumes, /^A grid of the same method counts\.$/);
  assert.equal(CHECKS.find((c) => c.id === "targets").why().based, "Shells from Undrilled zones, and planned holes.");
});
