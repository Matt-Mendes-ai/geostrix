// TASKS.csv #4265 (Kendal review, High) and #4274 — with no terrain a planned collar got an elevation to a tenth of a metre 400 m from the pad ('545.8', where the ground is 639.8 m) and to the metre 1.5 km
// out (319 m low): the #3335 / #3818 rule judged 'far' in site SPACINGS, and a sparse programme's spacing is large (5 holes on 3 pads: 508 m), so offers ran to 1,525 m. The yardstick is now the
// smaller of the spacing and a fixed distance (collarFill.js): a tenth of a metre within 100 m of a collar, the metre to 200 m, nothing beyond. And the drill program's 'New pad' (a seventh route that
// skipped the rule) goes through it. Synthetic collars on a hill the pads do not show (the ground rises away from them, as it does at Kendal).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { idwGround } from "../src/lib/collarGround.js";
import { collarFillAt, collarFillGround, judgedCollarZ, fillLimits, NEAR_CAP_M, FAR_CAP_M } from "../src/lib/collarFill.js";
import { plannedHolesFromRows } from "../src/lib/plannedImport.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(here, "..", p), "utf8").replace(/\r\n/g, "\n");

// three pads about 500 m apart (low ground, 497 to 558 m), the real hill rising to the east and north away from them
const collars = [{ x: 543729, y: 6045814, z: 558 }, { x: 543729, y: 6045314, z: 520 }, { x: 543729, y: 6044814, z: 497 }, { x: 543729, y: 6044814, z: 498 }, { x: 543730, y: 6045313, z: 521 }];
const trueGround = (x, y) => 500 + 0.3 * Math.hypot(x - 543729, y - 6045300) + 0.1 * (y - 6044800) * 0; // rises away from the pads
const ground = idwGround(collars);
const S = 508; // the site spacing of 5 holes on 3 pads

test("#4265 the yardstick is a fixed distance, not the site spacing: sparse drilling does not stretch it", () => {
  assert.deepEqual(fillLimits(508), { near: NEAR_CAP_M, far: FAR_CAP_M }, "a 508 m spacing: the caps, not 508 m / 1,525 m");
  assert.deepEqual(fillLimits(null), { near: NEAR_CAP_M, far: FAR_CAP_M }, "no spacing known: the caps too (it was a tenth of a metre at any distance)");
  assert.deepEqual(fillLimits(40), { near: 40, far: 120 }, "a tight programme keeps its own, smaller yardstick");
  assert.equal(NEAR_CAP_M, 100); assert.equal(FAR_CAP_M, 200);
});

test("#4265 the Kendal cases: a tenth of a metre only near a collar; 150 m the metre; 400 m, 1.5 km and 2 km nothing", () => {
  const at = (d) => collarFillAt(ground, S, 543729 + d, 6045814); // d metres east of the pad
  const near = at(60), mid = at(150), far400 = at(400), far1500 = at(1500), far2000 = at(2000);
  assert.ok(!near.coarse && !near.far); assert.equal(near.z, Math.round(ground(543789, 6045814) * 10) / 10);
  assert.ok(mid.coarse && !mid.far); assert.equal(mid.z, Math.round(ground(543879, 6045814)), "to the metre, as #3335");
  for (const f of [far400, far1500, far2000]) { assert.equal(f.far, true); assert.equal(f.z, null, `${f.nearestM.toFixed(0)} m out: nothing offered`); }
  // what the old rule did: offered (to 0.1 m at 400 m) a value far below the ground that rises away from the pads
  assert.ok(trueGround(543729 + 400, 6045814) - ground(543729 + 400, 6045814) > 40, "the interpolated value there is tens of metres low: it must not be offered");
  assert.equal(far400.farLimM, FAR_CAP_M);
});

test("#4265 every route judges by the one rule: the typed E / N offer, a vertical hole above the target, the solver, the pick, the pattern and the import", () => {
  const p = judgedCollarZ(null, ground, S, 543729 + 400, 6045814);
  assert.equal(p.far, true); assert.equal(p.z, null, "the vertical hole above a target 400 m from the pad: no Elev, asked");
  const ok = judgedCollarZ(null, ground, S, 543729 + 60, 6045814);
  assert.equal(ok.far, false); assert.match(ok.source, /the ground interpolated between the nearest collars \(no terrain; nearest collar 60 m away/);
  assert.equal(judgedCollarZ((x, y) => 700 + x * 0, ground, S, 543729 + 400, 6045814).z, 700, "a terrain is read as before, at any distance");
  // the pattern / import ground: NaN where nothing is offered
  const g = collarFillGround(ground, S);
  assert.ok(Number.isFinite(g(543729 + 60, 6045814))); assert.ok(Number.isNaN(g(543729 + 400, 6045814)));
  // the import: blank-Elev rows beyond the limit are skipped AS TOO FAR, not as 'a missing or bad value'
  const headers = ["name", "x", "y", "z", "azimuth", "dip", "length"];
  const rows = [
    { name: "A", x: "543789", y: "6045814", z: "", azimuth: "90", dip: "-60", length: "300" },   // 60 m from a collar: taken from the ground
    { name: "B", x: "544129", y: "6045814", z: "", azimuth: "90", dip: "-60", length: "300" },   // 400 m: too far
    { name: "C", x: "544129", y: "6045814", z: "", azimuth: "90", dip: "-60", length: "abc" },   // a bad length as well: not 'too far' alone
    { name: "D", x: "544129", y: "6045814", z: "500", azimuth: "90", dip: "-60", length: "300" },// typed Elev: taken as typed
  ];
  const r = plannedHolesFromRows(rows, headers, { groundAt: g });
  assert.deepEqual(r.holes.map((h) => h.name), ["A", "D"]);
  assert.equal(r.skipped.length, 2);
  assert.equal(r.skipped.find((s) => s.row === 3).tooFar, true);
  assert.equal(r.skipped.find((s) => s.row === 4).tooFar, undefined);
});

test("#4274 the drill program's New pad goes through the rule, shows its Elev, asks for one when too far, and its holes carry a z_source; no route is left out", () => {
  const d = read("src/components/DrillProgramSection.jsx");
  assert.match(d, /import \{ judgedCollarZ, distanceText \} from "\.\.\/lib\/collarFill\.js"/);
  assert.match(d, /const j = judgedCollarZ\(terrain \? ground : null, terrain \? null : ground, siteSpacing, padE, padN\);/);
  assert.match(d, /if \(j\?\.far\) \{ setError\(/);
  assert.match(d, /\{ id: `new:\$\{l\.length \+ 1\}`, n: l\.length \+ 1, x: padE, y: padN, z, zSource, holes: \[\], isNew: true \}/);
  assert.match(d, /\.\.\.\(result\.padZSource\?\.\[h\.pad\] \? \{ zSource: result\.padZSource\[h\.pad\] \} : \{\}\)/);
  assert.match(d, /\{tr\("New pad Elev"\)\}/);
  // the list of routes: every component that proposes a collar Elev from the collars' ground and adds a planned hole uses collarFill
  const dir = path.join(here, "..", "src/components"), bad = [];
  for (const f of fs.readdirSync(dir).filter((n) => /\.jsx$/.test(n))) {
    const s = read("src/components/" + f);
    if (/collarGround\(/.test(s) && /addPlannedHole\(/.test(s) && !/collarFill\.js/.test(s)) bad.push(f);
  }
  assert.deepEqual(bad, [], "a route that adds a planned hole from the collars' ground without the one rule");
  // the routes, by name (the finding listed six and the program's new pad was the seventh)
  assert.match(read("src/lib/drillPlanner/mcpPlanner.js"), /zSource = at && padZSource\(at\);[\s\S]*\.\.\.\(zSource \? \{ zSource \} : \{\}\)/, "the AI app's add_program_holes carries the new pad's z_source too");
  const ph = read("src/components/PlannedHoleParts.jsx");
  for (const re of [/collarFillAt\(collarZ, siteSpacing, x, y\)/, /collarFillAt\(collarZ, siteSpacing, pickedPoint\.x, pickedPoint\.y\)/, /judgedCollarZ\(null, collarZ, siteSpacing, r\.x, r\.y\)/, /judgedCollarZ\(groundAt, collarZ, siteSpacing, Number\(target\.x\), Number\(target\.y\)\)/, /collarFillGround\(collarZ, siteSpacing\)/])
    assert.match(ph, re, String(re));
});
