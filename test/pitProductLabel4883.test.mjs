// TASKS.csv #4883 (Codex audit 25, GS-235) — a product shell's price was labelled per metal unit, and its mass yield exported as recovery
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pitSettingsCells } from "../src/lib/pitShell.js";
import { shellPriceLabel } from "../src/lib/pitForm.js";

const product = { priceBasis: "product", price: 100, priceUnit: "dmtu", recovery: 65, typedCutoff: 55, refGrade: 62, adjPerUnit: 1.5, miningCost: 3, processingCost: 8, density: 3.2, slopeDeg: 45 };

test("the label follows the basis, not the metal picker", () => {
  const metal = { unit: "t" };
  assert.equal(shellPriceLabel(product, metal, "Fe"), "$/dmt");
  assert.equal(shellPriceLabel({ priceUnit: "lb" }, metal, "Cu"), "$/lb");
  assert.equal(shellPriceLabel(null, null, null), "");
});

test("the CSV cells say what a product shell was priced with", () => {
  const c = pitSettingsCells(product);
  assert.deepEqual([c.price_basis, c.price_unit, c.mass_yield_pct, c.typed_cutoff, c.reference_grade, c.premium_per_unit], ["product", "$/dmt", 65, 55, 62, 1.5]);
  assert.ok(!("recovery_pct" in c));
  const m = pitSettingsCells({ ...product, priceBasis: undefined, priceUnit: "lb" });
  assert.deepEqual([m.recovery_pct, m.price_unit, m.mass_yield_pct, m.price_basis, m.reference_grade], [65, "lb", undefined, undefined, undefined]);
});

test("Nested pits shows both", () => {
  const n = fs.readFileSync("src/components/NestedPitsPane.jsx", "utf8");
  assert.match(n, /const priceLabel = shellPriceLabel\(inputs, metal, element\);/);
  assert.match(n, /inputs\.priceBasis === "product" \? tr\("mass yield"\) : tr\("recovery"\)/);
});
