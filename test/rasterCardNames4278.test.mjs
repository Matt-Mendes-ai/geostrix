// TASKS.csv #4278 (Kendal review) — a contractor's grid set could not be told apart in the raster pane: every card read the same cut start, there was
// no rename, and the import note said 'Placed flat at … m' for grids draped on the terrain. Synthetic names.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sharedHead, sharedHeads } from "../src/lib/middleName.js";
import { rasterPlacedNote, drapeElevationNote } from "../src/lib/drapeElevation.js";
const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4278 the start the names share, cut at a token boundary", () => {
  assert.equal(sharedHead(["99001_Northfield_TMI_25m.grd", "99001_Northfield_RTP_25m.grd", "99001_Northfield_K_25m.grd"]), "99001_Northfield_");
  assert.equal(sharedHead(["99001_Northfield_TMI_25m.grd", "99001_Northfield_TC_25m.grd"]), "99001_Northfield_", "'T' shared after the boundary stays");
  assert.equal(sharedHead(["SYN_TMI.grd"]), "", "one card: nothing dropped");
  assert.equal(sharedHead(["ab_c.grd", "ab_d.grd"]), "", "under 6 characters");
  assert.equal(sharedHead(["mag survey", "magnetics"]), "", "no boundary in the shared part");
  assert.equal(sharedHead(["SYN_grid_", "SYN_grid_two"]), "", "a name that is all prefix keeps it");
  // found live: one card named otherwise (a per-hole grid) undid the whole set's shared start; each card now takes its own
  const h = sharedHeads(["99001_Northfield_TMI_25m.grd", "99001_Northfield_K_25m.grd", "highest Cu per hole (ppm) IDW log10 500 m"]);
  assert.equal(h.get("99001_Northfield_TMI_25m.grd"), "99001_Northfield_");
  assert.equal(h.get("highest Cu per hole (ppm) IDW log10 500 m"), "");
});

test("#4278 the import note on a terrain says it is draped", () => {
  const d = { z: 579, source: "collars", above: 5, stacked: 1 };
  assert.equal(rasterPlacedNote(d, true), "Draped on the terrain.");
  assert.equal(rasterPlacedNote(d, false), drapeElevationNote(d));
});

test("#4278 the cards drop the shared start and rename on a double-click", () => {
  const r = (src("modules/RasterModule.jsx") + moved("RasterModule"));
  assert.ok(r.includes('head={rasterHeads.get(String(r.name ?? "")) || ""}') && r.includes('<MiddleName name={r.name} drop={head} onRename={(name) => updateRaster(r.id, { name })}'));
  assert.ok(r.includes('rasterPlacedNote(drape, !!terrain && raster.drapeMode !== "flat")'));
  assert.ok(src("modules/viewer/RastersTerrainSection.jsx").includes('drop={sharedHeads(rasters.map((x) => x.name)).get(String(r.name ?? "")) || ""}'));
  assert.ok(src("components/MiddleName.jsx").includes('tr("{name} (double-click to rename)", { name: full })'));
});
