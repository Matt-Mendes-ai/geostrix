// TASKS.csv #4867 (audit 24, GS-220) — the shares of the metal (beyond the samples, #2417; from a picked log, #2721) were summed as grade x
// VOLUME: two 1 m³ blocks at 1 ppm with densities 1 and 4, the denser one beyond the samples and filled from the log, read 50 % and 50 % though
// it holds 4 of the 5 g (80 %). With a density per block they are now grade x tonnes; the support columns (interpolated, one hole) stay
// shares of the volume; a row with no tonnes keeps the volume proxy. Synthetic blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { gradeTonnageTable } from "../src/lib/gradeTonnage.js";

const light = { x: 0.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, support: "interpolated", fromLog: 0 };
const dense = { x: 1.5, y: 0.5, z: 0.5, dx: 1, dy: 1, dz: 1, value: 1, support: "extrapolated", beyond: true, fromLog: 1 };
const rho = (c) => (c.x < 1 ? 1 : 4);
const opts = { cutoffs: [0], unit: "ppm", beyondKnown: true, logKnown: true };

test("with a density per block the metal shares are by tonnes: 80 % beyond the samples and from the log", () => {
  const [r] = gradeTonnageTable([light, dense], { ...opts, densityOf: rho });
  assert.equal(r.tonnes, 5);
  assert.ok(Math.abs(r.metal - 5) < 1e-12, String(r.metal));
  assert.ok(Math.abs(r.beyondShare - 0.8) < 1e-12, String(r.beyondShare));
  assert.ok(Math.abs(r.logShare - 0.8) < 1e-12, String(r.logShare));
  assert.equal(r.interpolatedShare, 0.5, "support stays a share of the volume");
  // the dialog's warning (more than 10 % of the metal beyond the samples) reads the corrected share
  assert.ok(r.beyondShare > 0.1);
});

test("the light block flagged instead: 20 %, not 50 %", () => {
  const [r] = gradeTonnageTable([{ ...light, beyond: true, fromLog: 1 }, { ...dense, beyond: false, fromLog: 0 }], { ...opts, densityOf: rho });
  assert.ok(Math.abs(r.beyondShare - 0.2) < 1e-12 && Math.abs(r.logShare - 0.2) < 1e-12, `${r.beyondShare} ${r.logShare}`);
});

test("one density for every block, or none: the shares are the same by volume (unchanged)", () => {
  const [one] = gradeTonnageTable([light, dense], { ...opts, density: 2.5 });
  assert.equal(one.beyondShare, 0.5);
  const [none] = gradeTonnageTable([light, dense], { ...opts, densityOf: () => null });
  assert.equal(none.volumeOnly, true);
  assert.equal(none.beyondShare, 0.5);
});
