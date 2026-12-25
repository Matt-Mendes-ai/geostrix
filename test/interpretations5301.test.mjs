// TASKS.csv #5301 — named interpretations of the same holes (lib/interpretations.js, docs/model-interpretations.md). A synthetic layer cake, modelled
// with fault F2 and without it. Made-up unit codes and ids only.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { emptyStack } from "../src/lib/stratStack.js";
import { FIELDS, UNDO_KEYS, PROJECT_VERSION, emptyFields, payloadFromFields, fieldsFromPayload, projectHasContent } from "../src/lib/projectFields.js";
import { interpretationsFromFile, duplicateInterpretation, switchInterpretation, renameInterpretation, deleteInterpretation, visibilityPlan, withActiveSettings,
  owners, nextName, packIds, unpackIds, packBlock, unpackBlock } from "../src/lib/interpretations.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const withF2 = { ...emptyStack(), units: ["TUF", "AND", "BAS"], relation: "erode", faults: ["fault|F1", "fault|F2"] };
const withoutF2 = { ...withF2, faults: ["fault|F1"] };
const SET_A = { modelResolution: 36, surfaceDetail: 4, rangeMultiplier: 0, thinPicks: true, searchEllipsoid: { enabled: false }, modelArea: "all" };
const SET_B = { ...SET_A, modelResolution: 48 };
// the project after a run with F2: two contacts and a unit block (its own), the faults, a vein and an inversion (shared)
const surfaces = () => [
  { id: "c1", type: "stratigraphic_contact", visible: true }, { id: "c2", type: "stratigraphic_contact", visible: true },
  { id: "F1", type: "fault", visible: true }, { id: "F2", type: "fault", visible: true }, { id: "vn", type: "vein", visible: true },
];
const voxels = () => [{ id: "blk1", source: "gempy", visible: true }, { id: "inv", source: "simpeg", visible: true }];
const liveOf = (stack, settings, extra = {}) => ({ stack, settings, trend: null, surfaces: surfaces(), voxels: voxels(), ...extra });

test("#5301 the field: v35 on, undo-tracked, absent until the first Duplicate; an older project opens and saves exactly as before", () => {
  const f = FIELDS.find((x) => x.key === "interpretations");
  assert.equal(f.track, "undo"); assert.ok(UNDO_KEYS.includes("interpretations"));
  assert.ok(PROJECT_VERSION >= 35); // 36 since #5326
  assert.equal(emptyFields().interpretations, null);
  // a v34 project (no such key) -> loaded -> saved: the same keys and values as before, bar the version
  const old = { ...emptyFields(), stratStack: withF2 };
  const v34 = JSON.parse(JSON.stringify(payloadFromFields(old))); v34.version = 34;
  assert.ok(!("interpretations" in v34), "nothing written while there are none");
  const loaded = fieldsFromPayload(v34, v34.project.name);
  assert.equal(loaded.interpretations, null);
  const again = JSON.parse(JSON.stringify(payloadFromFields(loaded)));
  assert.ok(!("interpretations" in again));
  assert.deepEqual({ ...again, version: 34 }, v34, "an older project saves as it was");
  assert.ok(!projectHasContent(emptyFields()), "no interpretations is no work");
  // with interpretations: written and read back
  const I = duplicateInterpretation(null, liveOf(withF2, SET_A));
  const file = JSON.parse(JSON.stringify(payloadFromFields({ ...emptyFields(), interpretations: I })));
  assert.deepEqual(fieldsFromPayload(file, "New").interpretations, I);
  assert.equal(fieldsFromPayload({ ...file, interpretations: { active: "x", list: [I.list[0]] } }, "One").interpretations, null, "one alone is just the project");
  assert.equal(fieldsFromPayload({ ...file, interpretations: "broken" }, "Bad").interpretations, null);
});

test("#5301 the first Duplicate: the project becomes Interpretation 1 with its outputs; the copy (Interpretation 2) has the stack and settings, no outputs", () => {
  const I = duplicateInterpretation(null, liveOf(withF2, SET_A), { ids: "AQ==" });
  assert.deepEqual(I.list.map((r) => r.name), ["Interpretation 1", "Interpretation 2"]);
  const [one, two] = I.list;
  assert.equal(I.active, two.id, "the copy is the one being worked on");
  assert.deepEqual(one.outputs, ["c1", "c2", "blk1"], "contacts and the unit block are its own; faults, the vein and the inversion are shared");
  assert.deepEqual(two.stack, withF2); assert.deepEqual(two.settings, SET_A);
  assert.deepEqual(two.outputs, []); assert.equal(two.block, null); assert.ok(one.block, "the original keeps its block");
  // the copy's outputs are hidden from view, the shared ones left alone
  assert.deepEqual(visibilityPlan(I, liveOf(withF2, SET_A)), { show: [], hide: ["c1", "c2", "blk1"] });
  // later duplicates copy the active one
  const I3 = duplicateInterpretation(I, liveOf(withoutF2, SET_B));
  assert.equal(I3.list.length, 3); assert.equal(I3.list[2].name, "Interpretation 3");
  assert.deepEqual(I3.list[2].stack, withoutF2); assert.deepEqual(I3.list[2].settings, SET_B);
  assert.equal(nextName([{ name: "Interpretation 3" }, { name: "x" }]), "Interpretation 4");
});

test("#5301 switching: with F2 / without F2 — each keeps its stack, settings and outputs; the old value is untouched (Undo); nothing is re-run", () => {
  const I1 = duplicateInterpretation(null, liveOf(withF2, SET_A));
  const [A, B] = I1.list.map((r) => r.id);
  // on B: F2 taken out, a finer grid, then a run makes c3 / c4 and blk2 (not yet listed: they belong to B)
  const onB = liveOf(withoutF2, SET_B, { surfaces: [...surfaces().map((s) => (["c1", "c2"].includes(s.id) ? { ...s, visible: false } : s)),
    { id: "c3", type: "stratigraphic_contact", visible: true }, { id: "c4", type: "stratigraphic_contact", visible: false }],
  voxels: [{ ...voxels()[0], visible: false }, voxels()[1], { id: "blk2", source: "gempy", visible: true }] });
  const frozen = JSON.stringify(I1);
  const s = switchInterpretation(I1, A, onB);
  assert.equal(JSON.stringify(I1), frozen, "the old value is not changed: Undo puts it back whole");
  assert.equal(s.next.active, A);
  assert.deepEqual(s.stack, withF2, "the stack with F2 comes back");
  const b = s.next.list.find((r) => r.id === B);
  assert.deepEqual(b.stack, withoutF2); assert.deepEqual(b.settings, SET_B);
  assert.deepEqual(b.outputs, ["c3", "c4", "blk2"]); assert.deepEqual(b.hidden, ["c4"], "what was hidden on B stays hidden on return");
  assert.deepEqual(owners(s.next).get("c1"), A);
  const plan = visibilityPlan(s.next, onB);
  assert.deepEqual(plan, { show: ["c1", "c2", "blk1"], hide: ["c3", "blk2"] }, "A's own shown, B's hidden; F1, F2, the vein and the inversion untouched");
  // back to B: its stack and its hidden surface
  const back = switchInterpretation(s.next, B, liveOf(withF2, SET_A, { surfaces: [...surfaces(), { id: "c3", type: "stratigraphic_contact", visible: false }, { id: "c4", type: "stratigraphic_contact", visible: false }] }));
  assert.deepEqual(back.stack, withoutF2);
  const shown = visibilityPlan(back.next, { surfaces: [...surfaces(), { id: "c3", type: "stratigraphic_contact", visible: false }, { id: "c4", type: "stratigraphic_contact", visible: false }], voxels: [] });
  assert.ok(shown.show.includes("c3") && !shown.show.includes("c4"), "c4 was hidden on B");
  assert.equal(switchInterpretation(back.next, B, onB), null, "already active");
  assert.equal(switchInterpretation(back.next, "nope", onB), null);
});

test("#5301 rename, delete and settings", () => {
  let I = duplicateInterpretation(null, liveOf(withF2, SET_A));
  const [A, B] = I.list.map((r) => r.id);
  I = renameInterpretation(I, A, "  With F2 "); I = renameInterpretation(I, B, "Without F2");
  assert.deepEqual(I.list.map((r) => r.name), ["With F2", "Without F2"]);
  assert.equal(renameInterpretation(I, B, "With F2"), I, "names stay unique");
  assert.equal(renameInterpretation(I, B, "  "), I);
  // the view's settings into the active one
  assert.equal(withActiveSettings(I, SET_A), I, "no change, the same object (no Undo step)");
  assert.deepEqual(withActiveSettings(I, SET_B).list.find((r) => r.id === B).settings, SET_B);
  // delete the inactive one: its outputs go, never a fault
  I = switchInterpretation(I, A, liveOf(withoutF2, SET_B, { surfaces: [...surfaces(), { id: "c3", type: "stratigraphic_contact", visible: true }] })).next;
  const d = deleteInterpretation(I, B, liveOf(withF2, SET_A));
  assert.deepEqual(d.drop, ["c3"]); assert.equal(d.stack, undefined);
  assert.deepEqual(d.next.list.map((r) => r.id), [A]);
  // delete the active one: the other becomes live
  const d2 = deleteInterpretation(I, A, liveOf(withF2, SET_A));
  assert.deepEqual(d2.drop, ["c1", "c2", "blk1"]); assert.deepEqual(d2.stack, withoutF2);
  assert.equal(d2.next.active, B);
  assert.equal(deleteInterpretation(d.next, A, liveOf(withF2, SET_A)), null, "the last one stays");
});

test("#5301 a damaged field is cleaned: bad records dropped, ids unique, the active one known", () => {
  const ok = { id: "i1", name: "A", stack: withF2, outputs: ["c1", 3, "c1"], hidden: "x" };
  const v = interpretationsFromFile({ active: "zz", list: [ok, ok, null, { id: "i2", stack: "bad" }] });
  assert.equal(v.active, "i1");
  assert.deepEqual(v.list.map((r) => [r.id, r.name]), [["i1", "A"], ["i2", "i2"]]);
  assert.deepEqual(v.list[0].outputs, ["c1"]); assert.deepEqual(v.list[0].hidden, []);
  assert.deepEqual(v.list[1].stack, emptyStack());
  assert.equal(interpretationsFromFile(null), null); assert.equal(interpretationsFromFile({ list: [ok] }), null);
});

test("#5301b the solved block, compact: runs of unit ids round-trip; a layer cake at 36 packs to a few kB", () => {
  const nx = 36, ny = 36, nz = 36, ids = new Uint8Array(nx * ny * nz);
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) ids[ix * ny * nz + iy * nz + iz] = iz < 10 ? 3 : iz < 22 ? 2 : iz < 33 ? 1 : 0;
  const lb = { block: { extent: [-500, 500, -400, 400, -300, 100], resolution: [nx, ny, nz], ids, labels: ["TUF", "AND", "BAS"] }, origin: { x: 1000, y: 2000, z: 0 }, title: "stack TUF over AND over BAS", lithoStamp: "s1" };
  const b = packBlock(lb);
  assert.ok(b.ids.length < 100, `packed ${b.ids.length} chars: four runs`);
  assert.equal(b.built, "s1");
  const back = unpackBlock(JSON.parse(JSON.stringify(b)));
  assert.deepEqual(Array.from(back.ids), Array.from(ids));
  assert.deepEqual(back.resolution, [nx, ny, nz]); assert.deepEqual(back.origin, { x: 1000, y: 2000, z: 0 });
  // long runs (varint) and short ones
  const long = new Uint8Array(70000).fill(5); long[69999] = 1;
  assert.deepEqual(Array.from(unpackIds(packIds(long), long.length)), Array.from(long));
  assert.equal(packIds([1, 300]), null, "only ids a byte holds");
  assert.equal(packBlock(null), null); assert.equal(packBlock({ block: { ids: [] } }), null);
  assert.equal(packBlock({ block: { ...lb.block, resolution: [2, 2, 2] } }), null, "a grid that does not match its ids");
  // a dipping contact still round-trips, and stays small
  const dip = new Uint8Array(nx * ny * nz);
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) dip[ix * ny * nz + iy * nz + iz] = iz + ix * 0.4 < 20 ? 2 : 1;
  const bd = packBlock({ block: { ...lb.block, ids: dip } });
  assert.deepEqual(Array.from(unpackBlock(bd).ids), Array.from(dip)); assert.ok(bd.ids.length < 8000, `dipping: ${bd.ids.length} chars`);
});

test("#5301 wiring: one Undo step per switch, never a model run; loaded lazily, and only for a project that has interpretations", () => {
  const bar = read("../src/modules/viewer/InterpretationBar.jsx"), sync = read("../src/modules/viewer/InterpretationSync.jsx");
  const vm = viewerWithSidebar(), pane = read("../src/modules/viewer/panes/StackPane.jsx"), store = read("../src/lib/store.jsx");
  assert.match(bar, /step\(\);\n {4}setInterpretations\(s\.next\); setStratStack\(s\.stack\); takeTrend\(s\.trend\);/, "the step ended first, then the three set together");
  for (const src of [bar, sync, read("../src/lib/interpretations.js")]) assert.doesNotMatch(src, /runStackModel|runImplicitModel|sidecar|gempyRun|runGempy/, "a switch never re-runs GemPy");
  assert.match(vm, /InterpretationSync = lazyPart\(\(\) => import\("\.\/viewer\/InterpretationSync\.jsx"\)\)/);
  assert.match(vm, /\{store\.interpretations && <InterpretationSync run=\{\[modelResolution, setModelResolution, surfaceDetail, setSurfaceDetail, rangeMultiplier, setRangeMultiplier, thinPicks, setThinPicks, searchEllipsoid, setSearchEllipsoid, modelArea, setModelArea\]\}/, "the run settings, in the order of SETTING_KEYS");
  assert.match(read("../src/lib/interpretations.js"), /SETTING_KEYS = \["modelResolution", "surfaceDetail", "rangeMultiplier", "thinPicks", "searchEllipsoid", "modelArea"\]/);
  assert.doesNotMatch(vm, /from "\.\.\/lib\/interpretations\.js"/, "the logic is not in the startup chunk");
  assert.match(pane, /\{clusterNote\(true\) \/\* #3268; one line \(#4070\) \*\/\}<InterpretationBar surfaces=\{implicitSurfaces\} removeSurface=\{removeImplicitSurface\} unitField=\{unitField\} \/\* #5301 \*\/ \/>/, "under the cluster note");
  assert.match(bar, /isStaleStamp\(act\?\.block\?\.built, now\) && <span/, "#5301b: a block solved from logs that have changed since is marked");
  assert.match(store, /const \[interpretations, setInterpretations\] = useBoxField\(box, "interpretations", null\);/);
  assert.match(read("../src/lib/undoLabels.js"), /case "interpretations": return tr\("interpretations"\);/);
});

test("#5301 the Modelled layer, moved out of ViewerModule.jsx for the startup size, still adds the model's unit at each logged interval", async () => {
  const { build } = await import("esbuild"); // it imports .jsx: bundled for Node first
  const out = await build({ entryPoints: [fileURLToPath(new URL("../src/modules/viewer/sectionPayload.js", import.meta.url))], bundle: true, format: "esm", platform: "node",
    write: false, jsx: "automatic", loader: { ".jsx": "jsx" }, define: { __GEOSTRIX_FEATURES__: '{"mineDesign":false}' }, logLevel: "error" });
  const { addModelledLayerWith } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
  let notes = [], customs = [];
  const root = { children: [], add(g) { this.children.push(g); } };
  const lb = { title: "stack TUF over AND", when: "10:00", units: [{ name: "TUF", label: "Tuff", color: "#aa0000" }, { name: "AND", label: "Andesite", color: "#00aa00" }],
    intervals: [{ hole_id: "DH-23-001", from: 0, to: 5, modelled: "TUF", row: {} }, { hole_id: "DH-23-001", from: 5, to: 9, modelled: "AND" }, { hole_id: "DH-23-002", from: 0, to: 3, modelled: null }] };
  const ctx = { lastLithBlock: lb, unitLayers: {}, tracesRef: { current: [] }, sceneToApi: (p) => p, lithUnitColor: (b, n) => b.units.find((u) => u.name === n)?.color,
    setNotices: (f) => { notes = f(notes); }, collars: [{ hole_id: "DH-23-001" }], layers: {}, assays: [], layerGroupsRef: { current: {} },
    sceneRef: { current: { getObjectByName: (n) => (n === "root" ? root : null) } }, setCustomLayers: (f) => { customs = f(customs); } };
  await addModelledLayerWith(ctx);
  assert.equal(customs.length, 1);
  assert.equal(customs[0].name, "Modelled: stack TUF over AND (10:00)");
  assert.deepEqual(customs[0].rows.map((r) => [r.hole_id, r.from, r.value, r.modelColor]), [["DH-23-001", 0, "Tuff", "#aa0000"], ["DH-23-001", 5, "Andesite", "#00aa00"], ["DH-23-002", 0, "above tops", "#d9dce1"]]);
  assert.equal(root.children.length, 0, "the view's sync makes its 3D group, not this (#5718)");
  assert.equal(notes.length, 1);
  await addModelledLayerWith({ ...ctx, lastLithBlock: null });
  assert.equal(customs.length, 1, "no last model: nothing");
});

test("#5302 / #5303 unitBlockOf: the stored block as dims, world low corner, cell size, units and codes (x slowest, z fastest)", async () => {
  const { unitBlockOf } = await import("../src/lib/interpretations.js");
  const nx = 4, ny = 3, nz = 5, ids = new Uint8Array(nx * ny * nz);
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) ids[(ix * ny + iy) * nz + iz] = iz < 2 ? 2 : iz < 4 ? 1 : 0;
  const block = packBlock({ block: { extent: [-200, 200, -150, 150, -400, 100], resolution: [nx, ny, nz], ids, labels: ["TUF", "AND"] }, origin: { x: 500000, y: 6200000, z: 0 } });
  const u = unitBlockOf({ id: "i1", block: JSON.parse(JSON.stringify(block)) });
  assert.deepEqual(u.dims, [4, 3, 5]);
  assert.deepEqual(u.origin, { x: 499800, y: 6199850, z: -400 });
  assert.deepEqual(u.cell, [100, 100, 100]);
  assert.deepEqual(u.units, ["TUF", "AND"]);
  assert.ok(u.codes instanceof Uint8Array);
  assert.deepEqual(Array.from(u.codes), Array.from(ids));
  assert.equal(u.units[u.codes[(1 * ny + 2) * nz + 0] - 1], "AND", "the lowest cell is the older unit");
  assert.deepEqual(unitBlockOf(block), u, "the block alone reads the same");
  assert.equal(unitBlockOf({ id: "i2", block: null }), null); assert.equal(unitBlockOf(null), null);
});

test("#5302 sideVisibility: each side of Compare shows its own outputs; shared ones are drawn as they are", async () => {
  const { sideVisibility } = await import("../src/lib/interpretations.js");
  let I = duplicateInterpretation(null, liveOf(withF2, SET_A));
  const [A, B] = I.list.map((r) => r.id);
  // B (active) has run: c3 (shown) and c4 (hidden by the geologist), not yet listed; A had hidden c2
  I = { ...I, list: I.list.map((r) => (r.id === A ? { ...r, hidden: ["c2"] } : r)) };
  const live = { surfaces: [...surfaces().map((s) => (["c1", "c2"].includes(s.id) ? { ...s, visible: false } : s)), { id: "c3", type: "stratigraphic_contact", visible: true }, { id: "c4", type: "stratigraphic_contact", visible: false }],
    voxels: [{ ...voxels()[0], visible: false }, voxels()[1]] };
  const a = sideVisibility(I, A, live), b = sideVisibility(I, B, live);
  assert.deepEqual(Object.fromEntries(a), { c1: true, c2: false, c3: false, c4: false, blk1: true });
  assert.deepEqual(Object.fromEntries(b), { c1: false, c2: false, c3: true, c4: false, blk1: false });
  assert.ok(!a.has("F1") && !a.has("vn") && !a.has("inv"), "faults, the vein and the inversion are shared");
});
