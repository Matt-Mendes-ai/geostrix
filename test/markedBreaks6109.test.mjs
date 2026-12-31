// TASKS.csv #6109 — an unconformity marked under a unit that gets no surface of its own (overburden, the unit right under the cover, a youngest unit that starts at the collar, one left out
// of the model) was dropped without a word, and each unit then eroded the older ones. The mark is kept: the top of the first unit below it with a surface is the unconformity, and every
// contact across it lies on it. The real run, up to the request it sends. Made-up holes, 900 m of ground: a flat unconformity at 650 m over A, B and C, whose tops rise east at 1 in 2.
import { mkTemp } from "./helpers/mkTemp.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { desurveyHole } from "../src/lib/desurvey.js";
import { contactSurface, movePointsToUnconformities, placeBreaks, surfacePackages } from "../src/lib/viewer/stackPackages.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-marks6109-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ stdin: { contents: 'export * from "./src/modules/viewer/modellingRuns.js";', resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns } = await import(pathToFileURL(out).href);

const UNC = 650, COLLAR = 900, BOTTOM = 50, topB = (x) => 350 + 0.5 * x, topC = (x) => 150 + 0.5 * x;
const collars = [];
for (let i = 0; i < 11; i++) for (let j = 0; j < 5; j++) collars.push({ hole_id: `H${i}_${j}`, x: 50 + 90 * i, y: 100 + 200 * j, z: COLLAR, azimuth: 0, dip: 90, length: COLLAR - BOTTOM });
const traces = collars.map((c) => { const raw = desurveyHole(c, [{ hole_id: c.hole_id, depth: 0, azimuth: 0, dip: 90 }], "minimumCurvature"); return { hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) }; });
// over: [unit, top] pairs above the unconformity; code: renames a unit in the logs
const logs = (over, code = (u) => u) => collars.flatMap((c) => { const at = [...over], b = Math.min(UNC, topB(c.x)), k = Math.min(UNC, topC(c.x)); if (b < UNC) at.push(["A", UNC]); if (k < b) at.push(["B", b]); at.push(["C", k]);
  return at.map(([u, z], i) => ({ hole_id: c.hole_id, from: COLLAR - z, to: COLLAR - (at[i + 1]?.[1] ?? BOTTOM), value: code(u) })); });
const OVB = [["OVERBURDEN", COLLAR]], COVER = [["OVERBURDEN", COLLAR], ["CAP", 850]], CAP = [["CAP", COLLAR]], FULL = [["TUFF", COLLAR], ["CAP", 850]];
const textOf = (n) => String(n?.text ?? n?.message ?? n);

export async function run(over, units, marks, more = {}, code) {
  let request = null, notices = [];
  const layers = { litho: logs(over, code), alt: [], vein: [], structure: [] };
  const base = { collars, survey: [], assays: [], assayElements: [], layers, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null, tracesRef: { current: traces }, excludedIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature",
    setNotices: (f) => { notices = typeof f === "function" ? f(notices) : f; }, setLastImplicitRequest: (r) => { request ??= typeof r === "function" ? r(null) : r; }, apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), originRef: { current: { x: 0, y: 0, z: 0 } }, trendWarp: () => ({ enabled: false }),
    isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: Object.fromEntries(collars.map((c) => [c.hole_id, true])), orientTypes: [], softIntercepts: [], surfaceOrientationsNear: () => [], searchEllipsoid: { enabled: false }, filterRowsByDomain: (rows) => rows, filterRowsBySearchEllipsoid: (rows) => rows,
    resolveLithoTarget: (k) => (k.startsWith("group:") ? null : k), structureRowsToOrientations: () => [], stackFaults: [], stackFaultOffsets: {}, stackBreaks: marks, stackRelation: "erode", askConfirm: async () => false, askChoice: async () => "asis", ...more };
  base.importStateRef = { current: { layers } };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  try { await createModellingRuns(ctx, { current: {} }).runStackModel(units, { orderAsked: true }); } catch (e) { if (!request) throw e; /* no engine here: the request was already made */ }
  return { request, said: notices.map(textOf), of: Object.fromEntries((request?.surfaces || []).map((s) => [s.meshName, s])) };
}
const packages = (r) => (r.request?.surfaces || []).map((s) => [s.meshName, s.package ?? null]);
const DROPPED = /unconformit(y|ies) marked/;

// every hole crosses the unconformity once: its contact is a point of the unconformity's surface; the older tops keep the holes that reach them under it
function exact(r, first, what) {
  assert.deepEqual(packages(r), [[first, 0], ["B", 1], ["C", 1]], what);
  assert.equal(r.of[first].points.length, 55, `${what}: a contact of each hole on the unconformity`);
  assert.ok(r.of[first].points.every((p) => Math.abs(p.z - UNC) < 1e-6), `${what}: all of them at ${UNC} m`);
  for (const [u, top] of [["B", topB], ["C", topC]]) { const under = collars.filter((c) => top(c.x) < UNC); assert.equal(r.of[u].points.length, under.length, `${what}: ${u}`); assert.ok(r.of[u].points.every((p) => Math.abs(p.z - top(p.x)) < 1e-6 && p.z < UNC), `${what}: ${u}'s own top, never the unconformity`); }
  assert.ok(!r.said.some((s) => DROPPED.test(s)), r.said.join("\n"));
}

test("under overburden, under the unit right below the cover, under a youngest unit that starts at the collar: the mark is kept", async () => {
  exact(await run(OVB, ["OVERBURDEN", "A", "B", "C"], ["OVERBURDEN"]), "A", "overburden");
  exact(await run(COVER, ["CAP", "A", "B", "C"], ["CAP"]), "A", "right under the cover");
  exact(await run(CAP, ["CAP", "A", "B", "C"], ["CAP"]), "A", "starts at the collar");
  exact(await run(CAP, ["CAP", "A", "B", "C"], ["CAP"], { stackRelation: "onlap" }), "A", "a conformable stack");
});

test("under a unit left out of the model: kept, and nothing is said of it", async () => {
  const r = await run(CAP, ["CAP", "A", "B", "C"], ["CAP"], { modellingCodes: { codes: [{ name: "CAP", role: "stratigraphic", leftOut: true }], assign: {}, ties: [] } });
  assert.deepEqual(packages(r).map(([, p]) => p), [0, 1, 1]); assert.ok(!r.said.some((s) => DROPPED.test(s)), r.said.join("\n"));
});

test("a middle unit without a surface: the marks above and under it fall on the next top, and two of them are said to be one", async () => {
  const units = ["CAP", "GONE", "A", "B", "C"];
  for (const marks of [["CAP"], ["GONE"]]) { const r = await run(FULL, units, marks); assert.deepEqual(packages(r), [["CAP", 0], ["A", 0], ["B", 1], ["C", 1]]); assert.ok(!r.said.some((s) => DROPPED.test(s))); }
  const two = await run(FULL, units, ["CAP", "GONE"]); assert.deepEqual(packages(two), [["CAP", 0], ["A", 0], ["B", 1], ["C", 1]]);
  assert.ok(two.said.includes("The unconformities marked under CAP, GONE are one surface here: the top of A."), two.said.join("\n"));
});

// a sill under CAP in every hole: M, right under it, is logged and never has a top of its own
const SILL = [["TUFF", COLLAR], ["CAP", 850], ["DOLERITE DYKE", 700], ["M", 690]];
test("a middle unit logged without a top it can use, marked: the older units right under it take the unconformity, the others keep their own tops", async () => {
  const r = await run(SILL, ["CAP", "M", "A", "B", "C"], ["M"]); assert.deepEqual(packages(r), [["CAP", 0], ["A", 0], ["B", 1], ["C", 1]]);
  assert.equal(r.of.A.points.length, 55); assert.ok(r.of.A.points.every((p) => Math.abs(p.z - UNC) < 1e-6));
  const west = collars.filter((c) => topB(c.x) < UNC); assert.equal(r.of.B.points.length, west.length, "where A lies between M and B, B keeps its top"); assert.ok(r.of.B.points.every((p) => Math.abs(p.z - topB(p.x)) < 1e-6 && p.z < UNC));
  assert.equal(r.of.C.points.length, 55); assert.ok(r.of.C.points.every((p) => Math.abs(p.z - topC(p.x)) < 1e-6), "C never touches M");
  // the mark above M instead: M over B crosses no unconformity, and B keeps that contact
  const over = await run(SILL, ["CAP", "M", "A", "B", "C"], ["CAP"]); assert.equal(over.of.B.points.length, 55); assert.equal(over.of.A.points.length, west.length);
  // unmarked: as it was
  const none = await run(SILL, ["CAP", "M", "A", "B", "C"], []); assert.deepEqual(packages(none).map(([, p]) => p), [null, null, null, null]); assert.equal(none.of.B.points.length, 55);
});

test("no surface under the mark: said, with the unit; right above the last surface: the shorter message it had", async () => {
  const gone = await run(FULL, ["CAP", "A", "B", "GONE"], ["B"]); assert.deepEqual(packages(gone).map(([, p]) => p), [null, null, null]);
  assert.ok(gone.said.includes("The unconformity marked under B was left out: no unit under it has a surface."), gone.said.join("\n"));
  const last = await run(FULL, ["CAP", "A", "B", "GONE"], ["A"]); assert.ok(last.said.some((s) => s.startsWith("The unconformity marked above the last unit (B) was left out: no unit under B has a surface.")), last.said.join("\n"));
  // the unit it goes with came last in the holes' order
  const moved = await run(FULL, ["CAP", "A", "B", "C"], ["C"]); assert.ok(moved.said.includes("The unconformity marked under C was left out: no unit under it has a surface."));
  // one surface under the mark: it is the unconformity, solved on its own: nothing was left out
  const one = await run(CAP, ["CAP", "A"], ["CAP"]); assert.equal(one.request.surfaces.length, 1); assert.ok(!one.said.some((s) => DROPPED.test(s)), one.said.join("\n"));
});

test("two surfaces under the mark are two packages; a second mark lower down keeps its place", async () => {
  const r = await run(CAP, ["CAP", "A", "B"], ["CAP"]); assert.deepEqual(packages(r), [["A", 0], ["B", 1]]);
  const units = ["CAP", "A", "B", "C"], two = await run(CAP, units, ["CAP", "A"]); assert.deepEqual(packages(two), [["A", 0], ["B", 1], ["C", 2]]); assert.ok(!two.said.some((s) => DROPPED.test(s)));
});

test("the rules alone", () => {
  const at = (units, marks, have) => { const of = new Map(have.map((u) => [u, {}])), r = placeBreaks({ units, marks, of, n: have.length }); return { ...r, at: [...r.at] }; };
  assert.deepEqual(at(["O", "A", "B", "C"], ["A"], ["O", "A", "B", "C"]), { at: [1], under: [], same: [], bare: [] }); // as before
  assert.deepEqual(at(["O", "P", "A", "B"], ["O"], ["A", "B"]), { at: [-1], under: [], same: [], bare: [["O", -1], ["P", 0]] }); // P is under the mark: a contact under it crosses none
  assert.deepEqual(at(["O", "A"], ["GONE"], ["O", "A"]).at, []); assert.deepEqual(at(["O", "A"], undefined, ["O", "A"]).at, []); assert.deepEqual(at(["O", "A"], ["O"], []), { at: [], under: [], same: [], bare: [["O", 0], ["A", 0]] });
  assert.deepEqual(at(["O", "M", "P", "A", "B", "C"], ["M", "A"], ["O", "A", "B", "C"]), { at: [0, 1], under: [], same: [], bare: [["M", 0], ["P", 1]] });
  assert.deepEqual(surfacePackages(3, new Set([-1])), [0, 1, 1]); assert.deepEqual(surfacePackages(4, new Set([-1, 1])), [0, 1, 1, 2]);
  assert.equal(contactSurface(-1, 2, new Set([-1])), 0); assert.equal(contactSurface(-1, 2, new Set([-1, 0])), 0, "the youngest one crossed"); assert.equal(contactSurface(0, 2, new Set([-1])), 2);
  const specs = [{ meshName: "A", points: [] }, { meshName: "B", points: [{ hole_id: "H", contactMd: 10 }] }]; assert.deepEqual(movePointsToUnconformities(specs, [{ hole_id: "H", to: 10, value: "O" }], new Set([-1]), [["O", -1]]), [1, 0]); assert.equal(specs[0].points.length, 1);
});
