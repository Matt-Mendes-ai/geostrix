// TASKS.csv #3031 (split from #2902) — an app-wide guard for #371's rule: no Math.min / Math.max spread over a per-sample array. A spread of
// 150,000 values throws 'Maximum call stack size exceeded' (Thresholds on 147,659 Fe assays, #2902). Every spread in src/ as of 2026-11-13 is
// counted below per file (the bounding boxes, corners, eigenvalues and chart ticks of a handful of numbers); a file with MORE fails: use
// arrMin / arrMax (lib/arrayStats.js), or, for a spread that can never see a population, add one to the count with the reason in the code.
// #3031 also moved three population spreads to arrMin / arrMax: every CSV point (crsFromColumns), every sheet row (tabular), every collar
// (drapeElevation).
// TASKS.csv #4624 (audit of 5dd0fc2) — 124 more spreads over growing arrays moved (collars, stations, readings, vertices, intercepts: see
// test/spreadUnbounded4624). The count now also sees a spread after other arguments (Math.max(0, ...rows)), which the first-argument regex
// missed (a strip log's rows, every stream line, every pierce point); each count below is what is left, each a handful of values.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// the Math.min / Math.max calls with a spread among their own arguments (not one nested in a call inside them)
function spreadCalls(code) {
  let n = 0;
  for (const m of code.matchAll(/Math\.(min|max)\(/g)) {
    for (let i = m.index + m[0].length, depth = 1; i < code.length && depth > 0; i++) {
      const ch = code[i];
      if (ch === "(" || ch === "[" || ch === "{") depth++;
      else if (ch === ")" || ch === "]" || ch === "}") depth--;
      else if (depth === 1 && code.startsWith("...", i)) { n++; break; }
    }
  }
  return n;
}
const codeOf = (text) => text.split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => l.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "")).join("\n");
const ROOT = new URL("../src/", import.meta.url);
function counts() {
  const out = {}, root = fileURLToPath(ROOT);
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|jsx|mjs)$/.test(e.name)) { const n = spreadCalls(codeOf(fs.readFileSync(p, "utf8"))); if (n) out[path.relative(root, p).split(path.sep).join("/")] = n; }
    }
  };
  walk(root);
  return out;
}
const REVIEWED = {
  "lib/stackedHeader.js": 1, // #4146: the widest of the few header rows above the data, never a population
  "components/DcipMergePanel.jsx": 1, // a cell's dx and dy
  "components/DrillPlanElement.jsx": 1, // the legend's keys
  "components/EstimateCheck.jsx": 1, // the swath plot's bins
  "components/EvidenceOverlayPane.jsx": 1, // the evidence layers
  "components/FdemPane.jsx": 4, // one sounding's model layers, the coil set-ups
  "components/GenerateAtlasModal.jsx": 1, // the atlas pages
  "components/GradeTonnageModal.jsx": 5, // the cutoff rows, the tables on screen
  "components/HyperspectralTab.jsx": 2, // the band wavelengths (a few hundred)
  "components/MtSoundingsPane.jsx": 4, // one station's frequencies
  "components/NestedPitsPane.jsx": 3, // the pit runs
  "components/PublicGeochemModal.jsx": 4, // four corners
  "components/SectionWindow.jsx": 1, // one ribbon offset per layer
  "components/StopesPane.jsx": 2, // the three cell sizes
  "components/SurfaceMappingPanel.jsx": 8, // four corners
  "components/SurfacePlanMap.jsx": 1, // the legend's rows
  "components/SurfaceSolidsPanel.jsx": 7, // the surfaces picked
  "components/SurveyPlannerPanel.jsx": 1, // one terrain size
  "components/ThresholdToolkit.jsx": 4, // the candidate thresholds beside arrMin / arrMax of the samples
  "help/openFolds.js": 1, // the Help folds
  "lib/blockReach.js": 1, // the three search axes
  "lib/dcip3d.js": 2, // the lines' electrode spacings
  "lib/downholeLogs.js": 1, // the distinct codes
  "lib/drapeElevation.js": 1, // the levels within 2 m
  "lib/estimation.js": 1, // three eigenvalues
  "lib/fitLabel.js": 1, // the labels
  "lib/gempyLimits.js": 1, // the fields
  "lib/geochemDomains.js": 1,
  "lib/gocadSgrid.js": 3, // the three axes
  "lib/gocadVoxet.js": 2, // the three axes
  "lib/imageryFetch.js": 4, // four corners
  "lib/labCertificate.js": 1, // the sample types
  "lib/layerCake.js": 1, // the surfaces
  "lib/layoutPlace.js": 4, // the layout's boxes
  "lib/legendFit.js": 3, // the legend's entries
  "lib/mapImportReview.js": 4, // the layers' boxes
  "lib/mapLayerBuild.js": 4, // four corners
  "lib/naipFetch.js": 5, // the tiles, four corners
  "lib/oxideTotals.js": 1, // the histogram bins
  "lib/pitDesign.js": 3, // the eight sectors, the benches
  "lib/pitShell.js": 5, // the sectors, the arcs
  "lib/projectKmzExport.js": 1, // the legend's items
  "lib/raster.js": 1, // four bounds
  "lib/res2dinv.js": 2, // a reading's four electrodes
  "lib/sectionGeoref.js": 3, // two ends, four corners
  "lib/srtmFetch.js": 4, // four corners
  "lib/streamTable.js": 1, // the column indices
  "lib/surpacDtm.js": 1, // #4620: one triangle's three vertex indices
  "lib/terrainTie.js": 4, // four corners
  "lib/viewer/contactFit.js": 1,
  "lib/wireframe.js": 1, // a section's loops
  "components/RangeControl.jsx": 1, // #5946: the histogram's bins
  "modules/GeophysicsModule.jsx": 4, // four corners
  "modules/LayoutModule.jsx": 8, // the sheet's boxes, four corners
  "modules/RasterModule.jsx": 3, // the spectrum's radial bins (half the grid's side)
  "modules/ViewerModule.jsx": 3, // the slice box's corners, the assay elements
  "modules/viewer/faultRun.js": 1, // a fault's items
  "modules/viewer/intrusionRun.js": 12, // one value per body
  "modules/viewer/modellingRuns.js": 4 // the surfaces, three cell sizes, the surface pairs
};

test("no new Math.min / Math.max spread anywhere in src/", () => {
  const now = counts(), over = Object.entries(now).filter(([f, n]) => n > (REVIEWED[f] || 0)).map(([f, n]) => `${f}: ${n} (reviewed ${REVIEWED[f] || 0})`);
  assert.deepEqual(over, [], "a new spread: use arrMin / arrMax (lib/arrayStats.js, #371), or review it and raise the count here");
});

test("the population spreads #3031 moved stay moved", () => {
  const read = (p) => codeOf(fs.readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8"));
  assert.ok(!/Math\.(min|max)\(\.\.\.(xs|ys)\)/.test(read("lib/crsFromColumns.js")));
  assert.ok(!/Math\.max\(\.\.\.rows\.map/.test(read("lib/tabular.js")));
  assert.ok(!/Math\.max\(\.\.\.zs\)/.test(read("lib/drapeElevation.js")));
});
