// TASKS.csv #5706 (Matt: the app look, part 2) — the Maps plan's tools were five boxes piled on the map (the top bar covered the easting labels). Now one
// strip of square buttons down the right side, one card (what is on the map and the collar colour) and a box beside the strip for the ids / traces and
// the layer switches. Nothing left out: each tool is still a named button or one press away.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plan = read("components/MapsPlanView.jsx"), css = read("styles/app.css"), strip = read("components/MapStrip.jsx"), fence = read("components/MapsFenceBox.jsx");

test("#5706 the tools are one strip of square buttons, each with its whole name", () => {
  const s = plan.slice(plan.indexOf('<div className="gs-mapstrip" role="toolbar"'), plan.indexOf("{fenceBox.status}"));
  assert.match(s, /tr\("N ↑"\)/, "the north arrow stays");
  for (const [label, act] of [["Fit", /onClick=\{fit\}/], ["Grid", /pressed=\{showGrid\}/], ["Lon \\/ lat", /pressed=\{showLonLat\}/], ["Measure", /pressed=\{measuring\}/]]) {
    assert.match(s, new RegExp(`label=\\{tr\\("${label}"\\)\\}`), label);
    assert.match(s, act, label);
  }
  assert.match(s, /label=\{tr\("Boundary"\)\} name=\{tr\("Draw boundary"\)\} pressed=\{!!drawB\}/);
  assert.match(s, /\{fenceBox\.button\}/);
  assert.match(fence, /<StripButton icon=\{Box\} label=\{tr\("Fence"\)\} name=\{tr\("Fence box"\)\} pressed=\{on\}/);
  assert.match(s, /name=\{tr\("Snapshot to Layout"\)\}[^>]*primary onClick=\{toLayout\}/);
  assert.match(strip, /<button type="button"[^>]*aria-label=\{name\} aria-pressed=\{pressed\}/, "a real button: keyboard and screen reader");
  assert.match(css, /\.gs-mapstrip \{ position: absolute;[^}]*right: 10px;[^}]*overflow-y: auto;/, "down the right side; a short window scrolls it");
});

test("#5706 ids and traces, and the layer switches, are one press away", () => {
  assert.match(plan, /label=\{tr\("Labels"\)\} aria-expanded=\{box === "labels"\}/);
  assert.match(plan, /label=\{tr\("Layers"\)\} aria-expanded=\{box === "layers"\}/);
  const labels = plan.slice(plan.indexOf('boxProps("labels")'), plan.indexOf('boxProps("layers"'));
  assert.match(labels, /tr\("Hole ids"\)/);
  assert.match(labels, /tr\("Hole traces \(a tick at the toe\)"\)/);
  const layers = plan.slice(plan.indexOf('boxProps("layers"'), plan.indexOf("{farLayers.length > 0"));
  assert.match(layers, /updateRaster\(r\.id, \{ visible: e\.target\.checked \}\)/);
  assert.match(layers, /<PlanModelsList \/>/);
  assert.match(layers, /tr\("Outline as boundary"\)/, "the point surveys moved in with the other layers");
  assert.match(plan, /open: box === name, hidden: box !== name/, "closed boxes stay mounted");
});

test("#5706 the card stays up with no holes, and the mouse hint is Fit's tooltip", () => {
  assert.match(plan, /\(collars\.length > 0 \|\| hiddenN > 0 \|\| rasters\.length > 0 \|\| surfaceSamples\.length > 0 \|\| terrain \|\| vectorRows\.length > 0\) && \(/);
  assert.match(plan, /onClick=\{fit\} title=\{tr\("Wheel: zoom · drag: pan · double-click: fit"\)\}/);
});
