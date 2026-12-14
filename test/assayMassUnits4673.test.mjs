// TASKS.csv #4673 (Codex audit 07, GS-46) — 'Fe_mg/kg' was suggested as % (x10,000) and 'Au (µg/kg)' as ppm (x1,000): only ppm / ppb / g/t / % were
// read from a header. Every mass-over-mass unit is read before the element's default, and one GeoStrix does not read waits for a choice.
import test from "node:test";
import assert from "node:assert/strict";
import { inferUnit, pickElementColumns, convertUnit, unitAssumed, oxideUnit } from "../src/lib/geochem.js";
import { headerUnit, unitsNeeded, repointed } from "../src/lib/assayCells.js";
import { seedFromProject } from "../src/lib/assayReimport.js";

const UNITS = {
  ppm: ["Fe_mg/kg", "Fe (mg/kg)", "Fe_mg_kg", "Cu_µg/g", "Cu_ug/g", "Cu_μg_g", "Fe mg kg-1", "Fe (mg kg⁻¹)", "Fe_mg per kg", "Au_g/t", "Au (g/t)", "Au_g_t", "Au g per tonne", "Au_g/tonne", "Au_g/dmt", "Au_gpt", "AUGPT", "Cu_ppm", "Au_g/t_FA", "SiO2_mg/kg"],
  ppb: ["Au (µg/kg)", "Au_ug/kg", "Au (μg/kg)", "Au_ug_kg", "Au_ng/g", "Au_mg/t", "Au_ppb", "AUPPB"],
  "%": ["Fe_pct", "Fe (%)", "Fe_wt%", "FEPC"],
};
const symbolOf = (h) => (/^SiO2/.test(h) ? "Si" : /^au/i.test(h) ? "Au" : /^cu/i.test(h) ? "Cu" : "Fe");

test("#4673 every stated mass unit is read before the element's default, for small and large values", () => {
  for (const [unit, headers] of Object.entries(UNITS)) for (const h of headers) {
    assert.equal(inferUnit(h, symbolOf(h)), unit, h);
    assert.ok(!unitAssumed(h), h);
    if (/^SiO2|GPT$|PPB$|PC$/.test(h)) continue;
    for (const v of [5, 250000]) {
      const [e] = pickElementColumns([h], [{ [h]: v }]);
      assert.equal(e.unit, unit, `${h} = ${v}`);
      assert.equal(convertUnit(v, e.unit, "ppm"), unit === "ppb" ? v / 1000 : unit === "%" ? v * 10000 : v, `${h} = ${v} in ppm`);
    }
  }
  assert.equal(oxideUnit("SiO2_mg/kg"), "ppm");
  assert.equal(oxideUnit("SiO2"), "%");
});

test("#4673 a unit that is not read waits for a choice", () => {
  const UNKNOWN = ["Au_oz/t", "Au (oz/ton)", "Au_opt", "Ag_oz", "Au_ozt", "Cu_kg/t", "Cu_g/kg", "Au_ug/t", "Au_ug/L", "Cu (mg/L)", "U_ppt", "Cu_lb/t", "Cu_lbs/t", "Au_ounces/t", "Au_g/st", "Au_oz/dmt", "AUOZ/T", "AuOPT", "AGOZ"];
  for (const h of UNKNOWN) {
    assert.ok(headerUnit(h)?.unknown, h);
    assert.ok(!unitAssumed(h), h);
    const el = { symbol: "Au", header: h, unit: "ppm", checked: true };
    assert.deepEqual(unitsNeeded([el]), [el], h);
    assert.deepEqual(unitsNeeded([{ ...el, unitChosen: true }]), [], h);
    assert.deepEqual(unitsNeeded([{ ...el, checked: false }]), [], h);
  }
  // element names and ordinary headers that only look like it
  for (const h of ["Mg_ppm", "Mg (%)", "Mg_kg", "Au", "Pt", "Ag_FA", "Au_ICP_OES", "Hg_t", "C_pct", "Au_FA_AA"]) assert.ok(!headerUnit(h)?.unknown, h);
});

test("#4673 an ounces column is never the over-limit or joined column, nor chosen over one that is read", () => {
  const rows = [{ Au_ppm: 100, "Au_oz/t": 3.5 }, { Au_ppm: 100, "Au_oz/t": 4 }, { Au_ppm: 2, "Au_oz/t": "" }];
  const [au] = pickElementColumns(["Au_oz/t", "Au_ppm"], rows);
  assert.equal(au.header, "Au_ppm");
  assert.equal(au.overLimit, null);
  assert.equal(au.methodCols, undefined);
  const [only] = pickElementColumns(["Au_oz/t"], rows);
  assert.equal(only.header, "Au_oz/t");
});

test("#4673 pointing an element at another column takes that column's unit, and drops a choice for an unread one", () => {
  const e = { symbol: "Au", header: "Au_oz/t", unit: "ppm" };
  assert.deepEqual(repointed(e, "Au_ppb"), { ...e, header: "Au_ppb", unit: "ppb" });
  assert.deepEqual(repointed({ ...e, header: "Au_ppm", unitChosen: true }, "Au_oz/t"), { ...e, header: "Au_oz/t", unitChosen: false });
  assert.deepEqual(repointed({ ...e, header: "Au", unit: "%", unitChosen: true }, "Au_FA"), { ...e, header: "Au_FA", unit: "%", unitChosen: true });
});

test("#4673 'as last time' does not bring back a unit that was only guessed; a picked unit stays", () => {
  const elements = [{ symbol: "Fe", header: "Fe_ICP", unit: "%", checked: true }];
  const headers = ["Fe_mg/kg", "Fe_ICP"];
  const guessed = seedFromProject(elements, [{ symbol: "Fe", header: "Fe_mg/kg", unit: "%" }], headers);
  assert.equal(guessed.elements[0].unit, "ppm");
  assert.equal(guessed.seeded[0].unit, "ppm");
  const picked = seedFromProject(elements, [{ symbol: "Fe", header: "Fe_mg/kg", unit: "%", unitChosen: true }], headers);
  assert.equal(picked.elements[0].unit, "%");
  const added = seedFromProject([], [{ symbol: "Au", header: "Au (µg/kg)", unit: "ppm" }], ["Au (µg/kg)"]);
  assert.equal(added.elements[0].unit, "ppb");
});
