// TASKS.csv #5203 (user-sourced, from #5157's coal check) — Add all's default, 'Logged codes with at least 1 % of the logged metres', left out every
// thin seam of a coal pile (a 1.5 m seam in 60 m of interburden is under 1 %), the units a coal model is for. A code logged in 3 or more holes is
// now kept whatever its metres; what is still left out is named with a one-click add. Synthetic holes DH-23-001 .. DH-23-012.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addAllCandidates, chooseUnits, shareKeeps, MIN_HOLES_KEPT } from "../src/lib/stackAddAll.js";

// 12 holes of 60 m interburden IB; seam SB (2 m) in 11 holes, SA (1.5 m) in 3, SC (1 m) in 2, SD (0.8 m) in 1
const rows = [];
for (let h = 1; h <= 12; h++) {
  const id = `DH-23-${String(h).padStart(3, "0")}`;
  let d = 0;
  const add = (value, m) => { rows.push({ hole_id: id, from: d, to: d + m, value }); d += m; };
  if (h <= 3) add("SA", 1.5);
  add("IB", 30);
  if (h <= 11) add("SB", 2);
  if (h <= 2) add("SC", 1);
  if (h === 1) add("SD", 0.8);
  add("IB", 30);
}
const roleOf = () => "stratigraphic";

test("#5203 the default share keeps a code logged in 3+ holes, however thin", () => {
  assert.equal(MIN_HOLES_KEPT, 3);
  const c = addAllCandidates({ rows, litho_units: ["IB", "SA", "SB", "SC", "SD"], roleOf });
  const share = (u) => (100 * c.logged.find((x) => x.unit === u).metres) / c.total;
  assert.ok(share("SA") < 1 && share("SB") > 1, "SA is under 1 % of the metres");
  const s = chooseUnits(c, "share");
  assert.deepEqual(s.add.map((x) => x.unit).sort(), ["IB", "SA", "SB"]);
  assert.deepEqual(s.rare.map((x) => x.unit).sort(), ["SC", "SD"], "under 1 % and in fewer than 3 holes: still left out, and named");
  assert.deepEqual(chooseUnits(c, "share", 0).add.map((x) => x.unit).sort(), ["IB", "SA", "SB", "SC", "SD"], "the one-click add: 0 %");
  assert.equal(shareKeeps(0, 5, 1), false, "no metres: never");
});

test("#5203 the pane names what is left out and adds it in one click; the guide counts by the same rule", () => {
  const ui = readFileSync(new URL("../src/modules/viewer/AddAllUnits.jsx", import.meta.url), "utf8");
  assert.match(ui, /tr\("Thin units left out: \{names\}\."/);
  assert.match(ui, /onClick=\{\(\) => \{ setMode\("share"\); setMinPct\(0\); \}\}>\{tr\("Add them"\)\}/);
  const guide = readFileSync(new URL("../src/lib/guide/guideFacts.js", import.meta.url), "utf8");
  assert.equal((guide.match(/shareKeeps\(e\.metres, e\.holes\.size, /g) || []).length, 3, "addable, the rocks taken and the thin codes");
});
