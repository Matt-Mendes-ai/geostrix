// TASKS.csv #4230 (Kendal review) — the guided Grade model's cut-off landed just above the detection floor when many results were stored at the half-limit:
// the split fell between that spike and everything else. The split is now read from the results above the file's censoring floor. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { autoGradeShell } from "../src/lib/auto/autoGradeShell.js";

const rng = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
// six vertical holes 40 m apart, 2 m samples; `floorShare` of them below detection (stored at 0.0025, half a 0.005 limit), a background about 0.02 and a
// higher group about 0.8 in the upper part of each hole
function censored(floorShare, seed = 5) {
  const r = rng(seed), collars = [], samples = [];
  for (let h = 0; h < 6; h++) {
    const hole_id = `DH-23-00${h + 1}`, x = (h % 3) * 40, y = Math.floor(h / 3) * 40;
    collars.push({ hole_id, x, y, z: 0, azimuth: 0, dip: 90, length: 300 });
    for (let d = 0; d < 300; d += 2) {
      const high = d < 60, v = r() < floorShare && !high ? 0.0025 : Math.max(0.005, Number((10 ** ((high ? Math.log10(0.8) : Math.log10(0.02)) + 0.3 * gauss(r))).toPrecision(2)));
      samples.push({ hole_id, from: d, to: d + 2, x, y, z: -d - 1, value: v });
    }
  }
  return { collars, samples };
}

test("#4230 a floor holding four in ten of the results: the cut-off is read from the grades above it, well clear of the limit", () => {
  const { collars, samples } = censored(0.5);
  const r = autoGradeShell({ collars, samples, unit: "g/t" });
  assert.equal(r.ok, true, JSON.stringify(r.verdict));
  assert.ok(r.values.cutoff > 0.05, `cut-off ${r.values.cutoff}: not at the floor`);
  assert.ok(r.notes.some((n) => /% of the samples are on the detection floor \(0\.0025 g\/t\): the cut-off is read from the rest\./.test(n)), JSON.stringify(r.notes));
});

test("#4230 with no floor the split is as before and nothing is said about one", () => {
  const { collars, samples } = censored(0);
  const r = autoGradeShell({ collars, samples, unit: "g/t" });
  assert.equal(r.ok, true);
  assert.ok(r.values.cutoff > 0.05);
  assert.ok(!r.notes.some((n) => /detection floor/.test(n)));
});

test("#4230 nearly everything on the floor: too few grades to split, said", () => {
  const samples = [];
  for (let h = 0; h < 4; h++) for (let d = 0; d < 100; d += 2) samples.push({ hole_id: `DH-23-01${h}`, from: d, to: d + 2, x: h * 30, y: 0, z: -d, value: d === 50 ? 0.3 : 0.0025 });
  const r = autoGradeShell({ collars: [], samples, unit: "g/t" });
  assert.equal(r.ok, false);
  assert.ok(r.verdict.some((p) => /Only 4 samples above the detection floor/.test(p)), JSON.stringify(r.verdict));
});
