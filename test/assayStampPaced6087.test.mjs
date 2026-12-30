// TASKS.csv #6087 — the "assays changed" check hashed the whole assay table in one task: 0.5 to 1 s at 222,000 assays of 20 elements, and the window answered nothing. Now once per table, in slices, with the same
// stamp; until it is known nothing says or implies that a model is up to date, and a run keeps the stamp of the assays it read. SYNTHETIC rows.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { pacedStamp } from "../src/lib/pacedStamp.js";
import { assayStamp, assayStamps } from "../src/lib/assayStamp.js";
import { reportModels } from "../src/lib/projectReportModels.js";
import { stampMatters } from "../src/lib/plannedOrigin.js";
import { list_drill_programs, get_drill_program } from "../src/lib/drillPlanner/mcpPlanner.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), req = createRequire(path.join(root, "package.json")), React = req("react"), TR = req("react-test-renderer"), { build } = req("esbuild");
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
globalThis.window ??= globalThis; globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};
const cache = path.join(root, "node_modules", ".cache"); fs.mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-stamp6087-")), out = path.join(dir, "b.mjs");
const plug = { name: "store", setup(b) {
  b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (x) => ({ path: x.kind === "require-call" ? x.path : pathToFileURL(req.resolve(x.path)).href, external: true }));
  b.onLoad({ filter: /[\\/]lib[\\/]store\.jsx$/ }, () => ({ contents: "export const useStore = () => globalThis.__s6087;" }));
} };
fs.writeFileSync(out, (await build({ stdin: { resolveDir: root, loader: "js", contents: 'export { default as Badge } from "./src/components/AssayStaleBadge.jsx"; export { default as Why } from "./src/components/PlannedHoleWhy.jsx"; export { assayStamp as stampOf } from "./src/lib/assayStamp.js";' },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".js": "jsx", ".css": "empty", ".svg": "text", ".png": "dataurl" }, logLevel: "error", define: { "import.meta.env": "{}" }, plugins: [plug],
  banner: { js: `import { createRequire } from "node:module"; const require = createRequire(${JSON.stringify(pathToFileURL(path.join(root, "package.json")).href)});` } })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href);

const E = "Au Ag Cu Pb Zn As Sb Mo Fe S Ca Mg K Na Al Ti Mn Ba Bi Cd".split(" ");
const table = (n, seed = 7) => { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, (_, i) => { const values = {}; for (const e of i % 2 ? E : [...E].reverse()) if (r() > 0.1) values[e] = +(r() * 100).toFixed(3); return { hole_id: `SYN-${(i / 40) | 0}`, from: i % 40, to: (i % 40) + 1, values, ...(i % 9 ? {} : { qualifiers: { Au: "<" } }) }; }); };
const edited = (rows, k = 0, Au = 123.456) => rows.map((r, i) => (i === k ? { ...r, values: { ...r.values, Au } } : r));
// the function as it was before #6087: a project saved with its stamps has to keep its answer
const mix = (h, s) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= 0x1f; return Math.imul(h, 0x01000193); };
const before = (rows) => { let h = 0x811c9dc5, n = 0; for (const r of rows || []) { if (!r) continue; h = mix(h, String(r.hole_id ?? "")); h = mix(h, String(r.from ?? "")); h = mix(h, String(r.to ?? "")); const v = r.values || {};
  for (const k of Object.keys(v).sort()) { h = mix(h, k); h = mix(h, String(v[k] ?? "")); const q = r.qualifiers?.[k]; if (q) h = mix(h, q); } n++; } return `${n}:${(h >>> 0).toString(16).padStart(8, "0")}`; };
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test("the same stamp as before, at once or in slices: odd rows, an edit, an undo, a reimport", async () => {
  const odd = [null, {}, { hole_id: 0, from: "0", to: null, values: { Zn: null, Au: 0, ag: "x" }, qualifiers: { Au: ">" } }, undefined, { hole_id: "H", from: -0, to: 1e-7, values: { "é": NaN } }];
  const a = table(5000), b = edited(a);
  for (const rows of [undefined, null, [], odd, table(63), table(64), table(65), a, b]) {
    const want = before(rows), other = rows && [...rows];
    assert.equal(assayStamp(rows), want); assert.equal(await assayStamps.whole(other), want);
  }
  assert.notEqual(assayStamp(b), assayStamp(a)); assert.equal(assayStamps.soon(a), before(a), "undo gives the earlier table back: known at once");
  assert.equal(await assayStamps.whole(structuredClone(a)), before(a), "the same file imported again");
});

// a hand-driven one: every step costs 1 ms, and a pause lasts until it is let go
const driven = () => { let t = 0, steps = 0, go = []; const s = pacedStamp(function* (rows) { for (const r of rows) { t++; steps++; if (r === "bad") throw new Error("bad row"); yield; } return `n${rows.length}`; }, { first: 5, clock: () => t, pause: () => () => new Promise((r) => go.push(r)) });
  return { ...s, steps: () => steps, letGo: async () => { const g = go; go = []; for (const f of g) f(); await tick(5); } }; };
test("once per table: a small one in the first slice, a big one by one worker for every reader", async () => {
  const s = driven(), small = [1, 2, 3], big = Array(20).fill(1);
  assert.equal(s.soon(small), "n3"); assert.equal(s.soon(small), "n3"); assert.equal(s.steps(), 3);
  assert.equal(s.soon(big), null); const first = s.steps(); assert.equal(s.soon(big), null); assert.equal(s.steps(), first, "a row of badges does not each work a slice");
  let done = 0; for (let i = 0; i < 30; i++) s.watch(big, () => done++);
  for (let i = 0; i < 25; i++) await s.letGo();
  assert.equal(done, 30); assert.equal(s.soon(big), "n20"); assert.equal(s.steps(), 3 + 20, "each row read once");
});
test("a table nobody watches any more stops; coming back to it goes on where it was; its late answer reaches nobody", async () => {
  const s = driven(), a = Array(40).fill(1), b = Array(30).fill(1); let late = 0;
  s.soon(a); const stop = s.watch(a, () => late++); await tick(5); await s.letGo(); stop(); await s.letGo();
  const at = s.steps(); for (let i = 0; i < 5; i++) await s.letGo(); assert.equal(s.steps(), at, "stopped"); assert.equal(late, 0);
  s.soon(b); let ok = 0; s.watch(b, () => ok++); for (let i = 0; i < 35; i++) await s.letGo(); assert.deepEqual([ok, late, s.soon(b), s.soon(a)], [1, 0, "n30", null]);
  s.watch(a, () => ok++); for (let i = 0; i < 45; i++) await s.letGo(); assert.deepEqual([ok, s.soon(a), s.steps()], [2, "n40", 70]);
});
test("a run gets the stamp of the table it asked for, also when that is replaced; asked at once in between, it is finished; an error is never an answer", async () => {
  const s = driven(), a = Array(20).fill(1), p = s.whole(a); await tick(5); await s.letGo();
  assert.equal(s.now(a), "n20"); assert.equal(await p, "n20"); await s.letGo(); assert.equal(s.steps(), 20);
  const bad = [...Array(9).fill(1), "bad"], q = s.whole(bad); for (let i = 0; i < 12; i++) await s.letGo();
  await assert.rejects(q, /bad row/); assert.throws(() => s.now(bad), /bad row/); assert.throws(() => s.now(bad), /bad row/);
});
test("the window answers in between: no piece of a 60,000-row table's work is a long task", async () => {
  const rows = table(60000), want = before(rows); let last = performance.now(), longest = 0, on = true;
  (async () => { while (on) { await new Promise((r) => setImmediate(r)); const t = performance.now(); longest = Math.max(longest, t - last); last = t; } })();
  await tick(5); longest = 0; const t0 = performance.now(), got = await assayStamps.whole(rows), all = performance.now() - t0; on = false;
  assert.equal(got, want); assert.ok(longest < Math.max(60, all / 3), `longest ${longest.toFixed(0)} ms of ${all.toFixed(0)}`);
});

// the badge and the planned hole's origin over a store whose pauses are let go by hand
const words = (n) => (typeof n === "string" ? n : (n?.children || []).map(words).join(" "));
const held = async (f) => { const real = globalThis.MessageChannel, go = []; globalThis.MessageChannel = class { constructor() { const m = this; this.port1 = { close() {}, onmessage: null }; this.port2 = { postMessage: () => go.push(() => m.port1.onmessage?.()) }; } };
  try { return await f(async () => { for (let i = 0; i < 400; i++) { const g = go.splice(0); if (!g.length) return; for (const h of g) h(); await new Promise((r) => setImmediate(r)); } }); } finally { globalThis.MessageChannel = real; } };
const act = (f) => TR.act(f);
test("the badge: nothing for a short wait, then 'Checking assays', then the answer; an edit, an undo and another project while it runs", () => held(async (letGo) => {
  const a = table(30000), b = edited(a), old = L.stampOf([...a]), el = (n = 0) => React.createElement(L.Badge, { params: { assayStamp: old }, n });
  globalThis.__s6087 = { assays: a }; let r; await act(async () => { r = TR.create(el()); });
  assert.equal(words(r.toJSON()), "", "no flicker"); await act(async () => { await tick(300); }); assert.match(words(r.toJSON()), /Checking assays/, "never blank while it is not known");
  globalThis.__s6087 = { assays: b }; await act(async () => { r.update(el(1)); }); assert.match(words(r.toJSON()), /Checking assays/, "the edit: not the answer of the table before");
  await act(letGo); assert.match(words(r.toJSON()), /assays changed/);
  globalThis.__s6087 = { assays: a }; await act(async () => { r.update(el(2)); }); await act(letGo); assert.equal(words(r.toJSON() || ""), "", "undone: the model is up to date");
  globalThis.__s6087 = { assays: table(30000, 9) }; await act(async () => { r.update(el(3)); }); await act(async () => { await tick(300); }); assert.match(words(r.toJSON()), /Checking assays/, "another project");
  await act(async () => { r.unmount(); }); await letGo();
  globalThis.__s6087 = { assays: table(20) }; await act(async () => { r = TR.create(el()); }); assert.match(words(r.toJSON()), /assays changed/, "a small table: at once"); await act(async () => { r.unmount(); });
  await act(async () => { r = TR.create(React.createElement(L.Badge, { params: {} })); }); assert.equal(r.toJSON(), null, "made before stamps: unknown, nothing is worked out"); await act(async () => { r.unmount(); });
}));
test("a planned hole's origin says it is checking only where the answer matters", () => held(async (letGo) => {
  const a = table(30000), model = { id: "s1", name: "Au shell", params: { assayStamp: L.stampOf(edited(a)), generatedAt: "2026-01-01T00:00:00Z" } }, hole = { id: "p", name: "P", x: 0, y: 0, z: 0, azimuth: 0, dip: -60, length: 50, origin: { kind: "undrilled", modelId: "s1", name: "Au shell", cutoff: 1, number: 1, count: 2, date: "2026-01-02T00:00:00Z", modelDate: "2026-01-01T00:00:00Z" } };
  const show = async (h) => { let r; await act(async () => { r = TR.create(React.createElement(L.Why, { hole: h, onReason() {} })); }); await act(async () => { await tick(300); }); return r; };
  globalThis.__s6087 = { assays: a, project: {}, generatedSurfaces: [model], voxelModels: [], plannedHoles: [hole] };
  const r = await show(hole), plain = await show({ ...hole, origin: { kind: "hand" } });
  assert.match(words(r.toJSON()[0]), /Checking assays/); assert.doesNotMatch(words(plain.toJSON()[0]), /Checking/);
  await act(letGo); assert.match(words(r.toJSON()[0]), /Assays changed since\./); assert.doesNotMatch(words(r.toJSON()[0]), /Checking/);
  await act(async () => { r.unmount(); plain.unmount(); });
}));

test("the report: a model whose stamp waits is neither 'current' nor changed", () => {
  const m = (assayStamp) => ({ id: "v", name: "Au", source: "estimate-idw2", params: { tool: "Grade estimation", element: "Au", unit: "ppm", ...(assayStamp ? { assayStamp } : {}) } });
  const stale = (s, stamp) => reportModels({ voxelModels: [m(s)], stamp }).models[0].stale;
  assert.deepEqual([stale("9:a", null), stale("9:a", "9:a"), stale("9:a", "9:b"), stale(null, null)], [null, false, true, false]);
  assert.equal(stampMatters({}, { kind: "hand" }, []), false);
  const modal = fs.readFileSync(path.join(root, "src/components/ProjectReportModal.jsx"), "utf8"); assert.match(modal, /disabled: empty \|\| unsure/); assert.match(modal, /onClick: addToLayout, disabled: unsure/);
  assert.match(fs.readFileSync(path.join(root, "src/lib/projectReportText.js"), "utf8"), /m\.stale == null \? ""/);
});
test("an AI app's reads of the drill programs wait for it, and hold nothing up", async () => {
  const a = table(20000), prog = (stamp) => ({ id: "g", date: "2026-01-01", element: "Au", unit: "ppm", rule: "x", versions: [{ n: 1, stamp, holes: [] }] }), snap = (stamp) => ({ assays: a, collars: [{ hole_id: "SYN-0" }], plannedHoles: [], project: { drillPrograms: [prog(stamp)] } });
  const own = `${before(a)}|1`;
  assert.equal((await list_drill_programs(snap(own))).programs[0].new_data_since, false); assert.equal((await list_drill_programs(snap("9:x|1"))).programs[0].new_data_since, true);
  assert.equal((await get_drill_program(snap(own), { program_id: "g" })).new_data_since, false); await assert.rejects(get_drill_program(snap(own), { program_id: "no" }), /No program/);
  assert.deepEqual((await list_drill_programs({ assays: a, collars: [], project: {} })).programs, []);
});
test("the runs ask for the stamp of the assays they read as they start, and nothing on screen works it out in one go", () => {
  const read = (f) => fs.readFileSync(path.join(root, "src", f), "utf8");
  assert.match(read("modules/viewer/modellingRuns.js"), /const stamped = numSrc \? null : assayStamps\.whole\(assays\);/); assert.match(read("components/GradeEstimationModal.jsx"), /const stamped = sourceData \? null : assayStamps\.whole\(assaysProp\);/);
  const d = read("components/DrillProgramSection.jsx"); assert.match(d, /const stamped = assayStamps\.whole\(rowsOf\(assays\)\);/); assert.match(d, /stamp: result\.stamp/); assert.match(d, /stampNow != null && v\.stamp !== stampNow/);
  const bad = []; for (const f of fs.readdirSync(path.join(root, "src"), { recursive: true })) if (/\.jsx?$/.test(f) && !/assayStamp\.js$/.test(f) && /\bassayStamp\(/.test(read(f))) bad.push(f); assert.deepEqual(bad, []);
});
