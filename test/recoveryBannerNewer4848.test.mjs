import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const KEY = "Newer GeoStrix (format {newer}): Save asks first.";

test("the recovery banner's newer-GeoStrix sentence is in the interface language", () => {
  const app = read("../src/App.jsx");
  assert.ok(app.includes(`{recovery.newer ? \` \${tr("${KEY}", { newer: recovery.newer })}\` : ""}`));
  assert.ok(!app.includes("newer GeoStrix (project format"), "no English template left");
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const text = JSON.parse(read(`../src/locales/${lang}.json`))[KEY];
    assert.ok(text && text !== KEY && text.includes("{newer}"), lang);
  }
});
