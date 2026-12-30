// TASKS.csv #6106 (Codex's structural review of v0.2.49) — a fault set to offset "A and the units below it" offset the Cover too when A had no contacts: its key was not among the
// surfaces, and the start fell back to the first one. Now it starts at the next older unit of the stack that has a surface, and says so; with none, or with a unit the stack does not
// hold, the run stops and says why. The real run, up to the request it sends. Made-up units and holes.
import { mkTemp } from "./helpers/mkTemp.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { desurveyHole } from "../src/lib/desurvey.js";
import { faultStart } from "../src/lib/viewer/stackPackages.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-fault6106-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: 'export * from "./src/modules/viewer/modellingRuns.js";', resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns } = await import(pathToFileURL(out).href);

// 25 vertical holes, 200 m deep, 50 m apart; CAP, A, B and C in layers dipping gently east; faults F1 (x = 1100) and F2 (y = 2100), near vertical, picked in the middle holes, so ten holes sit on each side
const collars = [], litho = {}, structure = [];
const TOPS = { CAP: 20, A: 60, B: 100, C: 140 }, BASE = 200;
for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) collars.push({ hole_id: `H${i}${j}`, x: 1000 + 50 * i, y: 2000 + 50 * j, z: 500, azimuth: 0, dip: 90, length: BASE });
const logs = (names, code = (u) => u) => collars.flatMap((c) => { const at = names.map((u) => TOPS[u] + 0.06 * (c.x - 1000)); return [{ hole_id: c.hole_id, from: 0, to: at[0], value: "SOIL" }, ...names.map((u, k) => ({ hole_id: c.hole_id, from: at[k], to: at[k + 1] ?? BASE, value: code(u) }))]; });
for (let k = 0; k < 5; k++) structure.push({ hole_id: `H2${k}`, depth: 100, value: "fault", structure_id: "F1", dip: 88, azimuth: 90 }, { hole_id: `H${k}2`, depth: 110, value: "fault", structure_id: "F2", dip: 88, azimuth: 0 });
const traces = collars.map((c) => { const raw = desurveyHole(c, [{ hole_id: c.hole_id, depth: 0, azimuth: 0, dip: 90 }], "minimumCurvature"); return { hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) }; });
const F1 = "fault|F1", F2 = "fault|F2", textOf = (n) => String(n?.text ?? n?.message ?? n);

// -> { sent: { fault: [what it offsets] } | null (stopped), said }
async function run(units, names, offsets, more = {}, code) {
  let request = null, notices = [];
  const base = { collars, survey: [], assays: [], assayElements: [], layers: { litho: logs(names, code), alt: [], vein: [], structure }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null,
    tracesRef: { current: traces }, excludedIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature", setNotices: (f) => { notices = typeof f === "function" ? f(notices) : f; }, setLastImplicitRequest: (r) => { request ??= typeof r === "function" ? r(null) : r; },
    apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), originRef: { current: { x: 0, y: 0, z: 0 } }, trendWarp: () => ({ enabled: false }), isSameProject: () => true, getProjectToken: () => 1, modelArea: "all",
    visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])), orientTypes: [], softIntercepts: [], surfaceOrientationsNear: () => [], searchEllipsoid: { enabled: false }, filterRowsByDomain: (rows) => rows, filterRowsBySearchEllipsoid: (rows) => rows, resolveLithoTarget: (k) => (k.startsWith("group:") ? null : k), structureRowsToOrientations: (rows) => rows.map((q) => { const c = collars.find((h) => h.hole_id === q.hole_id); return { x: c.x, y: c.y, z: c.z - q.depth, dip: q.dip, azimuth: q.azimuth, polarity: 1 }; }), surfaceStructures: [], generatedSurfaces: [], sections: [], structuralTrends: {}, stackBreaks: [], stackRelation: "erode", stackFaults: Object.keys(offsets), stackFaultOffsets: offsets, ...more };
  base.importStateRef = { current: { layers: base.layers } };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  try { await createModellingRuns(ctx, { current: {} }).runStackModel(units); } catch (e) { if (!request) throw e; /* no engine here: the request was already made */ }
  return { request, sent: request ? Object.fromEntries(request.surfaces.filter((f) => f.fault).map((f) => [f.meshName, f.offsets ?? "all"])) : null, said: notices.map(textOf) };
}
const name = (k) => `fault — ${k}`;

test("the chosen unit has contacts: it and the units below it, no word about it", async () => {
  const r = await run(["CAP", "A", "B", "C"], ["CAP", "A", "B", "C"], { [F1]: { from: "A" } });
  assert.deepEqual(r.sent, { [name("F1")]: ["A", "B", "C"] }); assert.ok(!r.said.some((s) => /has no surface/.test(s)));
});

test("the chosen unit was skipped: from the next older unit with a surface, never the cover, and said", async () => {
  const r = await run(["CAP", "A", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "A" } });
  assert.deepEqual(r.sent, { [name("F1")]: ["B", "C"] }); assert.ok(r.said.includes(`${name("F1")} offsets from B down: A has no surface.`), r.said.join("\n"));
  const two = await run(["CAP", "A", "B", "C"], ["CAP", "C"], { [F1]: { from: "A" } }); assert.deepEqual(two.sent, { [name("F1")]: ["C"] }, "past a second one without");
});

test("a code renamed in the logs, a group deleted: their place in the stack still tells what is older", async () => {
  const renamed = await run(["CAP", "A", "B", "C"], ["CAP", "A", "B", "C"], { [F1]: { from: "A" } }, {}, (u) => (u === "A" ? "A-NEW" : u)); assert.deepEqual(renamed.sent, { [name("F1")]: ["B", "C"] });
  const deleted = await run(["CAP", "group:gone", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "group:gone" } }); assert.deepEqual(deleted.sent, { [name("F1")]: ["B", "C"] });
});

test("a group: as one unit, by its key", async () => {
  const more = { lithoGroups: [{ id: "g1", name: "Lower", codes: ["B", "C"] }], resolveLithoTarget: (k) => (k === "group:g1" ? { id: "g1", name: "Lower", codes: ["B", "C"] } : k) };
  const r = await run(["CAP", "A", "group:g1"], ["CAP", "A", "B", "C"], { [F1]: { from: "group:g1" } }, more); assert.deepEqual(r.sent, { [name("F1")]: ["Lower"] });
  const s = await run(["CAP", "A", "group:g1"], ["CAP", "B", "C"], { [F1]: { from: "A" } }, more); assert.deepEqual(s.sent, { [name("F1")]: ["Lower"] });
});

test("nothing older has a surface: the run stops and says why; the same for a unit that is not in the stack", async () => {
  const none = await run(["CAP", "A", "B", "C"], ["CAP", "A"], { [F1]: { from: "B" } });
  assert.equal(none.request, null); assert.ok(none.said.includes(`${name("F1")}: no surface from B down. Choose another unit.`), none.said.join("\n"));
  const gone = await run(["CAP", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "A" } });
  assert.equal(gone.request, null); assert.ok(gone.said.includes(`${name("F1")}: A is not in this stack. Choose another unit.`), gone.said.join("\n"));
});

test("a package boundary: the unit it moves to must start a package, or the run stops, as for one chosen there", async () => {
  // an unconformity under CAP: the top of the unit under it belongs to CAP's package
  const ok = await run(["CAP", "A", "B", "C"], ["CAP", "A", "C"], { [F1]: { from: "B" } }, { stackBreaks: ["CAP"], stackRelation: "onlap" });
  assert.deepEqual(ok.sent, { [name("F1")]: ["C"] });
  const shared = await run(["CAP", "A", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "A" } }, { stackBreaks: ["CAP"], stackRelation: "onlap" });
  assert.equal(shared.request, null); assert.ok(shared.said.some((s) => /B shares a package with CAP/.test(s)), shared.said.join("\n"));
});

test("two faults: each its own start, and a later fault it also displaces stays in the list", async () => {
  const r = await run(["CAP", "A", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "A", faults: [F2] }, [F2]: { from: "C" } });
  assert.deepEqual(r.sent, { [name("F1")]: ["B", "C", name("F2")], [name("F2")]: ["C"] });
  const every = await run(["CAP", "A", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "", faults: [F2] }, [F2]: {} });
  assert.deepEqual(every.sent, { [name("F1")]: ["CAP", "B", "C", name("F2")], [name("F2")]: "all" }, "every unit, when that is what was chosen");
});

test("a conformable stack without an unconformity is one field: offset whole, whatever an old choice says", async () => {
  const r = await run(["CAP", "A", "B", "C"], ["CAP", "B", "C"], { [F1]: { from: "A" } }, { stackRelation: "onlap" });
  assert.deepEqual(r.sent, { [name("F1")]: ["CAP", "B", "C"] }); assert.ok(!r.said.some((s) => /has no surface\.$/.test(s)));
});

test("faultStart: every order of what is skipped, never a unit above the chosen one", () => {
  const units = ["CAP", "A", "B", "C", "D"];
  for (let bits = 1; bits < 32; bits++) for (let k = 1; k < 5; k++) {
    const specs = units.filter((_, i) => bits & (1 << i)).map((meshName) => ({ meshName })), of = new Map(specs.map((s) => [s.meshName, s])), r = faultStart({ units, of, specs, from: units[k], relation: "erode" });
    const want = units.slice(k).filter((u) => of.has(u));
    if (!want.length) assert.equal(r.none, true); else assert.deepEqual([specs.slice(r.from).map((s) => s.meshName), r.to], [want, of.has(units[k]) ? undefined : want[0]]);
  }
});
