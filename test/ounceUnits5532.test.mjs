// TASKS.csv #5532 — a gold column in ounces per ton could only be imported as ppm, % or ppb. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { convertUnit, importStoreUnit } from "../src/lib/geochem.js";
import { headerUnit, needsUnit, ounceOptions, storedUnit, keptElement, ounceStored } from "../src/lib/assayCells.js";
import { seedFromProject } from "../src/lib/assayReimport.js";

const src = (p) => fs.readFileSync(new URL("../" + p, import.meta.url), "utf8");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} != ${b}`);

test("#5532 both ounces convert, to g/t", () => {
  near(convertUnit(1, "oz/st", "ppm"), 34.2857);
  near(convertUnit(1, "oz/tonne", "ppm"), 31.1035);
  near(convertUnit(0.5, "oz/st", "ppb"), 17142.857143);
});

test("#5532 a header that says only oz/t still asks, and the picked ton is stored as ppm with the file's unit kept", () => {
  const e = { symbol: "Au", header: "Au_oz/t", unit: "ppm" };
  assert.ok(headerUnit(e.header).unknown);
  assert.ok(needsUnit(e));
  assert.deepEqual(ounceOptions("Au"), ["oz/st", "oz/tonne"]);
  assert.deepEqual(ounceOptions("Cu"), []);
  const picked = { ...e, unit: "oz/st", unitChosen: true };
  assert.equal(importStoreUnit(picked), "ppm");
  assert.equal(storedUnit("oz/tonne"), "ppm");
  assert.equal(storedUnit("ppb"), "ppb");
  assert.deepEqual(keptElement(picked), { ...picked, unit: "ppm", fileUnit: "oz/st" });
  const plain = { symbol: "Cu", header: "Cu_pct", unit: "%" };
  assert.equal(keptElement(plain), plain);
});

test("#5532 the next import of the same column is read in the same ounce, not as ppm", () => {
  const project = [keptElement({ symbol: "Au", header: "Au_oz/t", unit: "oz/st", unitChosen: true })];
  const { elements } = seedFromProject([{ symbol: "Au", header: "Au_oz/t", unit: "ppm", checked: true }], project, ["Au_oz/t"]);
  assert.equal(elements[0].unit, "oz/st");
  assert.equal(elements[0].unitChosen, true);
});

test("#5532 both import dialogs offer it, and the commit stores the converted unit", () => {
  for (const f of ["src/components/AssayImportModal.jsx", "src/components/SurfaceImportModal.jsx"]) assert.match(src(f), /ounceOptions\(e\.symbol\)/, f);
  const gm = src("src/modules/GeochemModule.jsx");
  assert.equal(gm.match(/\.map\(keptElement\)/g)?.length, 2);
  assert.equal(gm.match(/\.\.\.ounceStored\(chosen\)/g)?.length, 2); // every '|| e.unit' target of an ounce column is ppm
  assert.deepEqual(ounceStored([{ symbol: "Au", unit: "oz/st" }, { symbol: "Cu", unit: "%" }]), [["Au", "ppm"]]);
});
