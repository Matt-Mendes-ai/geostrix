// TASKS.csv #5612 — GeoStrix named a code from its own list in any project: a real 'V1' read 'Meta-rhyolite flow', which its data never said. A name now
// comes only from the project's code dictionary; the made-up sample logs carry their own names in their description column.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { LAYER_META, setLithologyMeanings, categoryLabel } from "../src/lib/layers.js";
import { fillFromRows } from "../src/lib/codeDictionary.js";
import { guessMapping } from "../src/lib/layersImport.js";
import { roleForLithology } from "../src/lib/layers.js";
import { lithoPatternMap } from "../src/lib/lithoPatterns.js";

const label = (code) => categoryLabel({}, LAYER_META.litho, code);
const rows = (file) => {
  const [head, ...lines] = fs.readFileSync(new URL(`../sample_data/${file}`, import.meta.url), "utf8").trim().split(/\r?\n/);
  assert.equal(head, "hole_id,from,to,lithology,description");
  return lines.map((l) => { const [, , , value, description] = l.split(","); return { value, description }; });
};

test("#5612 with no code dictionary, a code is shown as it is", () => {
  setLithologyMeanings(null);
  for (const code of ["OBN", "V1", "S5", "S4", "V5", "V6", "I6", "M1", "M4", "S6", "S7", "SILBX", "FLT"]) assert.equal(label(code), code);
});

test("#5612 the made-up sample logs name their own codes, through the import's dictionary", () => {
  for (const [file, expected] of [["litho.csv", { OBN: "Overburden", SILBX: "Hydrothermal breccia", I6: "Meta-gabbro/diabase dyke" }], ["synthetic_flat_grid/litho.csv", { V1: "Meta-rhyolite flow", S5: "Meta-siltstone" }]]) {
    const { dict } = fillFromRows({}, rows(file));
    setLithologyMeanings(dict);
    for (const [code, name] of Object.entries(expected)) assert.equal(label(code), `${code} — ${name}`, file);
  }
  setLithologyMeanings(null);
});

test("#5612 the import takes that column as the description", () => {
  assert.equal(guessMapping("litho", ["hole_id", "from", "to", "lithology", "description"]).description, "description");
});

test("#5612 a log of free-text notes names no code", () => {
  const [head, ...lines] = fs.readFileSync(new URL("../sample_data/qc_rouyn_noranda/litho.csv", import.meta.url), "utf8").split(/\r?\n/);
  assert.equal(head, "hole_id,from,to,lithology,description");
  assert.ok(lines.length > 100);
  setLithologyMeanings(null);
  assert.equal(label("V1"), "V1");
});

test("#5612 what a unit is recognized by is unchanged: the code, or the project's own name", () => {
  setLithologyMeanings(null);
  for (const [code, role] of [["OBN", "overburden"], ["FLT", "fault"], ["I6", "dyke"], ["SILBX", "breccia"], ["S5", "stratigraphic"]]) assert.equal(roleForLithology(code), role, code);
  const log = ["OBN", "FLT", "SILBX", "S5", "V1"].map((value) => ({ value }));
  const patterns = () => lithoPatternMap(log, (v) => label(v));
  assert.deepEqual(patterns(), { OBN: null, FLT: null, SILBX: 605, S5: null, V1: null });
  setLithologyMeanings({ S5: { code: "S5", desc: "Meta-siltstone" }, V1: { code: "V1", desc: "Meta-rhyolite flow" } });
  assert.deepEqual(patterns(), { OBN: null, FLT: null, SILBX: 605, S5: 616, V1: 720 });
  setLithologyMeanings(null);
});
