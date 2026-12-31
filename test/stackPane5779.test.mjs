// TASKS.csv #5779 group 4 (Matt, 2026-12-26: "Strat. stack keeps its four steps, names shown on hover") — the Strat. stack pane drawn as approved: one unit
// table in the legend's colours, a wave button for an unconformity, the rarer choices in a "⋯", two pairs of choices for the method. SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { holesOrderPlan } from "../src/lib/holesOrder.js";

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-stack5779-")), out = path.join(dir, "stack.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const store = { name: "store", setup(b) { b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ contents: "export const useStore = () => globalThis.__store5779;", loader: "js" }));
  b.onLoad({ filter: /[\\/]compareState\.js$/ }, () => ({ contents: "export const useCompare = () => ({ on: false }), setCompare = () => {};", loader: "js" })); } };
writeFileSync(out, (await build({ stdin: { contents: 'export { default as StackPane } from "./src/modules/viewer/panes/StackPane.jsx"; export { default as InterpretationBar } from "./src/modules/viewer/InterpretationBar.jsx";', resolveDir: path.join(here, ".."), loader: "jsx" },
  bundle: true, write: false, loader: { ".wasm": "empty" }, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "three"], plugins: [store] })).outputFiles[0].text);
globalThis.__store5779 = { layers: {}, interpretations: null, stratStack: {}, voxelModels: [], structuralTrends: null };
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const P = await import(pathToFileURL(out).href), html = (...a) => renderToStaticMarkup(React.createElement(...a));

const legend = { A: "#010203", B: "#040506", C: "#070809", D: "#0a0b0c" };
const stack = (o = {}) => html(P.StackPane, { toolPane: "stack", paneHeader: () => null, clusterNote: () => null, clusterGuard: (f) => f, emptyPaneHint: (x) => x, gempyTitle: () => undefined, collars: [{}], litho_units: ["A", "B", "C", "D"], unitRank: null,
  isCover: (u) => /^OB/.test(u), mcodeRole: new Map(), mcodeNames: new Set(), modellingCodeList: [], lithoGroups: [], lithoGroupKey: (g) => `group:${g.id}`, isLithoGroupKey: (u) => u.startsWith("group:"), isMcodeKey: (u) => u.startsWith("mcode:"), lithoGroupRole: () => null, rawRole: () => null, resolveLithoTarget: () => null, twinInStack: () => false,
  layers: { litho: [] }, implicitSurfaces: [], mapLayers: [], faultCandidates: [], faultK: {}, stackFaults: [], stackUnits: ["A", "B", "C", "D"], stackBreaks: [], stackMethod: "gempy", stackRelation: "erode", stackAdd: "", includeSectionContacts: true, unitColour: (layer, u) => (layer === "litho" ? legend[u] : null), ...o });
const rows = (s) => s.slice(s.indexOf("data-unit-table"), s.indexOf('data-step-body="faults"')).split("data-unit-colour").slice(1);

test("the four steps stay; each number's name shows on hover and focus, so the greyed Result takes the focus too and does nothing", () => {
  const s = stack(), bar = s.slice(s.indexOf('role="tablist"'), s.indexOf("data-step-body"));
  assert.deepEqual([...bar.matchAll(/aria-label="(\d\. [^"]+)"/g)].map((m) => m[1]), ["1. Units", "2. Faults", "3. Method", "4. Result"]);
  assert.match(bar, /aria-disabled="true"[^>]*aria-label="4\. Result"/); assert.doesNotMatch(bar, / disabled=""| title=/, "its own label in place of the slow tooltip");
});

test("the unit table: each unit in the legend's colour, its group's or code's own when it has one, a deleted group in none", () => {
  const colours = (s) => rows(s).map((r) => r.match(/background:([^"]+)"/)[1]);
  assert.deepEqual(colours(stack()), Object.values(legend));
  const g = { id: "1", name: "Pile", color: "#abcdef", codes: ["B"] };
  assert.deepEqual(colours(stack({ stackUnits: ["group:1", "mcode:M", "A", "group:2"], modellingCodeList: [{ name: "M", color: "#123456" }], resolveLithoTarget: (u) => (u === "group:1" ? g : null) })), ["#abcdef", "#123456", "#010203", "none"]);
  assert.deepEqual(colours(stack({ stackUnits: ["group:1", "A"], resolveLithoTarget: () => ({ ...g, color: null }) }))[0], legend.B, "a group with no colour: its first code's");
});

test("the wave button: on the units between the first and the last, pressed with a dashed line where a mark is; a mark left above the last unit can be taken off", () => {
  const waves = (s) => rows(s).map((r) => (r.match(/aria-pressed="(true|false)"/) || [])[1] ?? null);
  assert.deepEqual(waves(stack()), [null, "false", "false", null]);
  const s = stack({ stackBreaks: ["A"] });
  assert.deepEqual(waves(s), [null, "true", "false", null]); assert.equal(s.match(/2px dashed/g).length, 1);
  assert.deepEqual(waves(stack({ stackBreaks: ["C"] })), [null, "false", "false", "true"]);
  assert.doesNotMatch(stack({ stackUnits: ["A", "B"] }), /Unconformity above this unit/);
});

test("the holes against the stack: one amber box with their order, a button, and the pairs they do not settle", () => {
  const logs = (holes) => holes.flatMap((h, i) => h.map((value, k) => ({ hole_id: `H${i}`, from: k * 10, to: k * 10 + 10, value })));
  const many = (n, u) => Array.from({ length: n }, () => u), units = ["B", "A", "C", "D"];
  const plan = holesOrderPlan(logs([...many(6, ["A", "B"]), ...many(4, ["C", "D"]), ...many(3, ["D", "C"])]), units);
  const s = stack({ stackUnits: units, holesPlan: plan, stackHoles: { order: plan.order, conflicts: [{ older: 0, younger: 1, against: 6, of: 6 }] } });
  assert.equal(s.match(/role="note"/g).length, 1);
  assert.match(s, /The holes&#x27; order: A, B, C, D\./); assert.match(s, /Not settled by the holes: C \/ D: 4 holes one way, 3 the other\./); assert.match(s, />Use the holes&#x27; order</);
});

test("the method: two pairs of choices; the second goes for a flat-lying pile and between unconformities", () => {
  const s = stack(); for (const k of ["The units lie", "Folded or steep", "Flat-lying", "Each unit", "Erode", "Conformable"]) assert.ok(s.includes(k), k);
  assert.doesNotMatch(stack({ stackMethod: "layercake" }), /Each unit/);
  const p = stack({ stackBreaks: ["A"] }); assert.doesNotMatch(p, /Each unit/); assert.match(p, /Packages between unconformities/);
});

test("a fault's card: its picks and k in its heading", () => {
  const s = stack({ stackFaults: ["FZ|"], faultCandidates: [{ key: "FZ|", type: "FZ", n: 21, faultLike: true }], faultK: { "FZ|": { k: 7.2 } } });
  assert.match(s, /FZ · 21 picks · k 7</); assert.match(s, /Offsets every unit/);
});

test("the interpretations: before the first Duplicate only the \"⋯\"; then the list, with Compare and Delete from two up", () => {
  const bar = (interpretations) => { globalThis.__store5779 = { ...globalThis.__store5779, interpretations }; return html(P.InterpretationBar, { surfaces: [] }); };
  const has = (s) => ["Duplicate", "Rename", "Compare", "Delete"].filter((k) => s.includes(`>${k}<`));
  const none = bar(null); assert.deepEqual(has(none), ["Duplicate"]); assert.doesNotMatch(none, /<select/);
  const rec = (id) => ({ id, name: `Interpretation ${id}`, stack: {}, settings: null, trend: null }), two = bar({ active: "1", list: [rec("1"), rec("2")] });
  assert.deepEqual(has(two), ["Duplicate", "Rename", "Compare", "Delete"]); assert.match(two, /<select/);
  assert.match(two, /width:max-content/, "a side panel's menu is as wide as its choices");
});

test("#6106 a fault's saved start that was taken out of the stack is shown as it is, not as \"Offsets every unit\"", () => {
  const start = (o) => { const h = stack({ stackFaults: ["fault|F1"], ...o }), at = h.indexOf('aria-label="Units this fault offsets"'); return h.slice(at, h.indexOf("</select>", at)).match(/<option[^>]* selected=""[^>]*>[^<]*/)?.[0].replace(/^.*>/, ""); };
  const from = (x) => ({ stackFaultOffsets: { "fault|F1": { from: x } } });
  assert.equal(start(from("B")), "Offsets B and the units below it"); assert.equal(start({}), "Offsets every unit");
  assert.equal(start(from("GONE")), "Offsets GONE and the units below it"); assert.equal(start(from("group:9")), "Offsets (deleted group) and the units below it");
});
