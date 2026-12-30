// TASKS.csv #5883 (#5779, group 18, before it) — a number box in which nobody typed writes nothing, in every tool: it may show a rounded number (10.6 mm for 10.583) or one that
// follows its source. Enter in a box marked `suggested` takes the number shown as the user's own, and picks the choice the box stands beside. The chosen button pressed again writes nothing.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React, { useState } from "react";
import TestRenderer, { act } from "react-test-renderer";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules/.cache");
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-untouched5883-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const stubStore = { name: "stub-store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => globalThis.__store;", loader: "js" }));
} };
const from = (what, f) => `export { ${what} } from ${JSON.stringify(path.join(root, "src", f))};`;
const entry = path.join(dir, "e.jsx"), out = path.join(dir, "m.mjs");
writeFileSync(entry, [from("default as NumberInput", "components/NumberInput.jsx"), from("Segmented", "components/toolParts.jsx"), from("StepBox, PictureChoice", "components/tileParts.jsx"), from("TypeRow, FrameFields", "components/layoutPanelParts.jsx"),
  from("default as AddAllUnits", "modules/viewer/AddAllUnits.jsx"), from("default as CollarElevationChoice", "components/CollarElevationChoice.jsx"), from("default as MineralPercentBox", "components/MineralPercentBox.jsx"),
  from("default as SampleGridPanel", "components/SampleGridPanel.jsx"), from("default as SurveyPlannerPanel", "components/SurveyPlannerPanel.jsx"), from("default as VoxelRangeNumber", "components/VoxelRangeNumber.jsx")].join("\n"));
writeFileSync(out, (await build({ entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", plugins: [stubStore], external: ["react", "react-dom", "react/jsx-runtime"],
  loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error", define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } })).outputFiles[0].contents);
const M = await import(pathToFileURL(out)), h = React.createElement;

const draw = (node) => { let r; act(() => { r = TestRenderer.create(node); }); return r.root; };
const boxes = (r) => r.findAll((n) => n.type === "input" && n.props.type === "text");
const named = (r, name) => boxes(r).find((b) => b.props["aria-label"] === name);
const leave = (b) => act(() => b.props.onBlur({ target: { value: b.props.value } }));
const key = (b, k) => act(() => b.props.onKeyDown({ key: k, preventDefault() {}, currentTarget: { value: b.props.value } })), enter = (b) => key(b, "Enter");
const type = (at, v) => { act(() => at().props.onChange({ target: { value: v } })); leave(at()); };
const button = (r, name) => r.findAllByType("button").find((b) => b.props["aria-label"] === name || JSON.stringify(b.children.map((c) => (typeof c === "string" ? c : c.children?.join?.("")))).includes(name));

test("#5883 a box only entered and left, or Enter in it, writes nothing; what is typed is written once, also the number that was shown", () => {
  const got = [], n = draw(h(M.NumberInput, { value: 10.6, onChange: (v) => got.push(v) })), at = () => boxes(n)[0];
  leave(at()); enter(at()); leave(at()); assert.deepEqual(got, [], "left as it was");
  type(at, "12"); assert.deepEqual(got, [12]);
  type(at, "10.6"); assert.deepEqual(got, [12, 10.6], "a number typed is written, also the one that was shown");
  act(() => at().props.onChange({ target: { value: "0,05" } })); enter(at()); leave(at()); assert.deepEqual(got, [12, 10.6, 0.05], "a comma; Enter and then leaving is one write");
});

test("#5883 the arrow keys write, and at the end of the range nothing", () => {
  const got = [];
  function Pane() { const [v, set] = useState(9.5); return h(M.NumberInput, { value: v, max: 10, step: 0.5, onChange: (x) => { got.push(x); set(x); } }); }
  const n = draw(h(Pane)); key(boxes(n)[0], "ArrowUp"); assert.deepEqual(got, [10]); key(boxes(n)[0], "ArrowUp"); leave(boxes(n)[0]); assert.deepEqual(got, [10]); key(boxes(n)[0], "ArrowDown"); assert.deepEqual(got, [10, 9.5]);
});

test("#5883 an empty box: left, nothing; emptied, null; a refused entry stays refused and writes nothing", () => {
  const got = [], n = draw(h(M.NumberInput, { value: null, allowEmpty: true, onChange: (v) => got.push(v) })), at = () => boxes(n)[0];
  leave(at()); enter(at()); assert.deepEqual(got, []);
  const set = [], full = draw(h(M.NumberInput, { value: 5, allowEmpty: true, min: 1, onChange: (v) => set.push(v) })), b = () => boxes(full)[0];
  type(b, ""); assert.deepEqual(set, [null]);
  type(b, "0"); assert.equal(b().props["aria-invalid"], true); leave(b()); enter(b()); assert.equal(b().props["aria-invalid"], true); assert.deepEqual(set, [null]);
});

test("#5883 a suggested number: left, it stays suggested; Enter, the arrow keys, − and + and typing make it the user's own", () => {
  const got = [], n = draw(h(M.NumberInput, { value: 25, suggested: true, onChange: (v) => got.push(v) })), at = () => boxes(n)[0];
  leave(at()); assert.deepEqual(got, []); enter(at()); assert.deepEqual(got, [25]); leave(at()); assert.deepEqual(got, [25]); type(at, "25"); assert.deepEqual(got, [25, 25]);
  const step = [], s = draw(h(M.StepBox, { label: "Cell (m)", value: 25, suggested: true, onChange: (v) => step.push(v) }));
  leave(boxes(s)[0]); assert.deepEqual(step, []); enter(boxes(s)[0]); assert.deepEqual(step, [25]); act(() => button(s, "Cell (m) +").props.onClick()); assert.equal(step.length, 2); assert.ok(step[1] > 25);
});

test("#5883 a value shown to four figures (a range in the 3D view) is not rounded by passing through", () => {
  const got = [], n = draw(h(M.VoxelRangeNumber, { value: 0.19643217, label: "Lowest", onCommit: (v) => got.push(v) }));
  leave(boxes(n)[0]); enter(boxes(n)[0]); assert.deepEqual(got, []); type(() => boxes(n)[0], "0.2"); assert.deepEqual(got, [0.2]);
});

test("#5883 the chosen button pressed again writes nothing, unless it takes a suggestion or starts a view anew", () => {
  const chose = [], opts = [["all", "Every hole"], ["none", "None"]], s = draw(h(M.Segmented, { label: "Labels", value: "all", onChange: (v) => chose.push(v), options: opts }));
  act(() => s.findAllByType("button")[0].props.onClick()); assert.deepEqual(chose, []); act(() => s.findAllByType("button")[1].props.onClick()); assert.deepEqual(chose, ["none"]);
  const again = [], g = draw(h(M.Segmented, { label: "Drawn as", value: "all", again: true, onChange: (v) => again.push(v), options: opts })); act(() => g.findAllByType("button")[0].props.onClick()); assert.deepEqual(again, ["all"]);
  const pic = [], p = draw(h(M.PictureChoice, { label: "Shape", value: "a", onChange: (v) => pic.push(v), options: [["a", "A"], ["b", "B"]] })); act(() => p.findAllByType("button")[0].props.onClick()); act(() => p.findAllByType("button")[1].props.onClick()); assert.deepEqual(pic, ["b"]);
});

test("#5779 Layout: type and frame, passed through, write nothing", () => {
  const wrote = [], up = (p) => wrote.push(p), t = draw(h("div", null, h(M.TypeRow, { sel: { type: "text" }, pt: 8.5, onPt: (v) => up({ pt: v }), ink: "#000000", updateSelected: up }), h(M.FrameFields, { sel: { type: "text" }, ink: "#000000", updateSelected: up })));
  for (const b of boxes(t)) { leave(b); enter(b); }
  act(() => button(t, "Align left").props.onClick()); assert.deepEqual(wrote, []);
  act(() => button(t, "Align right").props.onClick()); assert.deepEqual(wrote, [{ align: "right" }]);
});

// the tools whose box shows a number that is not the user's yet, or stands beside a choice
test("#5883 Add all units: the share's box left keeps the choice; Enter or its own radio picks it", () => {
  const cand = { modelling: ["A"], logged: ["A", "B"], total: 100, leftOut: [] }, make = () => draw(h(M.AddAllUnits, { open: true, setOpen() {}, stackUnits: [], setStackUnits() {}, rows: [], candidates: { ...cand, modelling: [{ key: "A", label: "A", m: 60, holes: 5 }], logged: [{ key: "A", label: "A", m: 60, holes: 5 }] }, codesOf: () => ["A"], label: (x) => x, pBtn: {} }));
  const on = (r) => r.findAll((n) => n.type === "input" && n.props.type === "radio" && n.props.name === "add-all-mode").map((x) => !!x.props.checked), box = (r) => named(r, "Share of the logged metres (%)");
  const a = make(); leave(box(a)); assert.deepEqual(on(a), [true, false, false]); enter(box(a)); assert.deepEqual(on(a), [false, false, true]);
  const b = make(); act(() => b.findAll((n) => n.props?.name === "add-all-mode" && n.type === "input")[2].props.onChange()); assert.deepEqual(on(b), [false, false, true]);
});

test("#5883 one elevation for every collar: its box left keeps the choice; Enter, a number or its own radio picks it", () => {
  globalThis.__store = { terrain: null }; const got = [], modal = { target: "collars", mapping: {} }, r = draw(h(M.CollarElevationChoice, { modal, onChange: (m) => got.push(m) }));
  leave(boxes(r)[0]); assert.deepEqual(got, []); enter(boxes(r)[0]); assert.equal(got[0].zFixedOn, true); type(() => boxes(r)[0], "350"); assert.deepEqual([got[1].zFixedOn, got[1].zFixed], [true, 350]);
  act(() => r.findAll((n) => n.type === "input" && n.props.type === "radio")[1].props.onChange()); assert.equal(got[2].zFixedOn, true);
});

test("#5883 the share under which an interval is MIXED: left, the default goes on; Enter keeps it", () => {
  const allRows = Array.from({ length: 40 }, (_, i) => ({ hole: "H1", from: i, to: i + 1, Met_HEM_pct: String(60 - i), Met_GOE_pct: String(30 + i), Met_SHL_pct: "10" })), got = [];
  const modal = { target: "mnlgy", fileName: "m.csv", headers: ["hole", "from", "to", "Met_HEM_pct", "Met_GOE_pct", "Met_SHL_pct"], mapping: { hole_id: "hole", from: "from", to: "to" }, allRows, mineralMode: "single" };
  const r = draw(h(M.MineralPercentBox, { modal, onChange: (m) => got.push(m) })), box = () => named(r, "Share under which an interval is MIXED, %");
  assert.ok(box(), "the box is drawn"); const was = box().props.value; leave(box()); assert.deepEqual(got, []); enter(box()); assert.equal(got.at(-1).mixedBelow, was);
});

const src = (f) => readFileSync(path.join(root, "src", f), "utf8").replace(/\r\n/g, "\n");
test("#5883 every box with a suggested number says so", () => {
  const SUGGESTED = { "modules/viewer/ViewerParts.jsx": 3, "components/BestIntercepts.jsx": 1, "components/GradeEstimationModal.jsx": 6 /* #5990: Across it, Ore from */, "components/GradeTonnageModal.jsx": 1, "components/SampleGridPanel.jsx": 2, "components/HoleValueGridPanel.jsx": 2, "components/DrillProgramSection.jsx": 1,
    "components/QAQCPanel.jsx": 1, "components/MineralPercentBox.jsx": 1, "modules/viewer/AddAllUnits.jsx": 1, "components/CollarElevationChoice.jsx": 1, "components/SurveyPlannerPanel.jsx": 1, "modules/viewer/TrendHelper.jsx": 2, "modules/viewer/panes/GradeShellPane.jsx": 2 /* the cell: #5932 */, "modules/LayoutModule.jsx": 1,
    "components/UnsampledChoice.jsx": 1, "modules/viewer/panes/UnsampledColumn.jsx": 1, "components/MapModelPanel.jsx": 1, "components/CoreOrientationCalculator.jsx": 1 };
  for (const [f, n] of Object.entries(SUGGESTED)) assert.equal((src(f).match(/<(?:NumberInput|StepBox|UnitBox|NumBox)\b(?:(?!<NumberInput|<StepBox)[\s\S]){0,900}? suggested(?:=\{| value=)/g) || []).length, n, f);
  for (const f of ["components/VariogramModal.jsx", "components/PredictivePanel.jsx"]) assert.match(src(f), /<Segmented[^\n]*\bagain\b/, f);
  assert.match(src("modules/viewer/TrendHelper.jsx"), /name="trendKnownHow"[^\n]*onClick=\{\(\) => setSelId\("typed"\)/, "the typed trend is chosen with one click");
});

test("#5883 the boxes that are not a NumberInput write only a change: class breaks, a local grid's name, the block size, a view's name", () => {
  assert.match(src("components/SurfaceMappingPanel.jsx"), /if \(e\.target\.value !== e\.target\.defaultValue\) setBreaks\(l, e\.target\.value\)/);
  assert.match(src("components/LocalGridPanel.jsx"), /if \(name\.trim\(\) !== \(lg\?\.name \|\| ""\)\) setLocalGrid\(name\)/);
  assert.match(src("components/GeomlBlockSize.jsx"), /if \(text !== \(typed == null \? "" : String\(typed\)\)\) onChange/);
  assert.match(src("modules/viewer/ViewerParts.jsx"), /renameDraft\.trim\(\) !== t\.name\) renameTheme/);
  const walk = (d) => readdirSync(path.join(root, "src", d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith(".jsx") ? [`${d}/${e.name}`] : []));
  const own = [...walk("components"), ...walk("modules")].filter((f) => /type="number"[^>]*onBlur|type="number"[\s\S]{0,300}onBlur=\{commit/.test(src(f)));
  assert.deepEqual(own, ["components/GeomlBlockSize.jsx"], "a number box of its own that writes when left");
});
