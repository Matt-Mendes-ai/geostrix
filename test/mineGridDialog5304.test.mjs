// TASKS.csv #5304 — "Work on the mine grid…": the window itself, page by page as drawn (what the copy will be, the wait, the copy with one hole to check, no copy and why),
// with a stand-in for the store's saveCopy (the real one: mineGridCopyStore5304). SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import TR, { act } from "react-test-renderer";
globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.window ??= globalThis;
const events = []; globalThis.dispatchEvent = (e) => { events.push(e.detail?.action); return true; }; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache"); mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-mg5304-")); process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
await build({ stdin: { contents: `export { default as Dialog } from "./src/components/MineGridCopyDialog.jsx"; export { nodesOnGrid } from "./src/lib/mineGridCopy.js"; export { copyMap } from "./src/lib/mineGridMap.js"; export { tieFromOrigin } from "./src/lib/localGridTie.js"; export { tieTerrainToLocal } from "./src/lib/terrainTie.js"; export { projectToMine } from "./src/lib/mineGrid.js";`, resolveDir: root, loader: "jsx" },
  bundle: true, outfile: path.join(dir, "d.mjs"), format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], loader: { ".js": "jsx" }, logLevel: "error", define: { "import.meta.env": "{}" },
  plugins: [{ name: "stand-ins", setup(b) {
    b.onLoad({ filter: /[\\/]store\.jsx$/ }, () => ({ contents: "export const useStore = () => globalThis.__store5304;", loader: "js" }));
    b.onLoad({ filter: /[\\/]useFocusTrap\.js$/ }, () => ({ contents: "export const useFocusTrap = () => {};", loader: "js" }));
    b.onLoad({ filter: /[\\/]useEscapeKey\.js$/ }, () => ({ contents: "export const useEscapeKey = (f) => { globalThis.__esc5304 = f; };", loader: "js" }));
  } }] });
const { Dialog, nodesOnGrid, copyMap, tieFromOrigin, tieTerrainToLocal, projectToMine } = await import(pathToFileURL(path.join(dir, "d.mjs")).href);

const X = 648000, Y = 5349000, tie = tieFromOrigin({ lx: 10000, ly: 20000, wx: X, wy: Y, rotationDeg: 24.3, scale: 0.9997, epsg: 26917 });
const terrain = { bbox: [X - 900, Y - 900, X + 900, Y + 900], gridW: 61, gridH: 61, elevations: new Array(3721).fill(300) };
const square = [[X, Y], [X + 200, Y], [X + 200, Y + 200], [X, Y + 200], [X, Y]];
const project = (more = {}, name = "Main") => ({ project: { name: "SYN", epsg: 26917, crsSet: true, mineGrid: { name, tie } }, collars: [{ hole_id: "H1", x: X + 25, y: Y - 77, z: 300 }, { hole_id: "H2", x: X + 125, y: Y + 40, z: 300, azimuth: 10 }],
  survey: [{ hole_id: "H1", depth: 50, azimuth: 201, dip: -58 }, { hole_id: "H1", depth: 0, azimuth: 198.5, dip: -60 }], mapLayers: [{ id: "m", name: "Geology", features: [{ parts: [square] }] }], surfaceStructures: [{ id: "s", rows: [{ x: X, y: Y, dip: 40, dipDir: 100 }] }],
  terrain, rasters: [], voxelModels: [], layers: {}, ...more });
const VOX = [{ id: "v", name: "Fe", source: "estimate-idw", params: {}, cells: [0, 1].map((i) => ({ x: X + 20 * i, y: Y, z: 200, dx: 20, dy: 20, dz: 4, value: i })) }];
// saveCopy as the store has it: the move, two stops at "Save the copy", then `answer`
const open = (live, answer = () => ({ ok: true })) => {
  const log = { closed: 0, parts: [] }; let tree;
  globalThis.__store5304 = { ...live, saveCopy: async (make, step) => {
    const at = async (n) => { log.parts.push(n); await step(n); }, r = await make(live); log.name = r.name; await at(3); await at(3);
    const a = answer(r); if (a.ok) globalThis.__store5304 = { ...globalThis.__store5304, ...live, ...r.fields, saveCopy: null }; return a;
  } };
  act(() => { tree = TR.create(React.createElement(Dialog, { onClose: () => { log.closed++; } })); });
  const text = (n = tree.toJSON()) => (n == null ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map((c) => text(c)).join("") : text(n.children));
  const button = (re) => tree.root.findAll((n) => n.type === "button" && re.test(text(n.children.length ? flat(n) : null)))[0], flat = (n) => (typeof n === "string" ? n : n.children.map(flat).join(""));
  const page = () => tree.root.findAll((n) => n.props?.["data-step-dialog"] !== undefined && typeof n.type === "string")[0].props["data-step"];
  const until = async (key) => { for (let i = 0; i < 200 && page() !== key; i++) await act(() => new Promise((r) => setTimeout(r, 20))); assert.equal(page(), key, text()); };
  return { log, text, button, page, until, tree, press: async (re) => { const b = button(re); assert.ok(b && !b.props.disabled, `${re}`); await act(async () => { b.props.onClick(); }); } };
};

test("what the copy will be: both plans, the turn and scale as the tie's card shows them, the counts and what changes; Cancel closes", async () => {
  const d = open(project()), s = d.text();
  for (const x of ["Now NAD83 / UTM zone 17N", "The copy Main", "Turn24.30°", "Scale0.999700", "Grid RL = elevation +", "2drillholes", "1map layer", "1measurement", "1terrain", "collars and 2 survey stations; azimuths turn 24.3°", "This project stays as it is.", "Save the copy…"]) assert.ok(s.includes(x), `${x} in ${s}`);
  const to = tieTerrainToLocal(terrain, tie, 26917, 512); assert.deepEqual(nodesOnGrid({ tie }, 26917, terrain.bbox, 61, 61), [to.gridW, to.gridH]); assert.ok(s.includes(`redrawn north-up: 61 × 61 to ${to.gridW} × ${to.gridH} nodes`));
  assert.ok(!s.includes("Estimate again")); assert.equal(d.tree.root.findAll((n) => n.type === "svg" && n.props.role === "img").length, 2);
  await d.press(/^Cancel$/); assert.equal(d.log.closed, 1); assert.deepEqual(d.log.parts, []);
});
test("a block model that turns: the amber note; the same model on a grid that is only shifted has none", () => {
  assert.ok(open(project({ voxelModels: VOX })).text().includes("Estimate again on the copy."));
  const p = project({ voxelModels: VOX }); p.project.mineGrid.tie = tieFromOrigin({ lx: 0, ly: 0, wx: X, wy: Y, rotationDeg: 0, scale: 1, epsg: 26917 });
  const s = open(p).text(); assert.ok(!s.includes("Estimate again") && s.includes("1block model") && !s.includes("corners empty"), s);
});
test("a model turned before the copy (#5993): the note goes by its total turn, so a grid that is only shifted has it and a grid that turns it back has none", async () => {
  const at = (rotationDeg, gridTurnDeg) => { const p = project({ voxelModels: [{ ...VOX[0], gridTurnDeg, turnedDeg: Math.abs(gridTurnDeg) }] }); p.project.mineGrid.tie = tieFromOrigin({ lx: 0, ly: 0, wx: X, wy: Y, rotationDeg, scale: 1, epsg: 26917 }); return p; };
  for (const [rot, had, says] of [[0, 5, true], [24.3, -24.3, false], [24.3, 24.3, true], [-24.3, 24.3, false]]) {
    let made; const d = open(at(rot, had), (r) => { made = r; return { ok: true }; }); assert.equal(d.text().includes("Estimate again on the copy."), says, `${rot} after ${had}`);
    await d.press(/^Save the copy…$/); await d.until("done"); assert.equal(made.fields.voxelModels[0].turnedDeg > 0, says, `the copy itself: ${rot} after ${had}`);
  }
});
test("saved: one hole before and now, its first survey azimuth (the collar's when it has no survey), and the RL typed goes into the copy", async () => {
  let made; const d = open(project(), (r) => { made = r; return { ok: true }; });
  act(() => d.tree.root.findAll((n) => n.type === "input")[0].props.onChange({ target: { value: "1000" } }));
  await d.press(/^Save the copy…$/); await d.until("done");
  const [gx, gy] = projectToMine({ tie }, 26917)(X + 25, Y - 77), f = (v) => v.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), s = d.text();
  for (const x of ["The copy is open in its own tab", "Files in NAD83 / UTM zone 17N still go in and out.", `Easting${f(X + 25)}${f(gx)}`, `Northing${f(Y - 77)}${f(gy)}`, "Azimuth198.5°222.8°"]) assert.ok(s.includes(x), `${x} in ${s}`);
  assert.equal(made.fields.project.localGrid.rlOffset, 1000); assert.equal(d.log.name, "SYN, Main"); assert.ok(!d.button(/^Cancel$/), "nothing left to cancel");
  act(() => d.tree.root.findAll((n) => n.type === "select")[0].props.onChange({ target: { value: "H2" } })); assert.ok(d.text().includes("Azimuth10.0°34.3°"), d.text());
  await d.press(/^Done$/); assert.equal(d.log.closed, 1);
});
test("Cancel or Escape while it works stops at the next part, with no file; once the file is being written it cannot be stopped", async () => {
  const d = open(project(), () => assert.fail("no file")); await d.press(/^Save the copy…$/); assert.equal(d.page(), "wait"); assert.ok(d.text().startsWith("Making the mine grid copy"));
  await d.press(/^Cancel$/); await d.until("ask"); assert.deepEqual(d.log.parts, []); assert.equal(d.log.closed, 0);
  const e = open(project(), () => { globalThis.__esc5304(); return { ok: true }; }); await e.press(/^Save the copy…$/); await e.until("done");
  const f = open(project(), () => ({ ok: false, cancelled: true })); await f.press(/^Save the copy…$/); await f.until("ask"); // the Save window was cancelled
});
test("no copy: the tie's own reasons offer the tie; a file that was not written, or is open, only Close; a fault keeps its details behind More", async () => {
  const far = project(); far.project.mineGrid.tie = tieFromOrigin({ lx: 0, ly: 0, wx: X, wy: Y, rotationDeg: 0, scale: 0.3048, epsg: 26917 });
  const d = open(far); assert.equal(d.page(), "no"); assert.ok(d.text().includes("No copy was madeThe mine grid is not in metres. Your project is unchanged."), d.text());
  events.length = 0; await d.press(/^Check the tie$/); assert.equal(d.log.closed, 1); assert.deepEqual(events, ["mine-grid-tie"]);
  const late = async (answer, live = project()) => { const w = open(live, answer); await w.press(/^Save the copy…$/); await w.until("no"); return w; };
  const full = await late(() => ({ ok: false, error: "The disk is full." })); assert.ok(full.text().includes("The disk is full. Your project is unchanged.")); assert.ok(!full.button(/^Check the tie$/));
  const own = await late(() => ({ ok: false, inUse: true, filePath: "C:\\work\\SYN.geostrix.json" })); assert.ok(own.text().includes("SYN.geostrix.json is open in another tab: not saved."), own.text());
  const shut = await late(() => ({ ok: false, error: "Damaged.", savedTo: "C:/work/Copy.geostrix.json" })); assert.ok(shut.text().includes("The copy was saved but did not open")); assert.ok(!shut.text().includes("unchanged"));
  const odd = await late(() => { throw new TypeError("x is undefined"); }); assert.match(odd.text(), /No copy was madeYour project is unchanged\..*x is undefined/); assert.ok(!odd.button(/^Check the tie$/));
});
test("a large project is sampled for the two plans", () => {
  const many = Array.from({ length: 50000 }, (_, i) => ({ x: X + i % 1000, y: Y + (i / 1000 | 0) })), ring = Array.from({ length: 90000 }, (_, i) => [X + 500 + 400 * Math.cos(i / 14323), Y + 400 * Math.sin(i / 14323)]);
  const m = copyMap({ collars: many, mapLayers: [{ features: [{ parts: [ring] }] }] }, projectToMine({ tie }, 26917));
  assert.ok(m.before.dots.split("M").length < 3100 && m.after.shapes[0].split("L").length < 21000); assert.equal(m.before.ring, null); assert.ok(!/NaN/.test(JSON.stringify(m)));
  assert.equal(copyMap({}, (x, y) => [x, y]).at, null);
});
test("the button stands under the tie and asks the app, which holds the window; the pencil opens for Check the tie", () => {
  const read = (f) => readFileSync(path.join(root, "src", f), "utf8"), p = read("components/MineGridPanel.jsx"), a = read("App.jsx");
  assert.match(p, /onClick=\{\(\) => requestModuleAction\("work-on-mine-grid"\)\} disabled=\{!saved\}/); assert.match(p, /useModuleAction\(\["mine-grid-tie"\], \(\) => \{ setOpen\(true\); setEdit\(true\); \}\)/);
  assert.match(a, /useModuleAction\(\["work-on-mine-grid"\], \(\) => setMineCopy\(true\)\)/); assert.match(a, /const MineGridCopyDialog = retryLazy\(/);
});
