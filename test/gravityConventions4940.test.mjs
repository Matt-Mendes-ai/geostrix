// TASKS.csv #4940 (Codex audit 29, GS-292) — the gravity reductions named their surveys by the source alone: a WGS84 run and a GRS67 run of the same
// readings both made "<survey> — free-air anomaly" (and the same Bouguer name), so the comparison run replaced the first result without a word.
// A GRS67 run's surveys now say so in their names (a WGS84 run keeps the names it always had), and each survey records its source and normal
// gravity; a rerun with the same convention still replaces its own result. Synthetic names.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { conventionSuffix } from "../src/lib/gravityReduction.js";

// the box's naming, as GravityReductionBox builds it
const names = (survey, o) => {
  const conv = conventionSuffix(o);
  return { freeAir: `${survey} — free-air anomaly${conv}`, bouguer: (o.correction === "topo" ? `${survey} — Bouguer anomaly (ρ ${o.density}, terrain)` : `${survey} — Bouguer anomaly (ρ ${o.density}, plate)`) + conv };
};

test("WGS84 and GRS67 runs of one survey make different surveys", () => {
  const w = names("Grav A", { input: "observed", normal: "wgs84", correction: "plate", density: 2670 });
  const g = names("Grav A", { input: "observed", normal: "grs67", correction: "plate", density: 2670 });
  assert.notEqual(w.freeAir, g.freeAir);
  assert.notEqual(w.bouguer, g.bouguer);
  assert.match(g.freeAir, /GRS67/);
  assert.match(g.bouguer, /GRS67/);
});

test("a WGS84 run keeps its old names, and a free-air input has no normal gravity to name (the controls)", () => {
  assert.equal(conventionSuffix({ input: "observed", normal: "wgs84" }), "");
  assert.equal(conventionSuffix({ input: "freeair", normal: "grs67" }), "");
  assert.equal(names("Grav A", { input: "observed", normal: "wgs84", correction: "topo", density: 2600 }).freeAir, "Grav A — free-air anomaly");
});

test("wired: the box ends its names with the convention and records the source and convention", () => {
  const box = readFileSync(new URL("../src/components/GravityReductionBox.jsx", import.meta.url), "utf8");
  assert.match(box, /const conv = conventionSuffix\(\{ input, normal \}\);/);
  assert.match(box, /const faName = `\$\{survey\} — \$\{tr\("free-air anomaly"\)\}\$\{conv\}`;/);
  assert.match(box, /\) \+ conv;/);
  assert.match(box, /updateGeophysSurvey\(faName, \{ method: "grav_fa", units: "mGal", ...from \}\)/);
  assert.match(box, /updateGeophysSurvey\(bName, \{ method: "grav", units: "mGal", ...from \}\)/);
});
