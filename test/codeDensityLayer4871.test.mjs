// TASKS.csv #4871 (audit 24, GS-224) — the densities typed per code were one object for every layer: 2.0 typed for Weathering code A was
// taken by Lithology's own code A when the layer was switched, with no mapping made there. The entries are now kept per layer (a switch shows
// that layer's own, an empty one for a new layer, and the first layer's again on the way back). Pure helper plus the dialog's wiring.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { codeDensitiesOf, setCodeDensitiesOf, densityByCode } from "../src/lib/densityByCode.js";

test("two layers with the same code keep their own densities, and a round trip returns the first layer's", () => {
  let all = {};
  all = setCodeDensitiesOf(all, "weath", (p) => ({ ...p, A: 2 }));
  assert.deepEqual(codeDensitiesOf(all, "weath"), { A: 2 });
  assert.deepEqual(codeDensitiesOf(all, "litho"), {}, "Lithology's A takes nothing from Weathering's");
  const litho = densityByCode((c) => c.code, codeDensitiesOf(all, "litho"), null);
  assert.equal(litho.of({ code: "A" }), null);
  all = setCodeDensitiesOf(all, "litho", { A: 2.8 });
  assert.deepEqual(codeDensitiesOf(all, "litho"), { A: 2.8 });
  assert.deepEqual(codeDensitiesOf(all, "weath"), { A: 2 }, "back to Weathering: its own A");
});

test("an updater sees only its own layer's entries; the same empty object comes back for a layer with none", () => {
  const all = setCodeDensitiesOf({ weath: { A: 2 } }, "alt", (p) => { assert.deepEqual(p, {}); return { ...p, B: 2.6 }; });
  assert.deepEqual(all, { weath: { A: 2 }, alt: { B: 2.6 } });
  assert.equal(codeDensitiesOf(all, "litho"), codeDensitiesOf({}, "x"));
});

test("the dialog reads and writes the densities of the chosen layer", () => {
  const s = fs.readFileSync(new URL("../src/components/GradeTonnageModal.jsx", import.meta.url), "utf8");
  assert.match(s, /const codeDensity = codeDensitiesOf\(codeDensityAll, densityLayer\)/);
  assert.match(s, /setCodeDensityAll\(\(all\) => setCodeDensitiesOf\(all, densityLayer, upd\)\)/);
  assert.doesNotMatch(s, /const \[codeDensity, setCodeDensity\] = useState/);
});
