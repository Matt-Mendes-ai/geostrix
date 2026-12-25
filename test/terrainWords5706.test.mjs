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
