// TASKS.csv #5000 (audit 32, GS-347) — a custom expression on a file skipped the reflectance conversion: bands 4000 and 2000 under the
// Sentinel-2 offset make a ratio of 3, but the same ratio typed as the custom b1/b2 gave 2, and the "Pixel values" control disappeared. The
// selected conversion now holds for a custom expression too, with an explicit "as stored" choice; the conversion used is saved with the
// index. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { evaluateIndex, fileEncodingFor } from "../src/lib/spectralIndices.js";

test("the conversion chosen for a file holds for a custom expression", () => {
  assert.equal(fileEncodingFor({ isCustom: true, fetchMode: false, sensorReflective: true, dnEnc: "s2offset" }), "s2offset");
  assert.equal(fileEncodingFor({ isCustom: false, fetchMode: false, sensorReflective: true, dnEnc: "s2offset" }), "s2offset");
  assert.equal(fileEncodingFor({ isCustom: true, fetchMode: false, sensorReflective: true, dnEnc: "auto" }), "auto");
});

test("'as stored' means no conversion, and only for a custom expression", () => {
  assert.equal(fileEncodingFor({ isCustom: true, fetchMode: false, sensorReflective: true, dnEnc: "raw" }), null);
  assert.equal(fileEncodingFor({ isCustom: false, fetchMode: false, sensorReflective: true, dnEnc: "raw" }), "auto");
});

test("fetched scenes and non-reflective sensors are not converted", () => {
  assert.equal(fileEncodingFor({ isCustom: true, fetchMode: true, sensorReflective: true, dnEnc: "s2offset" }), null);
  assert.equal(fileEncodingFor({ isCustom: true, fetchMode: false, sensorReflective: false, dnEnc: "s2offset" }), null);
});

test("b1 / b2 of 4000 and 2000 with the Sentinel-2 offset is 3, as the preset gives", () => {
  const bands = [Float32Array.of(4000), Float32Array.of(2000)];
  assert.ok(Math.abs(evaluateIndex(bands, { b1: 1, b2: 2 }, "b1 / b2", { encoding: "s2offset" }).values[0] - 3) < 1e-6);
  assert.equal(evaluateIndex(bands, { b1: 1, b2: 2 }, "b1 / b2").values[0], 2);
});

test("the dialog uses it, shows the control for a custom expression, and saves the conversion", () => {
  const m = fs.readFileSync(new URL("../src/components/SpectralIndexModal.jsx", import.meta.url), "utf8");
  assert.match(m, /fileEncodingFor\(\{ isCustom, fetchMode, sensorReflective: !!sens\.reflectance, dnEnc \}\)/);
  assert.match(m, /\{file && \(<>[\s\S]*\{sens\.reflectance && !file\.meta && \(/);
  assert.match(m, /isCustom && <option value="raw">/);
  assert.match(m, /\.\.\.\(encUsed \? \{ encoding: encUsed \} : \{\}\)/);
});
