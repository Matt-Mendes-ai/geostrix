// TASKS.csv #4294 (remainder of #4290, Kendal review) — samples off the rasters' ramp, a ring closed by its own last vertex, the KMZ's assay elements counted
// before saving, grid labels clear of panels, the Terrain pane and the satellite dialog wrapping. Synthetic rows only.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleColouring } from "../src/lib/sampleMapStyle.js";
import { collarColouring } from "../src/lib/collarMapStyle.js";
import { boundaryFeatures } from "../src/lib/overlayExport.js";
import { kmzAssayElements, buildProjectKml } from "../src/lib/projectKmz.js";

const rd = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const samples = Array.from({ length: 20 }, (_, i) => ({ sample_id: `S${i}`, x: i, y: i, medium: "rock", values: { Cu: 10 + i * 5 } }));

test("(4) samples are coloured on a warm ramp, the collars and rasters keep viridis", () => {
  const s = sampleColouring(samples, "el:Cu");
  const c = collarColouring(samples.map((x, i) => ({ hole_id: i })), { values: new Map(samples.map((x, i) => [i, x.values.Cu])) });
  assert.equal(c.legend[0].colour, "#440154", "viridis, low end dark purple");
  assert.equal(s.legend[0].colour, "#ffeda0", "samples: pale yellow at the low end");
  assert.equal(s.legend[s.legend.length - 1].colour, "#6e003c", "dark red at the high end");
  assert.notEqual(s.legend[0].colour, c.legend[0].colour);
});

const sq = (x, y, s, ring) => { const a = [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }]; return ring ? [...a, { ...a[0] }] : a; };
test("(12) a block that ends on its first vertex is a polygon even without the closed flag; a plain open line stays a line", () => {
  assert.equal(boundaryFeatures({ name: "B", polylines: [sq(0, 0, 10, true), sq(20, 0, 10, true)], closedFlags: [false, false] }).geomType, "polygon");
  assert.equal(boundaryFeatures({ name: "B", polylines: [sq(0, 0, 10, false), sq(20, 0, 10, false)], closedFlags: [false, false] }).geomType, "polyline", "open: a four-point line that does not return");
  assert.equal(boundaryFeatures({ name: "B", polylines: [sq(0, 0, 10, true), [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 1 }]], closedFlags: [false, false] }).geomType, "polyline", "one real open line keeps the set a line");
  const toLonLat = (x, y) => [-130 + x / 1e5, 56 + y / 1e5];
  const ctx = { projectName: "Synthetic", epsg: 32609, collars: [], survey: [], layers: {}, customLayers: [], assays: [], assayElements: [], surfaceSamples: [], surfaceStructures: [], mapLayers: [],
    boundaries: [{ name: "Blocks", polylines: [sq(500000, 6200000, 500, true), sq(501000, 6200000, 500, true)], closedFlags: [false, false], visible: true }] };
  const { kml } = buildProjectKml(ctx, { toLonLat, legendPng: () => ({ bytes: new Uint8Array([137, 80, 78, 71]), width: 1, height: 1 }) });
  assert.match(kml, /<Polygon>/);
  assert.doesNotMatch(kml, /<LineString>/);
});

test("(12) the assay elements the file leaves out are counted for the dialog, by the same rule the writer uses", () => {
  const els = [{ symbol: "Cu" }, { symbol: "Au" }, { symbol: "Mo" }];
  assert.equal(kmzAssayElements(els, {}).leftOut, 3);
  assert.equal(kmzAssayElements(els, { assayDisplayElements: ["Cu"] }).leftOut, 2);
  assert.equal(kmzAssayElements(els, { assayDisplayElements: ["Cu"], assayVisible: false }).leftOut, 3);
  assert.equal(kmzAssayElements(els, { assayDisplayElements: ["Cu"], assayStyle: { Au: { breaks: [1, 2] } } }).leftOut, 1);
  assert.match(rd("../src/components/ProjectKmzDialog.jsx"), /data-assays-out/);
});

test("wiring: grid labels step clear of the panels, the Terrain rows wrap, the satellite note wraps, outline names stack", () => {
  assert.match(rd("../src/components/MapsPlanView.jsx"), /an edge label under a panel[\s\S]*px = r\.x1 \+ 3/);
  const g = (rd("../src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule"));
  assert.match(g, /<Row label=\{tr\("Ground reaches at most"\)\}[^\n]*\n\s+<NumBox unit=\{tr\("m"\)\} allowEmpty min=\{0\} step=\{50\} value=\{reachText\}/, "#4294 (8): the unit stands in the box, so no row runs past the pane (#5948)");
  assert.match(moved("RasterModule"), /className="bm-choices"/); assert.match(rd("../src/styles/app.css"), /\.bm-choices \{[^}]*flex-wrap: wrap;[^}]*white-space: normal;/);
  assert.match(rd("../src/components/BasemapView.jsx"), /maxWidth: "100%" \/\* #4294 \(9\)/);
  assert.match(rd("../src/components/BasemapView.jsx"), /drops a line/);
});
