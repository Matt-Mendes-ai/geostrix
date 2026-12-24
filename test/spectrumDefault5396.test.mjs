// TASKS.csv #5396 — inversion models, their 2D sections and pseudosections open on the full spectrum
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PALETTES } from "../src/lib/layers.js";
import { voxel3dModels } from "../src/lib/dcip3d.js";
import { pseudoColourScale } from "../src/lib/pseudosectionPlot.js";
import { defaultModelLegend } from "../src/lib/modelDefaultStops.js";

const LOW = PALETTES.spectrum.colors[0], HIGH = PALETTES.spectrum.colors.at(-1);
const ends = (stops) => [stops[0].color.toLowerCase(), stops.at(-1).color.toLowerCase()];

test("#5396 3D models: chargeability low to high up the spectrum, resistivity reversed on a log scale", () => {
  const cells = { x: [], y: [], z: [], dx: [], dy: [], dz: [], support: [], resistivity: [], chargeability: [] };
  for (let x = 5; x < 100; x += 10) for (const y of [15, 25]) for (const z of [-5, -15]) {
    cells.x.push(x); cells.y.push(y); cells.z.push(z); cells.dx.push(10); cells.dy.push(10); cells.dz.push(10);
    cells.support.push(1); cells.resistivity.push(x < 50 ? 10 : 1000); cells.chargeability.push(x);
  }
  const request = { readings: [[10, 20, 0, 30, 20, 0, 60, 20, 0, 90, 20, 0]], topo: [], mesh: { core: 10, depth: 20 } };
  const [dc, ip] = voxel3dModels({ cells, mesh: { core: 10, depth: 20 } }, { cut: 0.02, request, fields: [["resistivity", "dc", "Resistivity (ohm·m)", "r"], ["chargeability", "ip", "Chargeability (mV/V)", "c"]] });
  assert.deepEqual(ends(dc.model.stops), [HIGH, LOW]); // conductive hot
  assert.ok(Math.abs(Math.log10(dc.model.stops[8].value) - (Math.log10(dc.model.stops[0].value) + Math.log10(dc.model.stops.at(-1).value)) / 2) < 1e-6);
  assert.deepEqual(ends(ip.model.stops), [LOW, HIGH]);
});

test("#5396 pseudosections match, and Reset to default goes back to the spectrum for an inversion", () => {
  assert.deepEqual(ends(pseudoColourScale([10, 1000], "resistivity").model.stops), [HIGH, LOW]);
  assert.deepEqual(ends(pseudoColourScale([1, 30], "chargeability").model.stops), [LOW, HIGH]);
  const reset = (property, extra) => defaultModelLegend({ source: "simpeg", property, min: 1, max: 100, ...extra }).stops;
  assert.deepEqual(ends(reset("Resistivity (ohm·m)", { logScale: true })), [HIGH, LOW]);
  for (const p of ["Chargeability (mV/V)", "IP phase (mrad)", "Susceptibility (SI)"]) assert.deepEqual(ends(reset(p)), [LOW, HIGH], p);
  assert.deepEqual(reset("Density contrast (g/cc)"), []); // its sign is the point: not a spectrum
  assert.deepEqual(defaultModelLegend({ source: "csv", property: "Chargeability (mV/V)", min: 1, max: 100 }).stops, []); // imported models as before
});

test("#5396 the 2D sections, the merged model, the section image and the magnetic model use the same ramps", () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  for (const f of ["components/DcipPanel.jsx", "components/DcipMergePanel.jsx", "lib/dcipSectionImage.js", "lib/dcip3d.js", "lib/pseudosectionPlot.js"]) {
    assert.doesNotMatch(src(f), /sequentialStops\(|logStops\(/, f);
  }
  assert.match(src("components/InversionPanel.jsx"), /stops: method === "mag" \? spectrumStops\(Math\.max\(0, vmin\), colourTop\) : divergingStops\(absMax\)/);
});
