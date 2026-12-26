// TASKS.csv #5822 — the import window's north choices name the usual tool beside the north, not only in the tooltip. The labels reach tr() through a
// table, so i18n786 does not see them: checked here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AZIMUTH_REF_SHORT } from "../src/lib/azimuthRef.js";

test("#5822 gyro and compass are on the choices, in every language", () => {
  assert.equal(AZIMUTH_REF_SHORT.true, "True north (gyro)");
  assert.equal(AZIMUTH_REF_SHORT.magnetic, "Magnetic north (compass)");
  for (const l of ["es", "fr", "pt", "ar"]) {
    const d = JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    for (const k of Object.values(AZIMUTH_REF_SHORT)) assert.ok(d[k], `${l}: ${k}`);
  }
});
