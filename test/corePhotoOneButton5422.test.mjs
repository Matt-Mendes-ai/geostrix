// TASKS.csv #5422 — the Add button reads right for one photo, in every language.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("one photo has its own label", () => {
  assert.match(read("src/components/CorePhotosDialog.jsx"), /tr\(rep\.ok === 1 \? "Add 1 photo" : "Add \{n\} photos", \{ n: rep\.ok \}\)/);
  for (const lang of ["ar", "es", "fr", "pt"]) {
    const dict = JSON.parse(read(`src/locales/${lang}.json`));
    assert.ok(dict["Add 1 photo"] && dict["Add 1 photo"] !== "Add 1 photo" && !dict["Add 1 photo"].includes("{n}"), lang);
  }
});
