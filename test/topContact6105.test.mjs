// TASKS.csv #6105 (Codex's blind review of v0.2.49) — a top contact moved by 40 m: Compare showed 100,000 m³ that differ, Deciding hole found no hole, because the ground above a stack's topmost
// contact has no label and counted as "no information". It is known to be none of the model's units: told apart from those, and from nothing else. SYNTHETIC models: 5 m cells in a 50 x 50 x 200 m box.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { packBlock, unpackBlock, unitBlockOf, interpretationsFromFile } from "../src/lib/interpretations.js";
import { REST, unitsDiffer, ownUnits, namedUnits, restOf } from "../src/lib/unitStates.js";
import { decideJob, tvDistance, blockSampler, profileHole, unitColumn, columnText, withGround } from "../src/lib/drillPlanner/decidingHole.js";
import { volumeUnits } from "../src/lib/unitVolumes.js";
import { compareBlocks } from "../src/lib/interpretationCompare.js";

const NX = 10, NZ = 40, EXTENT = [0, 50, 0, 50, 0, 200];
// f(elevation of the cell's middle, x of its column) -> its code; lb: what else the run says of its block (youngest, belowBase, someBases). Through the file, as a saved project.
const lbOf = (labels, f, lb = {}) => ({ block: { extent: EXTENT, resolution: [NX, NX, NZ], labels, ids: Uint8Array.from({ length: NX * NX * NZ }, (_, i) => f((i % NZ) * 5 + 2.5, Math.floor(i / NX / NZ) * 5 + 2.5)) }, origin: { x: 1000, y: 2000, z: 0 }, ...lb });
const saved = (b, older) => { const { rest, upper, ...old } = JSON.parse(JSON.stringify(b)); return older ? old : { ...old, rest, ...(upper ? { upper } : {}) }; };
const model = (labels, f, lb = {}, older = false) => unitBlockOf(saved(packBlock(lbOf(labels, f, lb)), older));
const down = (length = 198, id = "t") => ({ id, length, trace: [{ md: 0, x: 1022.5, y: 2022.5, z: 199 }, { md: length, x: 1022.5, y: 2022.5, z: 199 - length }] });
const job = (a, b, holes = [down()]) => decideJob({ mode: "pair", a: { type: "block", block: a }, b: { type: "block", block: b }, candidates: holes });
const top = (z, name = "Lower") => [[null, name], (e) => (e < z ? 2 : 1)], stack = (z1, z2, A, B) => [[null, A, B], (e) => (e < z2 ? 3 : e < z1 ? 2 : 1)];

test("#6105 a top contact 40 m deeper is found: 'above Lower' against Lower, with no name nobody gave", () => {
  const { rows: [r], none } = job(model(...top(120)), model(...top(80)));
  assert.equal(none, null); assert.deepEqual([r.metres, r.runs, r.decidesBy], [40, [{ from: 80, to: 120 }], 120]);
  assert.equal(r.a, "above Lower 0-80, Lower 80-198"); assert.equal(r.b, "above Lower 0-120, Lower 120-198");
  assert.deepEqual(r.columns.a[0], { name: REST, from: 0, to: 80 }); assert.deepEqual(r.rest, { a: { side: "above", of: "Lower" }, b: { side: "above", of: "Lower" } });
  assert.equal(columnText(r.columns.a, "-", r.rest.a, { above: (u) => `sobre ${u}` }), "sobre Lower 0-80, Lower 80-198", "the card says it in the page's language");
  assert.deepEqual(job(model(...top(120)), model(...top(120))), { rows: [], none: "same" }); assert.equal(job(model(...top(120)), model(...top(115))).none, "same", "5 m: too small a shift to log");
});
test("#6105 the upper unit's name is kept through save and reopen where the run knew it; an older project reads 'above X'", () => {
  const cover = { youngest: { unit: "Cover", ground: true } }, a = model(...top(120), cover), b = model(...top(80), cover);
  assert.equal(a.upper, "Cover"); assert.deepEqual(a.units, [null, "Lower"]); assert.deepEqual(namedUnits(a), ["Cover", "Lower"]);
  assert.equal(job(a, b).rows[0].a, "Cover 0-80, Lower 80-198");
  const old = [model(...top(120), cover, true), model(...top(80), cover, true)]; assert.deepEqual([old[0].upper, old[0].rest], [null, null]); assert.equal(job(...old).rows[0].b, "above Lower 0-120, Lower 120-198");
  const mixed = job(a, old[1]).rows[0]; assert.deepEqual([mixed.metres, mixed.a, mixed.b], [40, "Cover 0-80, Lower 80-198", "above Lower 0-120, Lower 120-198"], "one run now, one before: Cover against 'above Lower' is no difference");
  const file = interpretationsFromFile({ active: "a", list: [{ id: "a", block: packBlock(lbOf(...top(120), cover)) }, { id: "b", block: null }] }); assert.equal(unitBlockOf(file.list[0]).upper, "Cover");
  assert.equal(unpackBlock(packBlock(lbOf(...top(120)))).rest, "above");
});
test("#6105 a model from the map names its youngest unit too, and no volume or solid comes of it", () => {
  const map = { aboveUnit: "Andesite" }, a = model(...top(120), map), b = model(...top(80), map); assert.equal(a.upper, "Andesite"); assert.equal(job(a, b).rows[0].b, "Andesite 0-120, Lower 120-198");
  assert.equal(model(...top(120, "Andesite"), map).upper, null, "a unit with a top of its own is not also the ground above it");
  const lb = lbOf(...top(120)), units = (more) => volumeUnits({ ...lb, ...more }).map((u) => u.label); assert.deepEqual(units(map), units({})); assert.deepEqual(units(map), ["Lower"]);
  assert.deepEqual(units({ youngest: { unit: "Andesite", ground: true } }), ["Andesite", "Lower"], "that field would have made one");
  const run = fs.readFileSync(new URL("../src/modules/viewer/modellingRuns.js", import.meta.url), "utf8"); assert.match(run, /setLastLithBlock\(\{[^\n]*\.\.\.\(aboveUnit \? \{ aboveUnit \} : \{\}\)/); assert.match(run, /volLb = \{ block: volBlock, youngest, slabs: runSlabs \}/);
});
test("#6105 other topmost units: 'above X' against 'above Y' is no difference by itself; X where the other says 'above X' is", () => {
  const x = model(...top(120, "X")), y = model(...top(120, "Y")), r = job(x, y).rows[0];
  assert.deepEqual([r.metres, r.runs], [118, [{ from: 80, to: 198 }]], "X against Y below the contact; the 80 m above it say nothing");
  const xz = model(...stack(120, 60, "X", "Z")), yz = model(...stack(160, 60, "Y", "Z")), q = job(xz, yz).rows[0];
  assert.deepEqual(q.runs, [{ from: 80, to: 140 }], "Y at 40 to 80 m is above X: it may be so in the first model too"); assert.equal(q.a, "above X 0-80, X 80-140, Z 140-198"); assert.equal(q.b, "above Y 0-40, Y 40-140, Z 140-198");
  const yxz = model([null, "Y", "X", "Z"], (e) => (e < 60 ? 4 : e < 120 ? 3 : e < 160 ? 2 : 1)); assert.equal(job(xz, yxz).none, "same", "one stack with a unit more on top: the same model as far as both say");
  assert.equal(job(xz, model([null, "Y", "X", "Z"], (e) => (e < 60 ? 4 : e < 80 ? 3 : e < 160 ? 2 : 1))).rows[0].metres, 40, "X 40 m thinner in it");
});
test("#6105 a base-of-overburden run: the same downwards", () => {
  const base = (z) => [["OBN", null], (e) => (e < z ? 2 : 1), { belowBase: "OBN" }], r = job(model(...base(160)), model(...base(120))).rows[0];
  assert.deepEqual([r.metres, r.a, r.b], [40, "OBN 0-40, below OBN 40-198", "OBN 0-80, below OBN 80-198"]);
  assert.equal(job(model(...base(160).slice(0, 2), {}, true), model(...base(120).slice(0, 2), {}, true)).rows[0].a, "OBN 0-40, below OBN 40-198", "an older project: read from its cells");
  assert.equal(job(model(...base(160)), model(...top(160, "Bedrock"))).none, "same", "'below OBN' may be Bedrock, and 'above Bedrock' OBN");
  assert.equal(job(model(...base(160)), model(["OBN", "Bedrock"], (e) => (e < 120 ? 2 : 1))).rows[0].metres, 40);
});
test("#6105 the side is said only where it is known", () => {
  const side = (labels, f, lb, older) => { const m = model(labels, f, lb, older); return restOf({ ...m, units: namedUnits(m) }, m.rest); };
  assert.deepEqual(side(...top(120)), { side: "above", of: "Lower" }); assert.deepEqual(side(...top(120), {}, true), { side: "above", of: "Lower" });
  const lying = [[null, "Lower"], (e) => (e < 40 || e > 160 ? 1 : 2)]; // unnamed over it and under it
  assert.deepEqual(side(...lying, {}, true), { side: null, of: "Lower" }); assert.equal(side(...lying).side, "above", "a stack's run says it: a fold laid over"); assert.equal(side(...lying, { someBases: true }).side, null, "contacts of both kinds");
  assert.equal(side(["A", "B"], (e) => (e < 100 ? 2 : 1)), null, "every cell has a name"); assert.equal(columnText([{ name: REST, from: 0, to: 20 }], "-", { side: null, of: "Lower" }), "none of its units 0-20");
});
test("#6105 nothing is said outside the box, in a cell cut at the ground, or in air", () => {
  const cut = (z) => [[null, "Lower"], (e) => (e > 180 ? 0 : e < z ? 2 : 1)], r = job(model(...cut(120)), model(...cut(80))).rows[0];
  assert.equal(r.a, "not modelled 0-20, above Lower 20-80, Lower 80-198"); assert.equal(r.metres, 40);
  const lower = { ...model(...top(120)), origin: { x: 1000, y: 2000, z: -100 } }; assert.match(job(model(...top(170)), lower).rows[0].b, /^not modelled 0-100, above Lower 100-180, Lower 180-198$/);
  // a hole that leaves the hillside at 60 m and enters the ground again at 100 m; the terrain is 3 m under the collar, which is no air
  const ground = (md) => (md > 60 && md < 100 ? 199 - md - 30 : 199 - md - 3), trace = Array.from({ length: 100 }, (_, i) => ({ md: 2 * i, x: 1022.5, y: 2022.5, z: 199 - 2 * i }));
  let i = 0; const air = withGround(trace, () => ground(trace[i++].md)), h = { id: "h", length: 198, trace: air }, s = blockSampler(model(...top(120))), col = columnText(unitColumn(profileHole(h, s, s), "a"), "-", s.rest);
  assert.match(col, /^above Lower 0-6[02], - 6[02]-(98|100), Lower (98|100)-198$/, col);
  assert.ok(withGround(trace, () => NaN).every((p) => !(p.up > 0)), "off the terrain: never air");
});
test("#6105 the distance and the rule are one: a block each gives 1 exactly where unitsDiffer says so; shares are taken as the least they can differ", () => {
  const own = [new Set(["X", "Z"]), new Set(["Y", "Z"])], all = [REST, "X", "Y", "Z"];
  for (const a of all) for (const b of all) assert.equal(tvDistance([[a, 1]], [[b, 1]], ...own), unitsDiffer(a, b, ...own) ? 1 : 0, `${a || "rest"} ${b || "rest"}`);
  const near = (d, w) => assert.ok(Math.abs(d - w) < 1e-12, String(d));
  near(tvDistance([[REST, 0.6], ["X", 0.4]], [["X", 1]], ...own), 0.6); near(tvDistance([[REST, 0.6], ["X", 0.4]], [["Y", 0.5], ["X", 0.5]], ...own), 0.1); near(tvDistance([[REST, 1]], [[REST, 0.5], ["Z", 0.5]], ...own), 0.5);
  assert.deepEqual([unitsDiffer(null, "X", ...own), unitsDiffer("X", null, ...own), unitsDiffer(null, REST, ...own)], [false, false, false]); assert.deepEqual([...ownUnits({ units: [null, "X"], upper: "Cover" })], ["Cover", "X"]);
});
// Compare on the same cells: down the hole's column, the cells Compare calls different are the metres Deciding hole counts
export function compareRuns(a, b) {
  const c = compareBlocks(a, b), [, ny, nz] = c.grid.dims, runs = []; let from = null;
  for (let k = nz - 1; k >= -1; k--) { const d = k >= 0 && c.differ[(4 * ny + 4) * nz + k] === 1, md = 199 - (k + 1) * c.grid.cell[2]; if (d && from == null) from = md; if (!d && from != null) { runs.push([from, md]); from = null; } }
  return runs;
}
test("#6105 Compare and Deciding hole agree, both ways", () => {
  const pairs = { moved: [top(120), top(80)], same: [top(120), top(120)], small: [top(120), top(115)], stacks: [stack(120, 60, "X", "Z"), stack(150, 90, "X", "Z")], base: [[["OBN", null], (e) => (e < 160 ? 2 : 1)], [["OBN", null], (e) => (e < 100 ? 2 : 1)]], other: [[["A", "B"], (e) => (e < 120 ? 2 : 1)], [["B", "A"], (e) => (e < 90 ? 1 : 2)]] };
  for (const [name, [p, q]] of Object.entries(pairs)) {
    const a = model(...p), b = model(...q), seen = compareRuns(a, b).filter(([f, t]) => t - f >= 10), { rows } = job(a, b), found = rows[0]?.runs || [];
    assert.equal(found.length, seen.length, name); found.forEach((r, i) => assert.ok(Math.abs(r.from - seen[i][0]) <= 2 && Math.abs(r.to - seen[i][1]) <= 2, `${name}: ${JSON.stringify([r, seen[i]])}`));
  }
});
