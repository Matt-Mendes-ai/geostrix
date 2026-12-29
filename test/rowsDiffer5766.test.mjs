// TASKS.csv #5766 (b) — a block model whose rows for one block differ: no value is picked by the order of the rows. The mine-design tools say so and name the block, as Grade-tonnage does
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rowsDiffer } from "../src/lib/rowsDiffer.js";
import { blocksRefused } from "../src/lib/turnedBlocks.js"; // TASKS.csv #5304 — asks rowsDiffer too

const block = (i, more) => ({ x: 500005 + 10 * i, y: 5000005, z: 985, dx: 10, dy: 10, dz: 10, value: 2, ...more });
const model = (name, cells) => ({ name, cells });

test("the first model with rows that differ is named, with the block; models that are gone, whole or only repeated say nothing", () => {
  const good = model("Good", [block(0), block(1)]), again = model("Again", [block(1), block(0), block(1)]), bad = model("Bad", [block(0), block(1), block(1, { value: 6 })]);
  assert.equal(rowsDiffer(good, null, undefined, again), null); assert.equal(blocksRefused(good, null, undefined, again), null); assert.equal(blocksRefused(good, bad), rowsDiffer(good, bad));
  assert.equal(rowsDiffer(good, bad), "Bad: 1 block(s) listed twice with different values (first at 500015, 5000005, 985).");
  assert.equal(rowsDiffer(model("Density", [block(0, { density: 2.5 }), block(0, { density: 3 })])), "Density: 1 block(s) listed twice with different values (first at 500005, 5000005, 985).");
});

// each tool asks before its run starts, for every model it reads a grade from
const src = (f) => readFileSync(new URL(`../src/components/${f}`, import.meta.url), "utf8");
for (const [file, asks, before] of [
  ["PitShellPane.jsx", "blocksRefused(model, byModel, ...alsoChosen, ...(isProduct ? penRows.map(penModelOf) : []))", "runPitShellAsync("],
  ["NestedPitsPane.jsx", "blocksRefused(model, byModel, ...alsoPairs.map((a) => a.m), ...penaltyModels)", "runPitSeriesAsync("],
  ["PitDesignPane.jsx", "blocksRefused(model, byModel, ...alsoPairs.map((a) => a.m))", "runPitDesignAsync("],
  ["StopesPane.jsx", "blocksRefused(model)", "runStopeOutlinesAsync("],
  ["DesignStringsPane.jsx", "blocksRefused(model, ...alsoChosen)", "solidTonnage("],
  ["FlatPanels.jsx", "rowsDiffer(model)", "blockModelGrid("],
]) test(`${file} asks first`, () => {
  const s = src(file), body = s.slice([...s.matchAll(/^import .*$/gm)].pop().index);
  assert.ok(body.includes(asks), asks);
  assert.ok(body.indexOf(asks) < body.indexOf(before), `before ${before}`);
});
