// TASKS.csv #4993 (audit 32, GS-340) — band descriptions "Band 1" ... "Band 10" were read as micrometres: 1,000 to 10,000 nm, and the tab then hid
// the box to type the real list. A description's number is a wavelength only with a unit, in parentheses after a label, or alone; a list of
// band numbers (1..N or 0..N-1) is not wavelengths; the found list can always be replaced by hand. Made-up metadata.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { wavelengthsFromGdalMetadata } from "../src/lib/hyperspectral.js";

const desc = (arr) => arr.map((d) => ({ DESCRIPTION: d }));

test("Band 1 ... Band 10 are band numbers, not wavelengths", () => {
  assert.equal(wavelengthsFromGdalMetadata(desc(Array.from({ length: 10 }, (_, i) => `Band ${i + 1}`))), null);
  assert.equal(wavelengthsFromGdalMetadata(desc(Array.from({ length: 10 }, (_, i) => `B${i + 1}`))), null);
  assert.equal(wavelengthsFromGdalMetadata(desc(Array.from({ length: 10 }, (_, i) => String(i + 1)))), null);
  assert.equal(wavelengthsFromGdalMetadata(desc(Array.from({ length: 10 }, (_, i) => String(i)))), null);
});

test("Band 120 (2201.6), 2201.6 nm, 2.2016 um and a bare 2201.6 are wavelengths", () => {
  const w = (d) => wavelengthsFromGdalMetadata(desc([d, d, d]))?.[0];
  assert.equal(w("Band 120 (2201.6)"), 2201.6);
  assert.equal(w("2201.6 nm"), 2201.6);
  assert.equal(w("Band 120: 2201.6 nm"), 2201.6);
  assert.ok(Math.abs(w("2.2016 um") - 2201.6) < 1e-6);
  assert.equal(w("2201.6"), 2201.6);
  assert.equal(w("Band 120"), undefined);
});

test("an explicit wavelength item still wins", () => {
  const meta = [1, 2, 3].map((i) => ({ wavelength: String(2190 + 10 * i), DESCRIPTION: `Band ${i}` }));
  assert.deepEqual(wavelengthsFromGdalMetadata(meta), [2200, 2210, 2220]);
});

test("the tab keeps the typed list one click away when the file gave one", () => {
  const s = fs.readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8");
  assert.match(s, /!wl \|\| editWl \? wavelengths/); // #5927: the list's own page, from "⋯" once the file gave one
  assert.match(s, /setEditWl\(true\)/);
});
