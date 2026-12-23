// TASKS.csv #5492 / #5493 — what the panel says of an inversion's engine report (the engine's own tests: python-sidecar/tests/test_potential.py).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { modelLostShares, resultToVoxelModel, trueDeclination } from "../src/lib/inversion.js";
import { remanenceText } from "../src/lib/geophysDirectionText.js";
import { useDictionary } from "../src/lib/i18n.js";
import { blockModelCsvTextSync } from "../src/lib/blockModelExport.js";
import { tensorFromCells, ubcModelText, UBC_NODATA } from "../src/lib/modelExport.js";
import { blockModelToVtk } from "../src/lib/vtkExport.js";

const lost = (aboveGround, outside, overlapOrThin) => ({ lost: { aboveGround, outside, overlapOrThin } });

test("#5492 what of a block model is not modelled: each cause named only when it is one", () => {
  assert.deepEqual(modelLostShares(lost(0.31, 0, 0)), { aboveGround: 31 });
  assert.deepEqual(modelLostShares(lost(0, 0.5, 0.001)), { outside: 50 });
  assert.deepEqual(modelLostShares(lost(0.005, 0, 0.5)), { overlapOrThin: 50 });
  assert.deepEqual(modelLostShares(lost(0.2, 0.3, 0)), { aboveGround: 20, outside: 30 });
  assert.deepEqual(modelLostShares(lost(0.05, 0.04, 0)), {}, "under 10 % in all: nothing");
  assert.deepEqual(modelLostShares({ lost: null }), {});
  assert.deepEqual(modelLostShares(null), {});
  const s = fs.readFileSync(new URL("../src/components/InversionPanel.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(s, /the rest is above the terrain or outside/);
});

test("#5493 directions that cancel: no angle, no verdict; a coherent reversed body keeps its own", () => {
  const none = { inclination: null, declinationGrid: null, cells: 2, consistency: 0.11, angleToInducingField: null };
  assert.equal(remanenceText(none, 1.6), null);
  assert.equal(trueDeclination(null, 1.6), null, "not 358.4");
  assert.match(remanenceText({ inclination: -75, declinationGrid: 198, cells: 40, consistency: 0.92, angleToInducingField: 180 }, 0), /Nearly opposite/);
});

test("#5493 a cell without magnetization has no direction in the model or its exports", () => {
  for (const blank of [0, 1]) {
    const at = (v) => [0, 1].map((i) => (i === blank ? null : v));
    const m = resultToVoxelModel({ method: "mag", magModel: "vector", cells: { value: [0, 1].map((i) => (i === blank ? 0 : 0.02)), x: [0, 25], y: [0, 0], z: [0, 0], dx: [25, 25], dy: [25, 25], dz: [25, 25], support: [1, 1], inc: at(-19.3), dec: at(91.6) } }, { surveyName: "s" });
    assert.deepEqual([m.cells[1 - blank].inc, m.cells[1 - blank].dec, m.cells[blank].inc, m.cells[blank].dec], [-19.3, 91.6, undefined, undefined]);
    const [head, ...rows] = blockModelCsvTextSync(m).trim().split(/\r?\n/).map((l) => l.split(","));
    const col = head.indexOf("INC_DEG");
    assert.ok(col > 0 && head[col + 1] === "DEC_GRID_DEG", head.join());
    assert.deepEqual([rows[1 - blank][col], rows[blank][col] ?? "", rows[blank][col + 1] ?? ""], ["-19.3", "", ""], "blank in the CSV, not 0");
    const ubc = ubcModelText(m.cells, tensorFromCells(m.cells), "inc").trim().split("\n").map(Number);
    assert.deepEqual([ubc[1 - blank], ubc[blank]], [-19.3, UBC_NODATA]);
    const vtk = new TextDecoder("latin1").decode(blockModelToVtk(m).bytes);
    assert.match(vtk, /SCALARS INC_DEG float 1/);
  }
});

test("#5496 the direction verdict is whole sentences in every language, no English left in it", () => {
  const cases = [[180, 0.92], [60, 0.9], [20, 0.5], [8, 0.9]].map(([angleToInducingField, consistency]) => ({ inclination: -75, declinationGrid: 198, cells: 40, consistency, angleToInducingField }));
  const english = cases.map((c) => remanenceText(c, 0));
  assert.equal(english[2], "The 40 strongest cells: inclination -75°, declination 198° (true north), 20° from the inducing field. Somewhat off today's field: some remanence is possible. The cells' directions scatter (consistency 0.50 of 1): a rough direction.");
  assert.equal(new Set(english).size, 4);
  try {
    for (const l of ["es", "pt", "fr", "ar"]) {
      useDictionary(l, JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")));
      cases.forEach((c, i) => {
        const said = remanenceText(c, 0);
        assert.doesNotMatch(said, /[{}]|\b(field|the|today's|cells|remanence|undefined|null)\b/, `${l}: ${said}`);
        assert.ok(said.includes("-75°") && said.includes("198°") && said.split(/[.] /).length === english[i].split(/[.] /).length, `${l}: ${said}`);
      });
    }
  } finally { useDictionary("en", null); }
});
