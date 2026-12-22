// TASKS.csv #5303 (Adnan Afa, LinkedIn: "when two interpretations fit the same sparse drillhole data ... identify where the next drillhole would best distinguish between
// them"; docs/model-interpretations.md section 6) — the deciding hole: for each candidate hole of the drill planner, how much the two interpretations' unit
// distributions disagree down the trace, per metre drilled (per dollar when rates are set), counting only disagreeing runs of at least 10 m or 2 cells.
// SYNTHETIC only: a layer cake SST over LST over MDST on a 200 x 200 x 150 m box, with fault F2 (30 m throw at x 100) in A and a smooth thinning instead in B.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { packBlock, unitBlockOf } from "../src/lib/interpretations.js";
import { padsFromCollars, candidateHoles } from "../src/lib/drillPlanner/program.js";
import { blockSampler, cellsSampler, ensembleSampler, tvDistance, profileHole, scoreHole, rankHoles, entropyScoreHole, unitColumn, columnText, MIN_RUN_M } from "../src/lib/drillPlanner/decidingHole.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const ORIGIN = { x: 1000, y: 5000, z: 300 }; // the block is about its origin: local x 0..200, y 0..200, z -150..0
const RES = [40, 40, 30], EXTENT = [0, 200, 0, 200, -150, 0]; // 5 m cells

// a solved model as the 3D view holds it (lastLithBlock): ids x slowest, then y, then z fastest; a boundary function per contact; labels in any order
function cake({ top, base, labels = ["SST", "LST", "MDST"] }) {
  const [nx, ny, nz] = RES, ids = new Uint8Array(nx * ny * nz), id = (name) => labels.indexOf(name) + 1;
  for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
    const x = (ix + 0.5) * 5, z = -150 + (iz + 0.5) * 5;
    ids[ix * ny * nz + iy * nz + iz] = id(z > top(x) ? "SST" : z > base(x) ? "LST" : "MDST");
  }
  return { block: { extent: EXTENT, resolution: RES, ids, labels }, origin: ORIGIN, title: "t", lithoStamp: "s" };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const A = cake({ top: (x) => (x < 100 ? -40 : -70), base: (x) => (x < 100 ? -90 : -120) }); // F2 at x 100, 30 m throw (the east side down)
const B = cake({ top: (x) => clamp(-40 - 0.3 * (x - 50), -70, -40), base: (x) => clamp(-90 - 0.3 * (x - 50), -120, -90), labels: ["MDST", "LST", "SST"] }); // no F2: the contacts fall smoothly between the same holes; ids in another order
const NOF2 = cake({ top: (x) => (x < 100 ? -40 : -70), base: (x) => (x < 100 ? -90 : -120), labels: ["LST", "MDST", "SST"] }); // the same model as A, other ids
const stored = (lb) => unitBlockOf({ block: packBlock(lb) }); // through the compact block of #5301b and its one reader (#5302), as the planner gets it
const sA = blockSampler(stored(A)), sB = blockSampler(stored(B)), sN = blockSampler(stored(NOF2));

// a straight vertical hole from the surface at local (x, 100)
const vertical = (lx, length = 140) => ({ id: `v${lx}`, x: ORIGIN.x + lx, y: ORIGIN.y + 100, z: ORIGIN.z, azimuth: 0, dip: -90, length,
  trace: Array.from({ length: Math.ceil(length / 5) + 1 }, (_, i) => ({ md: Math.min(length, i * 5), x: ORIGIN.x + lx, y: ORIGIN.y + 100, z: ORIGIN.z - Math.min(length, i * 5) })) });

test("#5303 units are matched by name through the compact block, wherever each model keeps its ids", () => {
  assert.equal(sA.at(ORIGIN.x + 20, ORIGIN.y + 100, ORIGIN.z - 10), "SST");
  assert.equal(sB.at(ORIGIN.x + 20, ORIGIN.y + 100, ORIGIN.z - 10), "SST", "B stores SST as id 3");
  assert.equal(sA.at(ORIGIN.x + 20, ORIGIN.y + 100, ORIGIN.z - 140), "MDST");
  assert.equal(sA.at(ORIGIN.x - 5, ORIGIN.y + 100, ORIGIN.z - 10), null, "outside the box is no information");
  assert.equal(sA.at(ORIGIN.x + 20, ORIGIN.y + 100, ORIGIN.z + 5), null);
});

test("#5303 each interpretation keeps its own grid: both are sampled at the trace, neither resampled; an unsolved one has no block", () => {
  const fine = { block: { extent: EXTENT, resolution: [80, 40, 60], ids: new Uint8Array(80 * 40 * 60), labels: ["SST", "LST", "MDST"] }, origin: ORIGIN, title: "t", lithoStamp: "s" };
  for (let ix = 0; ix < 80; ix++) for (let iy = 0; iy < 40; iy++) for (let iz = 0; iz < 60; iz++) { const x = (ix + 0.5) * 2.5, z = -150 + (iz + 0.5) * 2.5; fine.block.ids[ix * 40 * 60 + iy * 60 + iz] = z > (x < 100 ? -40 : -70) ? 1 : z > (x < 100 ? -90 : -120) ? 2 : 3; }
  const sF = blockSampler(stored(fine));
  const r = scoreHole(vertical(112), sA, sF);
  assert.equal(r.score, 0, "the same model on a grid twice as fine: nothing to decide (boundaries fall within one coarse cell)");
  assert.ok(scoreHole(vertical(112), sB, sF).score > 0);
  assert.equal(unitBlockOf({ id: "x", name: "No block", block: null }), null);
});

test("#5303 the total variation distance: 1/2 the sum of |P_A - P_B| over the units", () => {
  assert.equal(tvDistance([["SST", 1]], [["SST", 1]]), 0);
  assert.equal(tvDistance([["SST", 1]], [["LST", 1]]), 1);
  assert.ok(Math.abs(tvDistance([["SST", 0.8], ["LST", 0.2]], [["SST", 0.3], ["LST", 0.7]]) - 0.5) < 1e-12);
  assert.equal(tvDistance([["SST", 0.5], ["LST", 0.5]], [["LST", 0.5], ["SST", 0.5]]), 0, "order does not matter");
  assert.equal(tvDistance(null, [["SST", 1]]), 0, "no information outside a box");
});

test("#5303 score = counted disagreement metres per metre drilled; the hole at x 112 sees two 11.4 m runs (SST/LST and LST/MDST)", () => {
  const r = scoreHole(vertical(112), sA, sB);
  assert.equal(r.runs.length, 2);
  assert.ok(Math.abs(r.metres - 22.8) <= 4.1, `counted metres ${r.metres}`);
  assert.ok(Math.abs(r.score - 22.8 / 140) <= 4.1 / 140);
  assert.equal(r.money, false);
  // decides by: the end of the first counted run (SST/LST: from 58.6 to 70 m down)
  assert.ok(Math.abs(r.decidesBy - 70) <= 4.1, `decides by ${r.decidesBy}`);
});

test("#5303 only disagreeing runs of 10 m or 2 cells count: a 6 m contact shift is not settled by logging", () => {
  const C = cake({ top: (x) => (x < 100 ? -46 : -76), base: (x) => (x < 100 ? -90 : -120) }); // A's SST/LST contact 6 m deeper
  const r = scoreHole(vertical(40), sA, blockSampler(stored(C)));
  assert.equal(r.score, 0); assert.equal(r.runs.length, 0); assert.equal(r.decidesBy, null);
  assert.equal(MIN_RUN_M, 10);
});

test("#5303 per dollar when drilling rates are set (the same counted metres over the hole's cost)", () => {
  const h = vertical(112), m = scoreHole(h, sA, sB), d = scoreHole(h, sA, sB, { rates: { "": 80, __perHole: 1000 } });
  assert.equal(d.money, true);
  assert.equal(d.cost, 140 * 80 + 1000);
  assert.ok(Math.abs(d.score - m.metres / d.cost) < 1e-12);
});

test("#5303 each interpretation's prediction column reads like the logs: unit, from-to", () => {
  const h = vertical(112), prof = profileHole(h, sA, sB);
  const ta = columnText(unitColumn(prof, "a")), tb = columnText(unitColumn(prof, "b"));
  assert.match(ta, /^SST 0-[67]\d, LST [67]\d-1[0-2]\d, MDST 1[0-2]\d-140$/, ta);
  assert.match(tb, /^SST 0-[56]\d, LST [56]\d-1[01]\d, MDST 1[01]\d-140$/, tb);
});

test("#5303 with and without F2: the best candidate hole crosses F2's offset zone; with no difference nothing is recommended", () => {
  const collars = [{ hole_id: "D1", x: ORIGIN.x + 20, y: ORIGIN.y + 100, z: ORIGIN.z }, { hole_id: "D2", x: ORIGIN.x + 40, y: ORIGIN.y + 100, z: ORIGIN.z }, { hole_id: "D3", x: ORIGIN.x + 180, y: ORIGIN.y + 100, z: ORIGIN.z }];
  const { candidates } = candidateHoles(padsFromCollars(collars), { azimuths: [0, 90, 180, 270], dips: [-50, -70, -90], maxLength: 140 });
  assert.ok(candidates.length >= 20);
  const ranked = rankHoles(candidates, sA, sB, { top: 5 });
  assert.ok(ranked.length >= 1 && ranked[0].score > 0);
  const best = ranked[0], c = candidates.find((q) => q.id === best.id);
  const at = (md) => { const p = c.trace.find((q) => q.md >= md) || c.trace[c.trace.length - 1]; return p; };
  const first = best.runs[0], mid = at((first.from + first.to) / 2);
  assert.ok(mid.x - ORIGIN.x >= 60 && mid.x - ORIGIN.x <= 140, `the first run is inside the offset zone (x ${mid.x - ORIGIN.x})`);
  assert.ok(ranked.every((r, i) => i === 0 || ranked[i - 1].score >= r.score), "ranked best first");
  // the vertical holes in the agreeing ground (x 20, 40, 180 are logged) decide nothing
  assert.equal(scoreHole(vertical(20), sA, sB).score, 0);
  assert.equal(scoreHole(vertical(180), sA, sB).score, 0);
  // without F2 in either: the same model twice (ids in another order) -> no hole decides
  assert.deepEqual(rankHoles(candidates, sA, sN, { top: 5 }), []);
});

test("#5303 an ensemble of each interpretation: d(s) is the real chance a log tells them apart (the cells' shares by unit)", () => {
  const cell = (x, y, z, value) => ({ x, y, z, dx: 5, dy: 5, dz: 5, value });
  const col = (v) => Array.from({ length: 6 }, (_, k) => cell(100, 100, -2.5 - 5 * k, v[k]));
  const pa = ensembleSampler([{ label: "SST", cells: col([1, 1, 0.8, 0.2, 0, 0]) }, { label: "LST", cells: col([0, 0, 0.2, 0.8, 1, 1]) }], { x: 0, y: 0, z: 0 });
  const pb = ensembleSampler([{ label: "SST", cells: col([1, 1, 0.3, 0, 0, 0]) }, { label: "LST", cells: col([0, 0, 0.7, 1, 1, 1]) }], { x: 0, y: 0, z: 0 });
  const prof = profileHole({ id: "e", trace: Array.from({ length: 31 }, (_, i) => ({ md: i, x: 100, y: 100, z: -i })) }, pa, pb, { step: 2 });
  const third = prof.samples.find((s) => s.md >= 11 && s.md < 13); // the cell 10-15 m down: 0.8 / 0.2 against 0.3 / 0.7
  assert.ok(Math.abs(third.d - 0.5) < 1e-9, `d ${third.d}`);
  assert.equal(prof.samples.find((s) => s.md < 2).d, 0, "agree at the top");
});

test("#5303b one interpretation: the ensemble's entropy per metre ranks the hole through the uncertain ground", () => {
  const cells = []; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) for (let k = 0; k < 20; k++) cells.push({ x: 5 + 10 * i, y: 5 + 10 * j, z: -5 - 10 * k, dx: 10, dy: 10, dz: 10, value: i >= 8 && i <= 11 && k >= 4 && k <= 9 ? 1 : 0 });
  const H = cellsSampler(cells, { x: 0, y: 0, z: 0 });
  const through = { id: "t", trace: Array.from({ length: 101 }, (_, i) => ({ md: 2 * i, x: 90, y: 100, z: -2 * i })), length: 200 };
  const beside = { id: "b", trace: Array.from({ length: 101 }, (_, i) => ({ md: 2 * i, x: 30, y: 100, z: -2 * i })), length: 200 };
  const a = entropyScoreHole(through, H), b = entropyScoreHole(beside, H);
  assert.ok(a.score > 0.2 && b.score === 0, `${a.score} ${b.score}`);
  assert.ok(a.peakMd >= 40 && a.peakMd <= 100, "the most uncertain depth, along the hole");
  assert.equal(a.metres, 60, "bits x m over the band: 1 bit for 60 m");
});

test("#5303 wiring: the scorer runs in the planner's worker, lazily; the pane is lazy; startup gains nothing; the planned hole's notes get the text", () => {
  const w = read("../src/lib/drillPlanner/drillPlanner.worker.js"), c = read("../src/lib/drillPlanner/drillPlannerClient.js");
  assert.match(w, /d\.kind === "decide"/); assert.match(c, /job\.kind === "decide"/, "the same-thread fallback has it too");
  const parts = read("../src/components/PlannedHoleParts.jsx");
  assert.match(parts, /lazyModal\(\(\) => import\("\.\/PlannedHoleDeciding\.jsx"\)\)/);
  const app = read("../src/App.jsx"), viewer = viewerWithSidebar();
  assert.ok(!/decidingHole|DecidingHole/.test(app + viewer), "nothing on the startup path");
  assert.match(read("../src/components/PlannedHoleDeciding.jsx"), /notes: /);
});
