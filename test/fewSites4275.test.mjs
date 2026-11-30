// TASKS.csv #4275 (Kendal review) — 'Grid a per-hole value' painted 5.5 km2 from 5 holes on 3 sites: a 500 m cell and 'Blank beyond' twice the
// spacing of the holes. The holes are counted as sites at the cell, the blanking default is kept to the sites, and the Result sets the grid's range
// beside the holes' own. Synthetic holes and values.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { holeSites, FEW_SITES } from "../src/lib/holeValueGrid.js";
import { gridSamples, suggestSampleGrid, samplePoints } from "../src/lib/sampleGrid.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// two holes from one collar, two 7 m apart, one alone: 3 sites
const holes = [[543200, 6046200, 2080], [543200, 6046200, 1710], [544100, 6046500, 1525], [544105, 6046505, 1045], [543600, 6046900, 2040]]
  .map(([x, y, v], i) => ({ x, y, values: { value: v }, hole_id: `DH-23-00${i + 1}` }));

test("#4275 holes within a cell are one site; few sites keep the blanking distance to the sites", () => {
  const sug = suggestSampleGrid(samplePoints(holes, "value").points);
  const s = holeSites(holes, sug.cellM);
  assert.equal(s.sites, 3);
  assert.ok(s.sites < FEW_SITES);
  assert.equal(s.blankM, Math.round(Math.max(sug.cellM, s.spacingM / 2)));
  assert.ok(s.blankM < sug.blankM, "tighter than twice the hole spacing");
  const wide = gridSamples(holes, "value", { log: true, cellM: sug.cellM, blankM: sug.blankM });
  const kept = gridSamples(holes, "value", { log: true, cellM: sug.cellM, blankM: s.blankM });
  assert.ok(kept.valid * 3 < wide.valid, `${kept.valid} cells against ${wide.valid}`);
  // at a 5 m cell the 7 m pair is two sites
  assert.equal(holeSites(holes, 5).sites, 4);
});

test("#4275 enough sites: nothing changed", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ x: 500000 + (i % 4) * 100, y: 6000000 + Math.floor(i / 4) * 100, values: { value: i + 1 } }));
  const s = holeSites(many, 50);
  assert.equal(s.sites, 12);
  assert.equal(s.blankM, null);
});

test("#4275 the pane uses it and shows the grid's range beside the holes'", () => {
  const p = read("../src/components/HoleValueGridPanel.jsx");
  assert.ok(p.includes("holeSites(samples,"));
  assert.ok(p.includes('tr("{n} holes on {k} sites: few for a grid."'));
  assert.ok(p.includes("...rangeRows(grid.values, samples)"));
});
