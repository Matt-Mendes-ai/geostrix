// TASKS.csv #5570 — DC/IP line files whose currents clearly differ are asked A or mA apart.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as dcip from "../src/lib/dcip.js";

const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const need = (name, median) => ({ name, median, lo: 1, hi: 2 });
const names = (groups) => groups.map((g) => g.map((n) => n.name));

test("#5570 currents 1000 times apart are two questions, similar currents one", () => {
  assert.deepEqual(names(dcip.groupCurrentNeeds([need("a", 500), need("b", 1.5), need("c", 900), need("d", 0.2)])), [["d", "b"], ["a", "c"]]);
  assert.deepEqual(names(dcip.groupCurrentNeeds([need("a", 0.2), need("b", 2), need("c", 20)])), [["a", "b", "c"]]);
  assert.deepEqual(dcip.groupCurrentNeeds([]), []);
});

test("#5570 the pane asks for each group and reads each file with its own answer", () => {
  const pane = src("components/DcipPanel.jsx");
  assert.match(pane, /for \(const group of groupCurrentNeeds\(needs\)\)/);
  assert.match(pane, /const answer = await askCurrentUnit\(group\);\s+if \(!answer\) return;/);
  assert.match(pane, /readLineFile\(f, \(name\) => unitOf\.get\(name\)\)/);
});
