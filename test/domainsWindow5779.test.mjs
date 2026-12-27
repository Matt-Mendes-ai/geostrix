// TASKS.csv #5779 (group 15) — Geochemical domains on one screen.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5779 Domains: the result is written only while it answers the choices on screen; the inputs are off while it runs", () => {
  const s = read("DomainsPanel");
  assert.match(s, /const choices = JSON\.stringify\(\[medium, k, symbols\]\);/);
  assert.match(s, /const fresh = !!result && !busy && !written && result\.of === choices && sameInputs\(result\.asked, surfaceSamples, surfaceElements\), dim = fresh \|\| written \? 1 : 0\.45;/);
  assert.match(s, /const write = \(\) => \{\n    if \(!fresh\) return;/);
  assert.match(s, /onClick: write, disabled: !fresh \}/);
  assert.equal(s.split("disabled={busy}").length - 1, 3, "the samples, k and each element");
  assert.ok(s.includes('title={tr("Enriched (median clr above all samples)")}'), "what enriched means, on the heading");
});
