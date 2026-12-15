// TASKS.csv #4897 (Codex audit 26, GS-249) — two other grades with one label wrote one column, and the first was lost
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stopeOutlines, stopeRows, distinctLabels } from "../src/lib/stopeOutlines.js";
import { block, opts } from "./helpers/stopeRef.mjs";

test("#4897 each other grade keeps its column", () => {
  const r = stopeOutlines({ cells: [block({ also: [1, 7] })] }, opts);
  const [row] = stopeRows(r, "ppm", ["Cu (%)", "Cu (%)"]);
  assert.equal(row["mean_Cu (%)"], 1);
  assert.equal(row["mean_Cu (%) (2)"], 7);
});

test("#4897 the model's name tells two same labels apart; different labels stay as they are", () => {
  assert.deepEqual(distinctLabels(["Cu (%)", "Cu (%)", "Ag (g/t)"], ["A", "B", "C"]), ["Cu (%) A", "Cu (%) B", "Ag (g/t)"]);
  assert.deepEqual(distinctLabels(["Cu (%)", "Cu (%)"], ["A", "A"]), ["Cu (%) A", "Cu (%) A (2)"]);
  assert.match(fs.readFileSync(new URL("../src/components/StopesPane.jsx", import.meta.url), "utf8"), /distinctLabels\(alsoChosen/);
});
