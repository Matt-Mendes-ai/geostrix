// TASKS.csv #5469 — each band's wavelength keeps its own unit; a list that mixes µm and nm without saying so is refused, by band.
import test from "node:test";
import assert from "node:assert/strict";
import { wavelengthsFromGdalMetadata, parseWavelengths } from "../src/lib/hyperspectral.js";

const meta = (list) => list.map((wavelength) => ({ wavelength }));

test("#5469 a unit written in the band's own wavelength item is read", () => {
  assert.deepEqual(wavelengthsFromGdalMetadata(meta(["2.12 um", "2130 nm", "2.14 µm", "2150"])), [2120, 2130, 2140, 2150]);
  assert.deepEqual(wavelengthsFromGdalMetadata([{ wavelength: "2.12", wavelength_units: "Micrometers" }, { wavelength: "2130", wavelength_units: "Nanometers" }]), [2120, 2130]);
  assert.deepEqual(wavelengthsFromGdalMetadata(meta(["2.12", "2.13"])), [2120, 2130]);
});

test("#5469 bare numbers under 20 beside numbers over 300 are refused, and the bands named", () => {
  assert.throws(() => wavelengthsFromGdalMetadata(meta(["2.12", "2.13", "2140", "2150"])), /bands 1, 2\b/i);
  assert.throws(() => parseWavelengths("2.12, 2.13, 2140, 2150"), /bands 1, 2\b/i);
  assert.throws(() => parseWavelengths("wavelength = { 2140, 2.15 }"), /bands 2\b/i);
});

test("#5469 a pasted list and a .hdr: units per entry, and the header's own unit line", () => {
  assert.deepEqual(parseWavelengths("2.12 um, 2130 nm, 2.14um"), [2120, 2130, 2140]);
  assert.deepEqual(parseWavelengths("ENVI\nwavelength units = Micrometers\nwavelength = {\n 2.12, 2.13 }"), [2120, 2130]);
  assert.deepEqual(parseWavelengths("wavelength units = Nanometers\nwavelength = { 2120, 2130 }"), [2120, 2130]);
  assert.deepEqual(parseWavelengths("381.0, 388.4 395.8"), [381, 388.4, 395.8]);
  assert.deepEqual(parseWavelengths("nothing here"), []);
});
