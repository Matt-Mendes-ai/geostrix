// TASKS.csv #5706 (Main, 2026-12-25) — "Ground" is the terrain everywhere the app shows it (the New project step, grade estimation heights, the
// variogram, lidar's bare-earth class): "Solo" / "Suelo" / "Sol" read as soil, which explorers sample. And in Portuguese a bare "Cerca" is a garden fence.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const dict = (l) => JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"));

test("Ground is translated as the terrain, not the soil", () => {
  assert.equal(dict("es").Ground, "Terreno");
  assert.equal(dict("pt").Ground, "Terreno");
  assert.equal(dict("fr").Ground, "Terrain");
});

test("the Portuguese Fence name says it is sections", () => {
  assert.equal(dict("pt").Fence, "Seções em cerca");
});

// Matt: "change it everywhere, lidar class list included"
test("lidar's ground points are the terrain too", () => {
  assert.equal(dict("es")["Ground only"], "Solo el terreno");
  assert.equal(dict("pt")["Ground only"], "Só o terreno");
  assert.equal(dict("fr")["Ground only"], "Le terrain seulement");
  const soil = { es: /\bsuelos?\b/i, pt: /\bsolos?\b/i, fr: /\bsols?\b/i };
  const lidar = [
    "Ground only",
    "All but the ground (vegetation, buildings…)",
    "Terrain from the ground points (class 2)",
    'Terrain "{name}": the mean of the ground points in {w}×{h} cells of {c} m.',
    'Terrain "{name}": no ground-classified points, so each {c} m cell of {w}×{h} takes its lowest point: under dense trees or roofs, that is their top.',
    "{n} cell(s) with no ground point (under buildings, water, gaps between flight lines) were filled from their neighbours, up to {m} m away.",
    "A lidar point cloud (LAS, LAZ or COPC): a terrain from its ground-classified points, and a thinned cloud in StrixViewer",
  ];
  for (const [lang, re] of Object.entries(soil)) for (const k of lidar) assert.doesNotMatch(dict(lang)[k], re, `${lang}: ${k}`);
});

test("the Spanish Fence name says it is sections, in the words the app uses for fence sections", () => {
  assert.equal(dict("es").Fence, "Secciones en cerca");
  assert.match(dict("es")["Slice series (fence sections)"], /secciones en cerca/);
});

