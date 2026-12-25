// TASKS.csv #5590 (Matt, 2026-12-24) — halos and closed bodies stop three quarters of the hole spacing from a logged sample inside the unit,
// unless switched off: the clip itself, the thin-sheet test behind the Veins / dykes line, and the real run (modules/viewer/modellingRuns.js,
// what the Build buttons, the guided card and the AI tool call) with the switch on and off. Synthetic data only (made-up hole ids).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { clipToReach, thinSheet, farFromSamples, REACH_SPACINGS } from "../src/lib/haloSupport.js";
import { desurveyHole } from "../src/lib/desurvey.js";
import { provenanceLines } from "../src/lib/meshExport.js";
import { paramRows } from "../src/lib/paramRows.js";
import { alterationResult } from "../src/lib/paneSteps.js";

test("clipToReach puts every node farther than the reach from all inside samples outside, and nothing else", () => {
  const values = Float64Array.from({ length: 11 }, () => 1); // 11 nodes 10 m apart along x
  values[10] = 0.2; // outside already: not counted
  const r = clipToReach(values, 11, 1, 1, { x: 0, y: 0, z: 0 }, { dx: 10, dy: 10, dz: 10 }, 0.5, [{ x: 0, y: 0, z: 0 }], 30);
  assert.deepEqual([...r.values], [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0.2]);
  assert.equal(r.cut, 6);
  assert.equal(values[4], 1, "the grid given is not changed");
  assert.equal(farFromSamples(r.values, 11, 1, 1, { x: 0, y: 0, z: 0 }, { x: 10, y: 10, z: 10 }, 0.5, [{ x: 0, y: 0, z: 0 }], 30).far, 0);
  assert.equal(REACH_SPACINGS, 0.75);
});

test("thinSheet: one thin run a hole, near one plane, in under half of the logged holes", () => {
  const runs = [1, 2, 3, 4].map((i) => ({ hole_id: `SYN-${i}`, from: 40, to: 52 }));
  assert.equal(thinSheet(runs, 50, 2, 12), true);
  assert.equal(thinSheet(runs, 50, 2, 8), false, "cut by half of the logged holes: a bed, not a lens");
  assert.equal(thinSheet(runs, 15, 2, 12), false, "thicker than 0.7 of the spacing");
  assert.equal(thinSheet(runs, 50, 20, 12), false, "the runs do not lie near one plane");
  assert.equal(thinSheet(runs, 50, NaN, 12), false);
  assert.equal(thinSheet(runs.map((r) => ({ ...r, from: 0, to: 12 })), 50, 2, 12), false, "from the top of the hole: cover");
  assert.equal(thinSheet(runs.flatMap((r) => [r, { ...r, from: 70, to: 80 }]), 50, 2, 12), false, "logged twice down each hole: a set, not one lens");
  assert.equal(thinSheet(runs.slice(0, 2), 50, 2, 12), false, "two holes are too few for the vein tool");
});

// ---- the app's run ----
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
fs.mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = fs.mkdtempSync(path.join(root, "node_modules", ".cache", "gs-reach5590-")), out = path.join(dir, "runs.mjs");
process.on("exit", () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
fs.writeFileSync(out, buildSync({ entryPoints: [path.join(root, "src/modules/viewer/modellingRuns.js")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty" }, logLevel: "error" }).outputFiles[0].text);
const { createModellingRuns } = await import(pathToFileURL(out).href);

// 16 vertical holes 100 m apart, 120 m deep. SER (and the rock code SKN) from 40 m to the end of hole in the four central holes: nothing is
// drilled below, so the search alone carries the body down as far as it reaches. QZ: 6 m at 60 m in three holes off one line (a thin flat sheet).
const collars = [], survey = [], alt = [], litho = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
  const id = `SYN-${i}${j}`, mid = (i === 1 || i === 2) && (j === 1 || j === 2), thin = (i === 3 && j < 2) || (i === 0 && j === 0);
  collars.push({ hole_id: id, x: 1000 + i * 100, y: 2000 + j * 100, z: 500, azimuth: 0, dip: 90, length: 120 });
  survey.push({ hole_id: id, depth: 0, azimuth: 0, dip: 90 }, { hole_id: id, depth: 120, azimuth: 0, dip: 90 });
  alt.push({ hole_id: id, from: 0, to: 40, value: "CHL" }, { hole_id: id, from: 40, to: 120, value: mid ? "SER" : "CHL" });
  if (mid) litho.push({ hole_id: id, from: 0, to: 40, value: "AND" }, { hole_id: id, from: 40, to: 120, value: "SKN" });
  else if (thin) litho.push({ hole_id: id, from: 0, to: 60, value: "AND" }, { hole_id: id, from: 60, to: 66, value: "QZ" }, { hole_id: id, from: 66, to: 120, value: "AND" });
  else litho.push({ hole_id: id, from: 0, to: 120, value: "AND" });
}
const traces = collars.map((c) => {
  const raw = desurveyHole(c, survey.filter((s) => s.hole_id === c.hole_id), "minimumCurvature");
  return { hole_id: c.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x, y: p.z, z: -p.y })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (n) => String(n.text || n.message || n);
async function build(target, { limit = true, opts = {}, source = null, search = 250, cell = 15, data = {} } = {}) {
  const got = { notices: [], surfaces: [], meshes: [] };
  const base = {
    collars, survey, assays: [], assayElements: [], layers: { litho, alt, vein: [] }, customLayers: [], explicitSurfaces: [], domains: [], lithoGroups: [], modellingCodes: null,
    tracesRef: { current: traces }, excludedIntercepts: [], interceptInActiveSet: () => true, fitBox: () => {}, desurveyMethod: "minimumCurvature", askConfirm: async () => true,
    setNotices: (f) => { got.notices = typeof f === "function" ? f(got.notices) : f; },
    setImplicitSurfaces: (f) => { got.surfaces = typeof f === "function" ? f(got.surfaces) : f; },
    implicitGroupRef: { current: { add: (m) => { got.meshes.push(m); }, remove: () => {}, children: [] } }, implicitMeshesRef: { current: [] },
    apiToScene: (v) => ({ x: v[0], y: v[2], z: -v[1] }), sceneToApi: (p) => ({ x: p.x, y: -p.z, z: p.y }), originRef: { current: { x: 1150, y: 2150, z: 0 } },
    trendWarp: () => ({ enabled: false }), isSameProject: () => true, getProjectToken: () => 1, modelArea: "all", visibleHoles: {}, clipToTopo: true,
    alterationCellSize: cell, alterationSearchRadius: search, alterationReachLimit: limit, ...data,
  };
  const ctx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === "string" && /^set[A-Z]/.test(k) ? () => {} : typeof k === "string" && /Ref$/.test(k) ? { current: null } : undefined), has: () => true });
  createModellingRuns(ctx, { current: {} }).runAlterationModel(target, opts, source);
  for (let i = 0; i < 300 && !got.surfaces.length && !got.notices.some((n) => /failed/i.test(text(n))); i++) await wait(100);
  await wait(100);
  assert.equal(got.surfaces.length, 1, got.notices.map(text).join(" | "));
  const p = got.meshes[0].geometry.attributes.position.array;
  let low = Infinity;
  for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]); // scene y is up
  return { s: got.surfaces[0], said: got.notices.map(text), low, tip: got.meshes[0].userData.tip };
}

test("a halo stops at three quarters of the hole spacing under the holes; switched off it reaches as far as the search", async () => {
  const on = await build("SER"), off = await build("SER", { limit: false });
  // the hole ends are at 380 m: the limit (75 m) holds the floor near 305 m, the 250 m search carries it far lower
  assert.ok(on.low > 380 - 75 - 15 && on.low < 380 - 75 + 15, `floor with the limit: ${on.low}`);
  assert.ok(off.low < 380 - 150, `floor without it: ${off.low}`);
  assert.equal(on.s.params.reachLimitM, 75);
  assert.equal(on.s.params.reachCut, true);
  assert.equal(on.s.closure, "artificial");
  assert.ok(on.said.some((t) => /stops at the reach limit: 75 m/.test(t)), on.said.join(" | "));
  assert.ok(!on.said.some((t) => /search-radius boundary/.test(t)), "one reason is given for the closed floor, the limit");
  assert.ok(!("beyondDrilling" in on.s.params), "nothing can lie a whole spacing out: no 0 % is recorded as reassurance");
  assert.ok(!("reachLimitM" in off.s.params) && off.s.params.beyondDrilling, "switched off: as before");
  const lines = provenanceLines(on.s.name, on.s.params).join("\n");
  assert.match(lines, /Reach limit: nothing farther than 75 m from a logged sample inside it/);
  assert.match(lines, /boundary is the reach limit, NOT a logged boundary/);
  assert.doesNotMatch(provenanceLines(off.s.name, off.s.params).join("\n"), /Reach limit/i);
  assert.deepEqual(paramRows(on.s.params).filter((r) => /reach/i.test(r.key)).map((r) => [r.label, r.text]), [["Reach limit (m)", "75"]]);
  const result = alterationResult([on.s]);
  assert.deepEqual([result.reachM, result.reachCut], [75, true]);
});

test("a closed body takes the same limit, from its own setting", async () => {
  const on = await build("mcode:SKN", { opts: { search: 250, cell: 15, reachLimit: true }, limit: false }), off = await build("mcode:SKN", { opts: { search: 250, cell: 15, reachLimit: false } });
  assert.equal(on.s.params.reachLimitM, 75);
  assert.ok(on.low > 290 && !("reachLimitM" in off.s.params) && off.low < on.low, `${on.low} / ${off.low}`);
});

test("the hand check beside a closed body: four holes of a 100 m grid, 80 m of it in each, is 4 x 80 x 10,000 = 3,200,000 m3 (#5724)", async () => {
  const r = await build("mcode:SKN", { opts: { search: 250, cell: 15, reachLimit: false } }), said = r.said.filter((t) => /hand check/.test(t));
  assert.equal(said.length, 1, r.said.join(" | "));
  assert.match(said[0], /320 vertical m of it logged in 4 hole\(s\), times the 10,000 m² each hole stands for/);
  assert.match(said[0], /about 3,200,000 m³/);
});

test("a thin flat sheet in few holes is pointed to Veins / dykes; the thick unit is not", async () => {
  const thin = await build("QZ", { source: { layer: "litho" }, cell: 3, search: 120 }), thick = await build("SKN", { source: { layer: "litho" } });
  assert.ok(thin.said.some((t) => /thin against the hole spacing: Veins \/ dykes/.test(t)), thin.said.join(" | "));
  assert.ok(!thick.said.some((t) => /thin against/.test(t)), thick.said.join(" | "));
});

// the repository's made-up six-hole sample: FRESH is a 4 to 12 m layer at the top of each hole, holes 57 m apart. The search draws a rim 44 to 68 m
// out, so the volume was withheld; the limit trims the rim and must not print what is left (15,000 m³ for about 140,000 logged)
test("the limit never turns a withheld halo volume into a printed one", async () => {
  const csv = (f) => { const [head, ...rows] = fs.readFileSync(path.join(root, "sample_data", f), "utf8").replace(/^\ufeff/, "").trim().split(/\r?\n/).map((l) => l.split(",")); return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))); };
  const c = csv("collars.csv").map((r) => ({ hole_id: r.hole_id, x: +r.x, y: +r.y, z: +r.z, azimuth: +r.azimuth, dip: -r.dip, length: +r.length }));
  const s = csv("survey.csv").map((r) => ({ hole_id: r.hole_id, depth: +r.depth, azimuth: +r.azimuth, dip: -r.dip }));
  const origin = { x: c.reduce((n, q) => n + q.x, 0) / c.length, y: c.reduce((n, q) => n + q.y, 0) / c.length, z: 0 };
  const paths = c.map((q) => { const raw = desurveyHole(q, s.filter((v) => v.hole_id === q.hole_id), "minimumCurvature"); return { hole_id: q.hole_id, pts: raw.map((p) => ({ md: p.md, x: p.x - origin.x, y: p.z, z: -(p.y - origin.y) })), wx: raw.map((p) => p.x), wy: raw.map((p) => p.y), wz: raw.map((p) => p.z) }; });
  const data = { collars: c, survey: s, tracesRef: { current: paths }, originRef: { current: origin }, layers: { litho: [], vein: [], alt: csv("alt.csv").map((r) => ({ hole_id: r.hole_id, from: +r.from, to: +r.to, value: r.assemblage })) } };
  const on = await build("FRESH", { data, search: 0, cell: 0 }), off = await build("FRESH", { data, search: 0, cell: 0, limit: false });
  assert.deepEqual([off.s.params.volumeWithheld, off.s.params.volumeWithheldWhy], [true, "far"]);
  // TASKS.csv #5681 — and the run names the tool for such a layer; the thick unit at depth gets no such line
  for (const run of [on, off]) assert.ok(run.said.some((t) => /is a thin layer at the tops of the holes: model its base as an Explicit surface/.test(t)), run.said.join(" | "));
  assert.ok(!(await build("SER")).said.some((t) => /tops of the holes: model/.test(t)));
  assert.deepEqual([on.s.params.volumeWithheld, on.s.params.volumeWithheldWhy, on.s.params.volumeM3, on.s.params.reachCut], [true, "far", undefined, true]);
  assert.ok(on.said.some((t) => /no volume. Most of what the search drew is over 50 m/.test(t)), on.said.join(" | "));
  assert.ok(!on.said.some((t) => /\b0% of its volume/.test(t)), on.said.join(" | "));
  // TASKS.csv #5695 — with the limit on, the row of the body left says little is far while the volume is withheld: the share the rule judged goes with it
  assert.ok(on.s.params.shareFarBeforeLimit >= 0.5, `${on.s.params.shareFarBeforeLimit}`);
  assert.equal(alterationResult([on.s]).farBeforeLimit, on.s.params.shareFarBeforeLimit);
  assert.ok(!("shareFarBeforeLimit" in off.s.params) && alterationResult([off.s]).farBeforeLimit == null, "without the limit the far row is the rule's own share");
  const pane = fs.readFileSync(path.join(root, "src/modules/viewer/panes/AlterationPane.jsx"), "utf8");
  assert.ok(pane.includes('tr("Withheld ({p}% before the limit)", { p: Math.round(ar.farBeforeLimit * 100) })'));
});

// TASKS.csv #5720 — one logged hole: no spacing, so no limit; the body is drawn, and every place says so and gives no volume
test("one logged hole: drawn, with no reach limit and no volume, and it says so", async () => {
  const one = (rows) => rows.filter((r) => r.hole_id === "SYN-11"), here = { alt: one(alt), litho: one(litho), vein: [] };
  const others = collars.filter((c) => c.hole_id !== "SYN-11").map((c) => ({ hole_id: c.hole_id, from: 0, to: 120, value: "AND" })); // logged for rock, not for alteration
  for (const [target, layers, opts] of [["SER", { ...here, litho: [...here.litho, ...others] }, {}], ["mcode:SKN", here, { search: 60, cell: 10 }]]) {
    const r = await build(target, { data: { layers }, opts, search: 60, cell: 10 }), p = r.s.params;
    assert.ok(r.s.faceCount > 0 && !("reachLimitM" in p), target);
    assert.deepEqual([p.volumeWithheld, p.volumeWithheldWhy, p.volumeM3], [true, "one", undefined], target);
    assert.equal(alterationResult([r.s]).withheld, "one");
    assert.equal(r.said.filter((t) => t === "One hole gives no spacing: no reach limit, no volume.").length, 1, r.said.join(" | "));
    assert.ok(![...r.said, r.tip].some((t) => /m³/.test(t)), [...r.said, r.tip].join(" | "));
  }
  assert.ok(!("volumeWithheldWhy" in (await build("mcode:SKN", { opts: { search: 60, cell: 10 } })).s.params), "four holes: a volume as before");
});

test("both panes show the switch, and it starts on", () => {
  const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
  assert.match(read("src/modules/ViewerModule.jsx"), /\[alterationReachLimit, setAlterationReachLimit\] = useState\(true\)/);
  assert.match(read("src/modules/viewer/ModellingPanes.jsx"), /useState\(\{ iso: 0\.5, largest: false, search: 0, cell: 0, reachLimit: true/);
  assert.match(read("src/modules/viewer/panes/AlterationPane.jsx"), /<ReachLimit on=\{alterationReachLimit\}/);
  assert.match(read("src/components/ModellingCodesPane.jsx"), /<ReachLimit on=\{unitBody\.reachLimit\}/);
});
