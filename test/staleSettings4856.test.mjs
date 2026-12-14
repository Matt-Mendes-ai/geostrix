// TASKS.csv #4856 — every setting a run reads is in the signature that marks its result out of date; the output buttons' state is not.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const m = readFileSync(new URL("../src/components/GradeEstimationModal.jsx", import.meta.url), "utf8");
const sig = m.match(/const settingsSig = JSON\.stringify\(\[(.*?)\]\);/)[1].replace(/\/\*.*?\*\//g, "").split(",").map((s) => s.trim());

test("#4856 the variogram's sill and range, the typed origin and the members' methods are in the signature", () => {
  for (const k of ["vgModel", "vgNugget", "vgSill", "vgRange", "originE", "originN", "originZ", "memberMethods", "memberCaps", "hgMin", "hgFactor", "searchRadius"]) assert.ok(sig.includes(k), k);
});
test("#4856 adding a derived model does not mark the result stale", () => {
  assert.ok(!sig.includes("addedKv") && !sig.includes("addedSupport"));
});
