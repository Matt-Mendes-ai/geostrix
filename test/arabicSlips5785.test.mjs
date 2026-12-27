// TASKS.csv #5785 — in Arabic the plan's scale bar read "m 50", and the surface plan map drew an English sentence on its canvas. A length with its unit is set left to right,
// and a message goes in the page through the dictionary; the canvas holds only what an exported figure carries (its text stays English).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const plan = read("../src/components/MapsPlanView.jsx"), surface = read("../src/components/SurfacePlanMap.jsx");

test("#5785 the plan's scale bar label is left to right", () => {
  assert.match(plan, /<span dir="ltr">\{sb\.label\}<\/span>/);
});

test("#5785 the surface plan map draws no sentence on its canvas: it is in the page, translated", () => {
  const drawn = [...surface.matchAll(/fillText\("([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(drawn, ["N", "0"]);
  assert.match(surface, /\{extent \? <canvas [^>]*(?:=>[^>]*)*\/> : <div dir="auto"[^>]*>\{tr\("No surface samples with coordinates\."\)\}<\/div>\}/);
  for (const l of ["ar", "es", "fr", "pt"]) { const t = JSON.parse(read(`../src/locales/${l}.json`))["No surface samples with coordinates."]; assert.ok(t && !/surface samples/.test(t), l); }
});
