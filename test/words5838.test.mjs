// TASKS.csv #5838 — one word per thing: Spanish says "ensaye" for an assay (351 times; "Ensayo" 6), Portuguese "padrão" for a lithology pattern
// ("hachura" is kept for a hatch fill).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));

test("#5838 Spanish says ensaye, never ensayo, in the app and the manual", () => {
  for (const f of ["src/locales/es.json", "scripts/manual/locales/es.json"]) assert.deepEqual(Object.values(read(f)).filter((v) => /\bensayos?\b/i.test(v)), [], f);
});

test("#5838 Portuguese: a pattern is a padrão", () => {
  const pt = read("src/locales/pt.json");
  assert.deepEqual(Object.entries(pt).filter(([k, v]) => /\bpatterns?\b/i.test(k) && /hachura/i.test(v)), []);
});
