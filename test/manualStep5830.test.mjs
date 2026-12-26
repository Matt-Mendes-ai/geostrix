// TASKS.csv #5830 — the import step's English changed and its es / fr / pt / ar sentence stayed under the old words: the manual showed it in English.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("#5830 the Dip sign step is translated in the manual, under the Help's own words", () => {
  const step = "Leave Dip sign at Negative = down. Press Import.";
  assert.ok(read("src/help/pages/data.js").includes(JSON.stringify(step)));
  for (const l of ["es", "fr", "pt", "ar"]) assert.match(JSON.parse(read(`scripts/manual/locales/${l}.json`))[step] || "", /Dip sign.*Import/, l);
  for (const dir of ["es", "fr", "pt-br", "ar"]) assert.ok(!read(`website/${dir}/help/strixviewer/import-drillholes.html`).includes(`lang="en">${step}`), dir);
});
