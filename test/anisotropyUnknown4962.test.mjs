// TASKS.csv #4962 — follow-up to #4862: with collars that have no dip and no survey the Variogram tool rightly offers no flat search, but its
// anisotropy note said "The holes are inclined…", which the data does not say: their attitude is unknown. anisotropyFromFits now tells the
// two apart (unknownAttitude), and the note says the attitudes are not all measured; measured inclined holes keep the inclined wording.
// Synthetic collars (DH-23-00n).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { anisotropyFromFits } from "../src/lib/estimateMemory.js";
import { holeAttitudes, attitudeOf } from "../src/lib/variogram.js";

const fits = [{ range: 20, rSquared: 0.9 }, { range: 200, rSquared: 0.9 }];
const collars = (dip) => Array.from({ length: 4 }, (_, i) => ({ hole_id: `DH-23-00${i + 1}`, dip }));

test("no dip and no survey: unknown, not inclined, and no flat search", () => {
  const an = anisotropyFromFits(...fits, attitudeOf(holeAttitudes(collars(undefined), [])));
  assert.equal(an.flat, false);
  assert.equal(an.unknownAttitude, true);
  assert.equal(an.inclined, false);
});

test("measured inclined holes keep the inclined wording; measured vertical holes get the flat search (the controls)", () => {
  const inc = anisotropyFromFits(...fits, attitudeOf(holeAttitudes(collars(-60), [])));
  assert.equal(inc.inclined, true); assert.equal(inc.unknownAttitude, false); assert.equal(inc.flat, false);
  const ver = anisotropyFromFits(...fits, attitudeOf(holeAttitudes(collars(-90), [])));
  assert.equal(ver.flat, true); assert.equal(ver.unknownAttitude, false);
  assert.equal(anisotropyFromFits(...fits).flat, true); // the old call (vertical by default) is unchanged
});

test("wired: the modal says the attitudes are not all measured, in every language", () => {
  const s = readFileSync(new URL("../src/components/VariogramModal.jsx", import.meta.url), "utf8");
  assert.match(s, /an\.unknownAttitude && an\.ratio >= 2 \? tr\("Hole attitudes not all measured: no flat search\."\)/);
  for (const l of ["es", "pt", "fr", "ar"]) {
    const j = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    assert.ok(j["Hole attitudes not all measured: no flat search."], l);
  }
});
