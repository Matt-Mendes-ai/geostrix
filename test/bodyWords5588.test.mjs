// TASKS.csv #5588 — the intrusion card builds a top surface: it says so, and no volume to the box floor is given as the body's.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BODIES } from "../src/modules/viewer/guided/guidedTools.js";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("the card promises a surface, in five languages", () => {
  assert.match(BODIES.sentence, /top surface.*not a solid/);
  assert.doesNotMatch(BODIES.line + BODIES.sentence, /solid shape/);
  for (const l of ["es", "pt", "fr", "ar"]) { const d = JSON.parse(read(`locales/${l}.json`)); for (const s of [BODIES.line, BODIES.sentence]) assert.ok(d[s], `${l}: ${s}`); }
});

test("a dyke or breccia run gives no volume under its top", () => {
  const s = read("modules/viewer/modellingRuns.js");
  assert.match(s, /bodyRun = specs\.length === 1 && \(specs\[0\]\.type === "dyke" \|\| specs\[0\]\.type === "breccia_body"\)/);
  assert.match(s, /!\(bodyRun && v\.name === lowestOpen\?\.unit\)/);
});
