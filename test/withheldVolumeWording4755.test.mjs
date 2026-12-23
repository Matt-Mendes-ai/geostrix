// TASKS.csv #4755 — a closed surface whose volume is withheld (#4697: its faces cannot all be turned one way) read "This surface isn't a
// closed solid (0 open edges)" in the 3D View's surface row. It now says "No volume (no inside)", the detail in its tooltip, and the
// open-surface sentences are kept for surfaces that have open edges. Synthetic meshes only.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeMeshVolume } from "../src/lib/volumetrics.js";
import { geometryLike } from "../src/lib/surfaceVersions.js";
import { box } from "./helpers/meshBoxes.mjs";

const src = viewerWithSidebar();
const vol = (m) => computeMeshVolume(geometryLike(m.positions, m.indices));
const withheld = (v) => !v.watertight && !v.openEdgeCount && v.triangleCount > 0; // the row's own test

test("the cases the row tells apart: withheld (closed, no inside), open, closed", () => {
  const positions = Float64Array.from([0, 0, 1, 0.9, 0.1, 0.3, 0.2, 0.9, 0.2, -0.8, 0.4, 0.1, -0.5, -0.7, 0.2, 0.4, -0.8, 0.3]); // a projective plane
  const indices = Uint32Array.from([[1, 2, 3], [1, 3, 4], [1, 4, 5], [1, 5, 6], [1, 6, 2], [2, 3, 5], [3, 4, 6], [4, 5, 2], [5, 6, 3], [6, 2, 4]].flat().map((i) => i - 1));
  assert.ok(withheld(vol({ positions, indices })));
  const cube = box("c", [0, 0, 0], [1, 1, 1]);
  const open = { positions: cube.positions, indices: cube.indices.slice(3) };
  assert.ok(!withheld(vol(open)) && vol(open).openEdgeCount > 0);
  assert.ok(!withheld(vol(cube)) && vol(cube).watertight);
});

test("the surface row words it plainly, and the open-edge sentences need open edges", () => {
  assert.match(src, /!expandedSurfaceVolume\.watertight && !expandedSurfaceVolume\.openEdgeCount && expandedSurfaceVolume\.triangleCount > 0 && \([^]*?title=\{expandedSurfaceVolume\.crossing \? tr\("Surfaces cross\."\) : tr\("Its faces can't all point one way\."\)\}>\{tr\("No volume \(no inside\)"\)\}/);
  assert.match(src, /!expandedSurfaceVolume\.watertight && expandedSurfaceVolume\.openEdgeCount > 0 && \([^]*?This surface isn't a closed solid/);
  assert.match(src, /SOLID_SURFACE_TYPES\.has\(s\.type\) && expandedSurfaceVolume\?\.openEdgeCount > 0 \/\* #4755[^]*?this surface is open \(\{n\} open edges\)/);
  assert.doesNotMatch(src, /\{!expandedSurfaceVolume\.watertight && \(/, "no line worded for open edges shows for every unclosed mesh");
});
