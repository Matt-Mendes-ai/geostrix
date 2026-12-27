// TASKS.csv #5720 — inside a solid whose own volume is withheld: a block estimate and a grade-tonnage table count its blocks as asked and say in one line
// that the solid itself has no volume, and why (the file's header too); its undrilled zones are given as a share of it, never in m³. Made-up boxes only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { build, stop } from "esbuild";
import { mkdirSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import React from "react";
import TestRenderer from "react-test-renderer";
import { withheldSolid } from "../src/lib/withoutFigures.js";
import { withheldText } from "../src/lib/shellWithheld.js";
import { blockModelParamLines } from "../src/lib/blockModelExport.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.React = React; globalThis.window = globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const here = path.dirname(fileURLToPath(import.meta.url)), src = path.join(here, "..", "src"), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-inside5720-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
const js = (p) => JSON.stringify(path.join(src, p).replace(/\\/g, "/"));
await build({ stdin: { contents: `export { default as Tonnage } from ${js("components/GradeTonnageModal.jsx")}; export { default as Zones } from ${js("components/UndrilledZonesPane.jsx")}; import ${js("lib/undrilledZones.worker.js")};`, resolveDir: src, loader: "js" },
  bundle: true, format: "esm", platform: "node", outfile: path.join(dir, "b.mjs"), banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }, jsx: "transform", external: ["react", "react-dom"], logLevel: "silent",
  loader: { ".js": "jsx", ".css": "empty", ".svg": "dataurl", ".png": "dataurl", ".wasm": "file" }, define: { "import.meta.env": '{"DEV":false,"PROD":true,"BASE_URL":"./"}' },
  plugins: [{ name: "stand-ins", setup(b) { // every step shown; the store is this test's
    b.onLoad({ filter: /[\\/]components[\\/]Ribbon\.jsx$/ }, () => ({ loader: "js", contents: "export const TaskPaneHeader = () => null;" })); // it listens to the page
    b.onLoad({ filter: /[\\/]StepDialog\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ steps }) => React.createElement("div", null, steps.map((s, i) => React.createElement("section", { key: i }, s.body ?? s.content ?? s.render?.())));' }));
    b.onLoad({ filter: /[\\/]components[\\/]StepPane\.jsx$/ }, () => ({ loader: "jsx", contents: 'export default ({ top, steps, action, result, fineTune }) => <div>{top}{steps.map((s) => <section key={s.key}>{s.body}</section>)}<button data-run onClick={action.onClick}>{action.label}</button>{result?.body}{result?.after}{fineTune}</div>; export const StepNumbers = ({ rows }) => <div>{rows.filter(Boolean).map((r) => <p key={r.label} title={r.title}>{r.label}: {r.value}</p>)}</div>;' }));
    b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ loader: "js", contents: "export const useStore = () => globalThis.__store; export const useStoreRef = () => ({ current: globalThis.__store });" }));
  } }] });
await stop();
// the pane's worker, run in this process: the worker's own handler, on the same messages
const posted = globalThis.self ??= globalThis;
const { Tonnage, Zones } = await import(pathToFileURL(path.join(dir, "b.mjs")).href), handler = posted.onmessage;
let answer = null; posted.postMessage = (d) => answer?.(d);
globalThis.Worker = class { postMessage(data) { answer = (d) => setTimeout(() => this.onmessage({ data: d }), 0); handler({ data }); } terminate() {} };

const INDICES = Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
const box = (w, extra) => { const v = Float64Array.from([0, 0, 0, w, 0, 0, w, w, 0, 0, w, 0, 0, 0, w, w, 0, w, w, w, w, 0, w, w]); return { id: "b", name: "SKN body", closure: "natural", vertices: v, positions: v, indices: INDICES, volumeM3: w ** 3, ...extra }; };
const WHY = {
  far: [{ params: { volumeWithheld: true, volumeWithheldWhy: "far", farFromLogs: { beyondM: 60 } } }, "SKN body: no volume. Over 60 m from logs.", "the solid's own volume is withheld: most of what the search drew is over 60 m from any logged interval"],
  samples: [{ params: { volumeWithheld: true, samplesInside: { inside: 3, of: 40 } } }, "SKN body: no volume. Misses its samples.", "the solid's own volume is withheld: it holds only 3 of the 40 sample points it was built from"],
  one: [{ params: { volumeWithheld: true, volumeWithheldWhy: "one" } }, "SKN body: no volume. One hole gives no spacing: no reach limit, no volume.", "the solid's own volume is withheld: one logged hole gives no hole spacing, so no reach limit was applied"],
  wall: [{ closure: "artificial", params: { wallShare: 0.31 } }, "SKN body: no volume. 31% of it lies on its search or reach limit, not on a grade boundary.", "the solid's own volume is withheld: over a fifth of it is closed at its search or reach limit, not where the grades end"],
  cut: [{ params: { volumeWithheld: true, volumeWithheldWhy: "far", volumeWithheldFrom: "Halo A", volumeWithheldBeyondM: 60 } }, "SKN body: no volume. Over 60 m from logs.", "the solid's own volume is withheld, as for \"Halo A\", which it was made from: most of what the search drew is over 60 m from any logged interval"],
};

test("the line on screen and the line in the file, for every reason; none for a sound solid", () => {
  for (const [k, [extra, said, file]] of Object.entries(WHY)) { assert.equal(withheldText(box(80, extra)), said, k); assert.equal(withheldSolid(box(80, extra)), file, k); }
  assert.equal(withheldText(box(80, { params: {} })), null); assert.equal(withheldSolid(box(80, { params: {} })), ""); assert.equal(withheldText(null), null);
});

const cells = []; for (let x = 5; x < 100; x += 10) for (let y = 5; y < 100; y += 10) for (let z = 5; z < 100; z += 10) cells.push({ x, y, z, dx: 10, dy: 10, dz: 10, value: 3, support: "interpolated" });
const model = { id: "m", name: "Zn blocks", cells, params: { element: "Zn", unit: "%" } };
const TOKEN = { key: "k" };
async function mount(el) { let r; await TestRenderer.act(async () => { r = TestRenderer.create(el); }); const txt = (n) => (typeof n === "string" ? n : (n?.children || []).map(txt).join("")); return { r, all: (f) => r.root.findAll(f), text: () => txt(r.root), txt }; }

test("grade-tonnage inside a withheld solid: its 512 blocks are counted, and one line says why the solid has no volume", async () => {
  for (const [extra, said] of [[{ ...WHY.samples[0] }, WHY.samples[1]], [{ params: {} }, null]]) {
    const s = box(80, extra); globalThis.__store = { layers: {}, generatedSurfaces: [s], voxelModels: [model], project: {}, updateVoxelModel() {} };
    const d = await mount(React.createElement(Tonnage, { model, epsg: 26909, onClose() {} }));
    assert.doesNotMatch(d.text(), /no volume/);
    const pick = d.all((n) => n.type === "select" && n.props["aria-label"] === "Solid to report inside")[0]; await TestRenderer.act(async () => { pick.props.onChange({ target: { value: "b" } }); });
    assert.match(d.text(), /512 block\(s\) counted whole/); assert.equal(d.text().includes(WHY.samples[1]), !!said); TestRenderer.act(() => d.r.unmount());
  }
});

test("beside a grade shell whose volume is withheld, the comparison gives the reason, not its volume", async () => {
  for (const [share, shown] of [[0.31, false], [0.1, true]]) {
    globalThis.__store = { layers: {}, generatedSurfaces: [box(80, { closure: "artificial", params: { tool: "numeric grade shell", element: "Zn", cutoff: 2, wallShare: share } })], voxelModels: [model], project: {}, updateVoxelModel() {} };
    const d = await mount(React.createElement(Tonnage, { model, epsg: 26909, onClose() {} }));
    assert.equal(/0\.51 Mm³/.test(d.text()), shown); assert.match(d.text(), /Report inside it/); TestRenderer.act(() => d.r.unmount());
  }
});

test("a block file's header carries the estimate's line about its solid", () => {
  const line = `SKN body: 40 sample(s) inside used, 2 outside left out; 488 block(s) outside it dropped; ${withheldSolid(box(80, WHY.samples[0]))}`;
  assert.ok(blockModelParamLines({ ...model, params: { ...model.params, restrictedToVolume: line } }).includes(`restrictedToVolume: ${line}`));
  const m = readFileSync(path.join(src, "components/GradeEstimationModal.jsx"), "utf8");
  assert.match(m, /block\(s\) outside it dropped\$\{shellInfo\.withheld \? `; \$\{shellInfo\.withheld\}` : ""\}`/);
});

test("undrilled zones of a withheld body: shares of it, no m³; of a sound one, m³ as before", async () => {
  for (const [extra, withheld] of [[WHY.one[0], true], [{ params: {} }, false]]) {
    const added = []; globalThis.__store = { collars: [{ hole_id: "DH-1", x: 10, y: 10, z: 100, azimuth: 0, dip: 90, length: 100 }], survey: [], assays: [], plannedHoles: [], getProjectToken: () => TOKEN, isSameProject: (t) => t === TOKEN };
    const d = await mount(React.createElement(Zones, { solids: [box(100, extra)], onAdd: (z) => added.push(z), onClose() {} }));
    await TestRenderer.act(async () => { d.all((n) => n.type === "select")[0].props.onChange({ target: { value: "b" } }); });
    await TestRenderer.act(async () => { d.all((n) => n.props["data-run"] != null)[0].props.onClick(); await new Promise((q) => setTimeout(q, 400)); });
    const result = d.text().slice(d.text().indexOf("Not covered"), d.text().indexOf("Fine-tune"));
    assert.match(result, withheld ? /^Not covered\d+\.\d %Zones1/ : /^Not covered[\d.,]+ M?m³Zones1/, result); // #5779: figures, then a row per zone
    assert.match(result, withheld ? /\d+\.\d %E [\d.,]+ N/ : /[\d.,]+ M?m³E [\d.,]+ N/);
    if (withheld) assert.doesNotMatch(result.replace(/gaps? under [\d.,]+ M?m³/g, ""), /m³/);
    const [c, u] = [/Zones1Covered([\d.]+) %/, /^Not covered([\d.]+) %/].map((q) => Number(q.exec(result)?.[1])); if (withheld) assert.ok(Math.abs(c + u - 100) < 0.11, `${c} and ${u}`);
    await TestRenderer.act(async () => { d.all((n) => n.type === "button" && d.txt(n) === "Add to 3D")[0].props.onClick(); });
    assert.equal(added[0].volumeM3 === null, withheld); assert.equal(/m³/.test(added[0].tip), !withheld); assert.equal(added[0].params.volumeWithheldFrom, withheld ? "SKN body" : undefined);
    TestRenderer.act(() => d.r.unmount());
  }
});
