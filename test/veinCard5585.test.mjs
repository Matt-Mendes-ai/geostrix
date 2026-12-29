// TASKS.csv #5585 / #5589 — the guided vein card shows step 1's volumes and warnings, and takes the attitude when the holes cannot give it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VEINS } from "../src/modules/viewer/guided/guidedTools.js";

const read = (p) => readFileSync(new URL(`../src/modules/viewer/${p}`, import.meta.url), "utf8");

test("the card's run hands the attitude to the vein run", () => {
  const got = [];
  const opts = { attitude: { dip: 85, dipDir: 90 } };
  VEINS.run({ runVeinModel: (...a) => got.push(a) }, "V1", {}, { card: opts });
  assert.deepEqual(got, [["V1", opts]]);
  assert.equal(VEINS.asksAttitude, true);
});

test("the run uses it over the pane's boxes and asks when it has none; the card shows the pane's rows", () => {
  const runs = read("modellingRuns.js"), card = read("guided/GuidedTool.jsx"), parts = read("panes/VeinParts.jsx");
  assert.match(runs, /opts\?\.attitude \? opts\.attitude\.dip : veinDip/);
  assert.match(runs, /if \(e\?\.attitude\) opts\?\.onNeedAttitude\?\.\(e\.message\)/);
  assert.match(card, /data-card-attitude/);
  assert.match(card, /<VeinCardResult made=\{out\.made\} \/>/);
  assert.match(readFileSync(new URL("../src/modules/viewer/panes/VeinPane.jsx", import.meta.url), "utf8"), /title: vr && `Vein: \$\{vr\.target\}\$\{vr\.sheetOf \?/); // #5985: one sheet of several is named as one
  assert.match(parts, /veinPartRows\(veinParts\(s\.params\), s\.params\.barrenHoles, veinAbove\(s\.params\), s\.params\.endedOnFaults, s\.params\.holesCutTwice, veinWaste\(s\.params\)\)/);
  assert.match(parts, /VeinMiss missM=\{veinMissM\(s\.params\)\}/);
  assert.match(parts, /VeinGroups parts=\{veinParts\(s\.params\)\}/); // holes in fans: the groups in place of the split
});
