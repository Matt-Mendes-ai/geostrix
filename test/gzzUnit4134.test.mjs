// TASKS.csv #4134 — the Gzz survey method's unit read "Eö" while a derivative in Eötvös reads "E" (filterOutputUnits): one label, "E", and a
// project saved with "Eö" reads "E" when it is opened.
import test from "node:test";
import assert from "node:assert/strict";
import { SURVEY_METHODS, surveysFromFile } from "../src/lib/geophysSurveys.js";
import { filterOutputUnits } from "../src/lib/gridFilters.js";
import { fieldsFromPayload } from "../src/lib/projectFields.js";

test("#4134: Gzz is in E, the unit a vertical derivative in Eötvös gets", () => {
  assert.equal(SURVEY_METHODS.grav_gzz.units, "E");
  assert.equal(filterOutputUnits("vd1", "mGal", "E").units, SURVEY_METHODS.grav_gzz.units);
});

test("#4134: a saved survey in 'Eö' opens in 'E'; other surveys are left as they were", () => {
  const saved = { "a.csv": { method: "grav_gzz", units: "Eö" }, "b.csv": { method: "grav", units: "mGal" } };
  const out = surveysFromFile(saved);
  assert.deepEqual(out, { "a.csv": { method: "grav_gzz", units: "E" }, "b.csv": { method: "grav", units: "mGal" } });
  const clean = { "b.csv": { method: "grav", units: "mGal" } };
  assert.equal(surveysFromFile(clean), clean, "nothing to change: the same object");
  assert.deepEqual(surveysFromFile(undefined), {});
  assert.deepEqual(fieldsFromPayload({ geophysSurveys: saved }).geophysSurveys, out, "opening a project file does it");
});
