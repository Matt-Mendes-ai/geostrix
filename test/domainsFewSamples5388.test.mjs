// TASKS.csv #5388 — Geochemical domains says which is missing: samples, or elements.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { domainsShort, MIN_SAMPLES } from "../src/lib/domainsShort.js";

test("#5388 too few samples is said as samples, too few elements as elements", () => {
  assert.equal(domainsShort(5, 3), "samples");
  assert.equal(domainsShort(1, 40), "elements");
  assert.equal(domainsShort(0, 0), "samples"); // no samples: no element is 'covered' either, the samples are the cause
  assert.equal(domainsShort(2, MIN_SAMPLES), "");
  assert.equal(MIN_SAMPLES, 6);
});

test("#5388 the panel's button and hint use it, in every language", () => {
  const m = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.match(m, /const tooFew = domainsShort\(symbols\.length, subset\.length\);/);
  assert.match(m, /const short = tooFew === "samples" \? tr\("Needs \{n\} samples\.", \{ n: MIN_SAMPLES \}\) : tooFew \? tr\("Choose at least two elements\."\) : "";[\s\S]*disabled: busy \|\| !!tooFew \}[\s\S]*hint: result \? why : short/);
  for (const l of ["es", "fr", "pt", "ar"]) {
    const d = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));
    assert.ok(d["Needs {n} samples."], l);
  }
});
