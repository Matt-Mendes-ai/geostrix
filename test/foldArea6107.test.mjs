// TASKS.csv #6107 (Codex's structural review of v0.2.49) — 'Folded layers' was read from the whole project's bedding: six west-dipping picks in holes of another target made a stack that
// repeats down its own holes a fold. Now only the bedding of the holes that log the stack and the outcrop beds in their model box count (lib/foldedLayers.js stackBedding), and the fold
// trend's axis (#5251) reads the same planes. Two folds like those of the studies behind #5244 and #5271, drilled here on made-up equations, must still be recognized. Synthetic only.
import { mkTemp } from "./helpers/mkTemp.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { desurveyHole } from "../src/lib/desurvey.js";
import { stackBedding, foldedLayers } from "../src/lib/foldedLayers.js";
import { foldAxis } from "../src/lib/foldTrend.js";
import { stackRepeats } from "../src/lib/stackOrderFromHoles.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-fold6107-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: 'export * from "./src/modules/viewer/modellingRuns.js";', resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns } = await import(pathToFileURL(out).href);

const UNITS = ["U1", "U2", "U3", "U4", "U5"], D = Math.PI / 180;
// a cylindrical fold: level(x, y, z) is the height above the pile's base before folding. amp, wave: the fold; lean: how far its axial plane leans; plunge along north
const fold = ({ amp, wave, lean, plunge = 5 }) => (x, y, z) => { const h = z + y * Math.tan(plunge * D); return h - amp * Math.sin((2 * Math.PI * (x - lean * h)) / wave); };
function drill(level, holes, { thick = 40, beds = 3, id = "DH" } = {}) {
  const collars = [], litho = [], structure = [], traces = [];
  const unitAt = (l) => UNITS[Math.min(4, Math.max(0, Math.floor((80 - l) / thick)))];
  const bedAt = (p) => { const e = 0.01, n = [0, 1, 2].map((k) => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return (level(...a) - level(...b)) / (2 * e); }), len = Math.hypot(...n), over = n[2] < 0, u = n.map((v) => (over ? -v : v) / len); return { dip: Math.acos(Math.min(1, u[2])) / D, azimuth: ((Math.atan2(u[0], u[1]) / D) + 360) % 360, overturned: over }; };
  holes.forEach(([x, y, azimuth, dip, length], i) => {
    const c = { hole_id: `${id}-${String(i + 1).padStart(3, "0")}`, x, y, z: 150, azimuth, dip, length }, raw = desurveyHole(c, [{ hole_id: c.hole_id, depth: 0, azimuth, dip }], "minimumCurvature");
    const at = (d) => [x + d * Math.cos(dip * D) * Math.sin(azimuth * D), y + d * Math.cos(dip * D) * Math.cos(azimuth * D), 150 - d * Math.sin(dip * D)];
    collars.push(c); traces.push({ hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })) });
    let from = 0, u = unitAt(level(...at(0)));
    for (let d = 1; d <= length; d++) { const v = d === length ? null : unitAt(level(...at(d))); if (v !== u) { litho.push({ hole_id: c.hole_id, from, to: d, value: u }); from = d; u = v; } }
    for (let k = 1; k <= beds; k++) { const d = (length * k) / (beds + 1); structure.push({ hole_id: c.hole_id, depth: d, value: "BED", ...bedAt(at(d)) }); }
  });
  return { collars, litho, structure, traces, bedAt };
}
// #5239's shape: a tight fold with an overturned limb, 18 holes, some angled across it. #5266's: an open fold drilled mostly vertical, 24 holes, few of which repeat a unit
const tight = drill(fold({ amp: 90, wave: 420, lean: 0.7 }), Array.from({ length: 18 }, (_, i) => [80 * (i % 6), 120 * Math.floor(i / 6), i % 3 ? 90 : 270, i % 3 ? 60 : 88, 260]));
const open = drill(fold({ amp: 70, wave: 500, lean: 0 }), Array.from({ length: 24 }, (_, i) => [80 * (i % 8), 120 * Math.floor(i / 8), 90, i % 6 === 2 ? 45 : 89, 240]));
const kOf = new Map(UNITS.map((u, k) => [u, k]));

async function said(data, { outcrop = [], more = {} } = {}) {
  let notices = [], request = null;
  const layers = { litho: data.litho, alt: [], vein: [], structure: data.structure };
  const base = { collars: data.collars, survey: [], assays: [], assayElements: [], layers, importStateRef: { current: { layers } }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null, tracesRef: { current: data.traces }, excludedIntercepts: [], softIntercepts: [],
    interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature", setNotices: (f) => { notices = typeof f === "function" ? f(notices) : f; }, setLastImplicitRequest: (r) => { request ??= typeof r === "function" ? r(null) : r; }, apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }),
    originRef: { current: { x: 0, y: 0, z: 0 } }, trendWarp: () => ({ enabled: false }), isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: Object.fromEntries(data.collars.map((c) => [c.hole_id, true])), orientTypes: ["BED"], generatedSurfaces: [], sections: [], structuralTrends: {},
    surfaceStructures: [{ rows: outcrop }], surfaceOrientationsNear: () => [], searchEllipsoid: { enabled: false }, filterRowsByDomain: (rows) => rows, filterRowsBySearchEllipsoid: (rows) => rows, resolveLithoTarget: (k) => k, structureRowsToOrientations: (rows) => rows.map((q) => ({ x: 0, y: 0, z: 0, dip: q.dip, azimuth: q.azimuth })),
    askChoice: async () => "asis", stackBreaks: [], stackRelation: "onlap", stackFaults: [], stackFaultOffsets: {}, ...more };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  try { await createModellingRuns(ctx, { current: {} }).runStackModel(more.units || UNITS, { orderAsked: true }); } catch (e) { if (!request) throw e; /* no engine here: the run got as far as its request */ }
  return notices.map((n) => String(n?.text ?? n?.message ?? n));
}
const folded = (list) => list.filter((s) => s.startsWith("Folded layers:"));
const join = (a, b) => ({ collars: [...a.collars, ...b.collars], litho: [...a.litho, ...b.litho], structure: [...a.structure, ...b.structure], traces: [...a.traces, ...b.traces] });

// Codex's case: six holes log A-B-A with their beds dipping 40 east; six west-dipping beds are in holes of another target, 3 km away, that log neither
const plain = (id, x0, codes, azimuth) => { const holes = Array.from({ length: 6 }, (_, i) => ({ hole_id: `${id}${i}`, x: x0 + 60 * i, y: 60 * (i % 2), z: 150, azimuth: 0, dip: 90, length: 90 }));
  return { collars: holes, litho: holes.flatMap((c) => codes.map((value, k) => ({ hole_id: c.hole_id, from: 30 * k, to: 30 * (k + 1), value }))), structure: holes.map((c) => ({ hole_id: c.hole_id, depth: 45, value: "BED", dip: 40, azimuth })), traces: holes.map((c) => ({ hole_id: c.hole_id, pts: [0, 45, 90].map((md) => ({ md, x: c.x, y: 150 - md, z: -c.y })) })) }; };
const local = plain("H", 0, ["A", "B", "A"], 90), other = plain("Q", 3000, ["X", "Y", "X"], 270), AB = { more: { units: ["A", "B"] } };

test("bedding in the holes of another target does not make a fold of this stack; the same beds in its own holes do", async () => {
  assert.deepEqual(folded(await said(local, AB)), []); assert.deepEqual(folded(await said(join(local, other), AB)), []);
  const own = { ...local, structure: [...local.structure, ...local.structure.map((s) => ({ ...s, depth: 70, azimuth: 270 }))] };
  assert.match(folded(await said(own, AB))[0], /units repeat down 6 of 6 holes and bedding dips both ways/);
});

test("outcrop beds count inside the model box of the stack's holes, not beyond it, and the run says how many did", async () => {
  const beds = (x) => Array.from({ length: 6 }, (_, i) => ({ cls: "bedding", x: x + 10 * i, y: 20, z: 160, dip: 45, dipDir: 268 }));
  const near = await said(local, { ...AB, outcrop: beds(100) }), far = await said(local, { ...AB, outcrop: [...beds(3000), ...beds(100).slice(0, 1)] });
  assert.equal(folded(near).length, 1); assert.deepEqual(folded(far), []);
  const line = (n, all) => `${n} of ${all} outcrop bedding measurement(s), those near the stack's holes, helped find folds and their axis; none are in the surfaces.`;
  assert.ok(near.includes(line(6, 6)), near.join("\n")); assert.ok(far.includes(line(1, 7)), far.join("\n"));
});

test("the studies' two folds are still recognized, with the same axis as from all their bedding, whatever another target's holes say", async () => {
  for (const [name, data, by] of [["tight and overturned", tight, /units repeat down \d+ of 18 holes/], ["open, drilled vertical", open, /bedding dips both ways about one fold axis/]]) {
    const remote = plain("Q", 5000, ["X", "Y", "X"], 90); remote.structure = Array.from({ length: 400 }, (_, i) => ({ ...remote.structure[i % 6] }));
    const all = data.structure.map((s) => ({ dip: s.dip, dipDir: s.azimuth, overturned: s.overturned })), reps = stackRepeats(data.litho, kOf, 5), axis = foldAxis(all);
    assert.match(folded(await said(data))[0] || "", by, name); assert.match(folded(await said(join(data, remote)))[0] || "", by, `${name}, with 400 beds of another target`);
    const bed = stackBedding({ rows: join(data, remote).litho, kOf, picks: join(data, remote).structure, outcrop: [], planOf: () => null });
    assert.equal(bed.planes.length, all.length, name); assert.deepEqual(foldAxis(bed.planes), axis); assert.ok(axis && axis.plunge > 2 && axis.plunge < 8, `${name}: ${JSON.stringify(axis)}`); assert.equal(foldedLayers(reps, bed.planes).by, foldedLayers(reps, all).by);
  }
});

test("a hole counts with two of the stack's units, at any depth; a domain limits rows and picks alike", async () => {
  const rows = [{ hole_id: "1", from: 0, to: 10, value: "A" }, { hole_id: "1", from: 10, to: 20, value: "B" }, { hole_id: "2", from: 0, to: 10, value: "A" }, { hole_id: "2", from: 10, to: 20, value: "X" }, { hole_id: "3", from: 5, to: 5, value: "B" }, { hole_id: "3", from: 5, to: 9, value: "A" }];
  const picks = ["1", "2", "3"].map((hole_id) => ({ hole_id, depth: 900, dip: 30, azimuth: 10 }));
  assert.equal(stackBedding({ rows, kOf: new Map([["A", 0], ["B", 1]]), picks, outcrop: null, planOf: () => null }).planes.length, 1);
  const west = { ...local, structure: [...local.structure, ...local.structure.map((s) => ({ ...s, depth: 70, azimuth: 270 }))] };
  assert.equal(folded(await said(west, { more: { ...AB.more, domains: [{ id: "d" }], modelDomainId: "d", filterRowsByDomain: (list, _t, depth) => list.filter((r) => depth(r) < 60) } })).length, 0, "the west-dipping beds and the lower repeats lie outside the domain");
});
