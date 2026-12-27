// TASKS.csv #5872 — Geological Mapping lit two ribbon buttons: Unit polygons (or Interpret), and the pane hidden under it. A click on the hidden pane's
// button only switched its light. The real ribbon and the two real drawing panes are mounted here, wired as ViewerModule wires them. SYNTHETIC data only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkTemp } from "./helpers/mkTemp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), req = createRequire(path.join(root, "package.json"));
const React = req("react"), TR = req("react-test-renderer"), { build } = req("esbuild"), h = React.createElement;
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
globalThis.document ??= { activeElement: null, body: {}, documentElement: { style: {} }, addEventListener() {}, removeEventListener() {}, querySelector: () => null };
const asked = []; let answer = "keep"; // the app's own question, answered here as a person would
globalThis.__geostrixConfirm = { host: (q) => { asked.push(q); q.resolve(answer); }, waiting: [], started: true, expired: false };

const cache = path.join(root, "node_modules", ".cache"); fs.mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-panes5872-")), out = path.join(dir, "m.mjs");
const plug = { name: "p", setup(b) {
  b.onResolve({ filter: /^react-dom$/ }, () => ({ path: "dom", namespace: "dom" })); b.onLoad({ filter: /./, namespace: "dom" }, () => ({ contents: "export const createPortal = (x) => x; export const flushSync = (f) => f();" })); // the ribbon is drawn where it stands
  b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (x) => ({ path: x.kind === "require-call" ? x.path : pathToFileURL(req.resolve(x.path)).href, external: true }));
  b.onResolve({ filter: /\?(url|raw|worker)$/ }, (x) => ({ path: x.path, namespace: "none" })); b.onLoad({ filter: /./, namespace: "none" }, () => ({ contents: 'export default "";' }));
  b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ contents: "export const useStore = () => globalThis.__panes5872;" }));
} };
fs.writeFileSync(out, (await build({ stdin: { contents: 'export { SurfaceRibbon } from "./src/modules/viewer/ViewerParts.jsx"; export { RibbonSlotContext } from "./src/components/Ribbon.jsx"; export { default as Polygons } from "./src/components/UnitPolygonPane.jsx"; export { default as Lines } from "./src/components/InterpretPane.jsx";', resolveDir: root, loader: "js" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", define: { "import.meta.env.DEV": "false", "import.meta.env": "{}" }, loader: { ".js": "jsx", ".css": "empty", ".svg": "text", ".png": "dataurl" }, logLevel: "error", plugins: [plug],
  banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(path.join(root, "package.json"))});` } })).outputFiles[0].text);
const M = await import(pathToFileURL(out).href);

// the 3D view's own state and its three ways to change it, as in ViewerModule
function View({ api }) {
  const [tool, setTool] = React.useState("sgStructs"), [kind, setKind] = React.useState(false), [d, setD] = React.useState({ on: false, points: [], finishSeq: 0 }), [maps, setMaps] = React.useState([]);
  const stop = () => setD((s) => ({ ...s, on: false, points: [] })), open = (k) => { if (kind) stop(); setKind((v) => (v === k ? false : k)); };
  globalThis.__panes5872 = { mapLayers: maps, addMapLayer: (l) => { const id = `L${maps.length + 1}`; setMaps((m) => [...m, { ...l, id }]); return id; }, updateMapLayer: (id, f) => setMaps((m) => m.map((l) => (l.id === id ? f(l) : l))), collars: [], survey: [], layers: {}, rasters: [], voxelModels: [], surfaceSamples: [], terrain: { z: [], ncols: 2, nrows: 2, bbox: [0, 0, 1, 1], elevations: [1, 1, 1, 1] }, viewerUiState: {}, modellingCodes: [] };
  Object.assign(api, { tool, kind, d, maps, setD });
  const pane = { drawing: d, onTyped: (typed) => setD((s) => (!!s.typed === typed ? s : { ...s, typed })), onStart: () => setD((s) => ({ ...s, on: true, points: [] })), onUndo() {}, onCancel: stop, onDone: stop, onClose: () => { setKind(false); stop(); } };
  return h(M.RibbonSlotContext.Provider, { value: { dataset: {} } }, h(M.SurfaceRibbon, { show: true, paneProps: (id) => ({ active: tool === id, expanded: tool === id, onClick: () => setTool((p) => (p === id ? null : id)) }), drawing: d, onShowPane: (id) => { setKind(false); stop(); setTool(id); },
    interpretOpen: kind, onInterpret: () => open(true), onPolygons: () => open("polygon") }), kind && h(kind === "polygon" ? M.Polygons : M.Lines, pane));
}
const act = (f) => TR.act(async () => { await f(); });
const words = (n) => (typeof n === "string" ? n : (n.children || []).map(words).join(""));
async function mount() {
  const api = {}; let r; asked.length = 0; answer = "keep";
  await act(() => { r = TR.create(h(View, { api })); });
  const buttons = () => r.root.findAll((n) => n.type === "button" && /ge-ribbon-btn/.test(n.props.className || ""));
  const b = (name) => buttons().find((n) => words(n).includes(name) || n.props["aria-label"] === name);
  return { api, click: (name) => act(() => b(name).props.onClick({})), lit: () => ["Geology map", "Outcrop structures", "Unit polygons", "Interpret"].filter((n) => /\bactive\b/.test(b(n).props.className)), open: (name) => b(name).props["aria-expanded"],
    type: (label, v) => act(() => r.root.findAll((n) => n.type === "input" && (n.props["aria-label"] === label || n.props.placeholder === label))[0].props.onChange({ target: { value: v } })),
    press: (text) => act(() => r.root.findAll((n) => n.type === "button" && words(n) === text)[0].props.onClick({})), draw: (points) => act(() => api.setD((s) => ({ ...s, on: true, points }))) };
}
const P = [[0, 0], [100, 0], [100, 100]].map(([x, y]) => ({ x, y, z: 0 }));

for (const [name, kind] of [["Unit polygons", "polygon"], ["Interpret", true]]) {
  test(`${name}: only its own button is lit; a click on a covered pane's button closes it and shows that pane`, async () => {
    const v = await mount(); assert.deepEqual(v.lit(), ["Outcrop structures"]);
    await v.click(name); assert.deepEqual(v.lit(), [name]); assert.ok(!v.open("Outcrop structures"), "not said to be open to a screen reader");
    await v.click("Outcrop structures"); assert.deepEqual([v.lit(), v.api.kind, v.api.tool], [["Outcrop structures"], false, "sgStructs"]);
    await v.click(name); await v.click("Geology map"); assert.deepEqual([v.lit(), v.api.tool], [["Geology map"], "sgMaps"]);
    await v.click("Geology map"); assert.deepEqual(v.lit(), [], "with no drawing pane a second click closes it, as before");
    assert.equal(asked.length, 0, "nothing to lose, nothing asked");
  });
  test(`${name}: closed by its own button, the pane it covered is back, and lit`, async () => {
    const v = await mount(); await v.click(name); await v.click(name); assert.deepEqual([v.lit(), v.api.tool], [["Outcrop structures"], "sgStructs"]);
  });
  test(`${name}: a half-drawn outline is asked about; Keep editing leaves everything`, async () => {
    const v = await mount(); await v.click(name); await v.draw(P.slice(0, 1));
    await v.click("Geology map"); assert.equal(asked.length, 1); assert.match(asked[0].message, kind === "polygon" ? /^Unit polygons: / : /^Interpretation lines: /);
    assert.deepEqual([v.api.kind, v.api.d.points.length, v.api.tool, v.lit()], [kind, 1, "sgStructs", [name]]);
    answer = null; await v.click("Geology map"); assert.deepEqual([v.api.kind, v.api.d.points.length], [kind, 1], "Escape keeps it too");
    answer = "discard"; await v.click("Geology map"); assert.deepEqual([v.api.kind, v.api.d.on, v.api.d.points.length, v.lit()], [false, false, 0, ["Geology map"]]);
  });
  test(`${name}: drawing started with no point yet has nothing to lose`, async () => {
    const v = await mount(); await v.click(name); await v.draw([]); await v.click("Geology map"); assert.deepEqual([asked.length, v.api.kind, v.api.d.on], [0, false, false]);
  });
}
test("a typed note or name is asked about, and no longer once it is used or cleared", async () => {
  const v = await mount(); await v.click("Interpret");
  await v.type("Line note", "seen at the creek"); await v.click("Outcrop structures"); assert.equal(asked.length, 1); assert.equal(v.api.kind, true);
  await v.type("Line note", ""); await v.click("Outcrop structures"); assert.deepEqual([asked.length, v.api.kind], [1, false]);
});
test("a unit typed for the next polygon is asked about; one a polygon already has is not", async () => {
  const v = await mount(); await v.click("Unit polygons"); await v.type("Unit (for example Basalt, Rhyolite)", "Basalt");
  await v.click("Geology map"); assert.deepEqual([asked.length, v.api.kind], [1, "polygon"]);
  await v.draw(P); await v.press("Finish"); assert.equal(v.api.maps.length, 1);
  await v.click("Geology map"); assert.deepEqual([asked.length, v.api.kind], [1, false]);
  await v.click("Interpret"); await v.click("Geology map"); assert.equal(asked.length, 1, "the closed pane's text is not remembered");
});
test("ViewerModule hands the ribbon and the panes what this needs; the covered panes stay mounted", () => {
  const v = fs.readFileSync(path.join(root, "src/modules/ViewerModule.jsx"), "utf8");
  assert.match(v, /<SurfaceRibbon [^\n]*drawing=\{interpret\} onShowPane=\{\(id\) => \{ setInterpretOpen\(false\); stopInterpret\(\); setToolPane\(id\); \}\}/);
  assert.match(v, /\{ drawing: interpret, onTyped: /);
  assert.match(v, /<div hidden=\{!!interpretOpen\}>/);
  assert.match(v, /interpretOpen=\{interpretOpen === true [^\n]*onInterpret=/, "StrixViewer's Interpret is not lit for the Unit polygons pane carried over from Geological Mapping");
  assert.match(v, /setToolPane\("sgStructs"\); if \(!interpretRef\.current\.points\.length && !interpretRef\.current\.typed\) setInterpretOpen\(false\);/, "measurements handed over by Add data are shown");
});
