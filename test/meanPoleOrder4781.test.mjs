// TASKS.csv #4781 — meanPole flipped each pole against the running sum of the ones before it, so the order of the readings decided the
// answer: three contacts dipping 75° toward 0°, 60° and 130° suggested a sheet of 83° toward 3°, and the same rows reversed 66° toward
// 62°; the section fan's likely apparent dip moved from -33° to +89°. It is now the principal axis of the poles' orientation tensor
// (order-free, sign-free), and a weak or ambiguous fabric (a girdle, two conjugate sets) gives no suggestion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { meanPole, alphaOnlyFan } from "../src/lib/sectionStructures.js";
import { contactOrientationNear } from "../src/lib/sheetFromContacts.js";
import { dipDDFromPole } from "../src/lib/coreOrientation.js";

const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
const picks = (rows) => rows.map(([dip, azimuth]) => ({ dip, azimuth }));
const same = (a, b) => (a == null && b == null) || (a && b && Math.abs(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) - 1) < 1e-9);

test("every order of the same readings gives the same answer", () => {
  for (const rows of [[[75, 0], [75, 60], [75, 130]], [[60, 355], [62, 5], [58, 0]], [[40, 250], [38, 262], [41, 255]]]) {
    const all = perms(rows).map((r) => meanPole(picks(r)));
    assert.equal(all.length, 6);
    for (const p of all) assert.ok(same(p, all[0]), JSON.stringify(all));
  }
});

test("a coherent cluster across north, and a steep one whose poles straddle the horizontal, give their mean", () => {
  const a = dipDDFromPole(meanPole(picks([[60, 355], [62, 5], [58, 0], [61, 350]])));
  assert.ok(Math.abs(a.dipDeg - 60.1) < 0.5 && (a.dipDirDeg > 355 || a.dipDirDeg < 1), JSON.stringify(a));
  const b = dipDDFromPole(meanPole(picks([[88, 0], [89, 180], [87, 2], [90, 178]])));
  assert.ok(b.dipDeg > 88.5 && (b.dipDirDeg > 359 || b.dipDirDeg < 1 || Math.abs(b.dipDirDeg - 180) < 1), JSON.stringify(b));
});

test("weak or ambiguous fabrics give no mean: the audit's three contacts, a girdle, two conjugate sets", () => {
  assert.equal(meanPole(picks([[75, 0], [75, 60], [75, 130]])), null);
  assert.equal(meanPole(picks([[60, 0], [60, 90], [60, 180], [60, 270]])), null);
  assert.equal(meanPole(picks([[60, 0], [60, 180]])), null);
  assert.equal(meanPole([]), null);
});

test("the sheet suggestion and the section fan's likely dip do not depend on row order", () => {
  const sq = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
  const layer = { features: [{ attributes: { U: "PEG" }, parts: [sq] }] };
  const read = [[40, 250], [38, 262], [41, 255], [43, 249]];
  const out = perms(read).map((r) => contactOrientationNear(r.map(([dip, dipDir], i) => ({ x: 50 + i, y: 50, dip, dipDir, cls: "contact" })), layer, "U", ["PEG"]));
  for (const o of out) assert.deepEqual(o, out[0]);
  assert.ok(out[0] && Math.abs(out[0].dip - 40) <= 1 && Math.abs(out[0].dipDir - 254) <= 1, JSON.stringify(out[0]));
  const likely = perms([[60, 355], [62, 5], [58, 0]]).map((r) => alphaOnlyFan(40, 90, 45, 90, meanPole(picks(r))).likely);
  for (const l of likely) assert.ok(Math.abs(l - likely[0]) < 1e-9, likely.join(" "));
  // the audit's case: alpha 40, hole 90°/45°, section azimuth 90 (master: -33.31 one way round, +89.10 the other)
  const audit = perms([[75, 0], [75, 60], [75, 130]]).map((r) => alphaOnlyFan(40, 90, 45, 90, meanPole(picks(r))));
  for (const f of audit) { assert.ok(Math.abs(f.likely - audit[0].likely) < 1e-9, audit.map((x) => x.likely).join(" ")); assert.equal(f.likelyFrom, "fan"); }
});
