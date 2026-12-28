// TASKS.csv #5230 — a line width for the line layers on the Maps plan (incrop lines, contours, boundaries, imported lines), kept with the project;
// the Layout plan snapshot is drawn by the same code at its own pixel ratio.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LINE_WIDTHS, DEFAULT_LINE_PX, lineWidthPx, lineWidthChoice } from "../src/lib/lineWidth.js";
import { drawMapLineLayer } from "../src/lib/mapLayers.js";
import { incropLayer } from "../src/lib/incropLines.js";

const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("#5230: four widths; a layer with none keeps 1.5; a bad value is the default; a typed one is kept within 0.5-12", () => {
  assert.deepEqual(LINE_WIDTHS.map(([k, px]) => [k, px]), [["thin", 1], ["normal", 1.5], ["thick", 3], ["heavier", 5]]);
  assert.equal(DEFAULT_LINE_PX, 1.5);
  assert.equal(lineWidthPx({}), 1.5); assert.equal(lineWidthPx(null), 1.5); assert.equal(lineWidthPx({ lineWidth: "x" }), 1.5); assert.equal(lineWidthPx({ lineWidth: -2 }), 1.5);
  assert.equal(lineWidthPx({ lineWidth: 3 }), 3); assert.equal(lineWidthPx({ lineWidth: 100 }), 12); assert.equal(lineWidthPx({ lineWidth: 0.1 }), 0.5);
  assert.equal(lineWidthChoice({}), "normal"); assert.equal(lineWidthChoice({ lineWidth: 3 }), "thick"); assert.equal(lineWidthChoice({ lineWidth: 4.4 }), "heavier"); assert.equal(lineWidthChoice({ lineWidth: 1.1 }), "thin");
});

function fakeCtx() {
  const calls = []; let cur = {};
  const ctx = { globalAlpha: 1, set lineWidth(v) { cur.lineWidth = v; }, set strokeStyle(v) { cur.strokeStyle = v; }, set lineJoin(v) {}, set lineCap(v) {},
    save() {}, restore() {}, beginPath() { cur.n = 0; }, moveTo() { cur.n++; }, lineTo() { cur.n++; }, stroke() { calls.push({ ...cur, alpha: this.globalAlpha }); } };
  return { ctx, calls };
}
const X = (x) => x, Y = (y) => y;

test("#5230: a polyline layer is stroked on the plan at its width, in its category colours, hidden ones skipped, features out of view skipped", () => {
  const layer = { geomType: "polyline", styleField: "unit", lineWidth: 3, color: "#e2a63c", categories: [{ value: "A", color: "#aa0000", visible: true }, { value: "B", color: "#00aa00", visible: false }],
    features: [
      { parts: [[[0, 0, 0], [10, 0, 0]]], attributes: { unit: "A" } },
      { parts: [[[0, 5, 0], [10, 5, 0]]], attributes: { unit: "B" } },
      { parts: [[[1000, 1000, 0], [1010, 1000, 0]]], attributes: { unit: "A" } },
    ] };
  const { ctx, calls } = fakeCtx();
  const n = drawMapLineLayer(ctx, layer, X, Y, [-5, -5, 50, 50], 0.6);
  assert.equal(n, 1);
  assert.deepEqual(calls.map((c) => [c.lineWidth, c.strokeStyle, c.alpha]), [[3, "#aa0000", 0.6]]);
  const none = fakeCtx();
  assert.equal(drawMapLineLayer(none.ctx, { ...layer, lineWidth: undefined }, X, Y, [-5, -5, 50, 50], 1), 1);
  assert.equal(none.calls[0].lineWidth, 1.5, "no width set: the default");
});

test("#5230: an incrop layer starts a little heavier (Thick)", () => {
  const l = incropLayer([{ unit: "Top of SA", color: "#222222", lines: [[[0, 0, 5], [10, 0, 5]]] }], { name: "Incrop lines" });
  assert.equal(l.lineWidth, 3);
});

test("#5230: the Maps plan strokes boundaries at their own width and draws wide-set line layers as lines; the layer cards offer the width", () => {
  const plan = src("../src/components/MapsPlanView.jsx");
  assert.doesNotMatch(plan, /ctx\.strokeStyle = b\.color \|\| "#e2a63c"; ctx\.lineWidth = 1\.5;/);
  assert.match(plan, /ctx\.lineWidth = lineWidthPx\(b\)/);
  assert.match(plan, /drawMapLineLayer\(ctx, l, X, Y, viewBoxL, l\.opacity \?\? 0\.6\)/);
  assert.match((src("../src/modules/GeophysicsModule.jsx") + moved("GeophysicsModule")), /<LineWidthSelect tile value=\{b\.lineWidth\} onChange=\{\(lineWidth\) => updateBoundary\(b\.id, \{ lineWidth \}\)\}/);
  assert.match(src("../src/components/SurfaceMappingPanel.jsx"), /<LineWidthPictures value=\{l\.lineWidth\} onChange=\{\(lineWidth\) => updateMapLayer\(l\.id, \{ lineWidth \}\)\}/);
  const sel = src("../src/components/LineWidthSelect.jsx");
  for (const k of ["Thin", "Normal", "Thick", "Heavier"]) assert.match(sel, new RegExp(`tr\\("${k}"\\)`));
});
