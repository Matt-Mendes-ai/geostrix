// TASKS.csv #4314 (re-test of #3839) — a snap to a map vertex or an outcrop station said 'Snapped to undefined at undefined m (Interpretation)': the pane's
// last branch is for a point down a hole. A snap with no hole names what it snapped to. Synthetic only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { snapInterpretClick, setInterpretSnapExtras } from "../src/lib/viewer/interpretSnap.js";

test("a vertex snap has no hole or depth, and the pane says the layer instead", () => {
  const origin = { x: 1000, y: 5000, z: 300 };
  setInterpretSnapExtras({ points: [{ x: 1010, y: 5010, z: 300, label: "Contacts", kind: "vertex" }] });
  // a vertical ray (the flat map view) 1 m from the vertex; an orthographic camera at 0.5 m per pixel
  const camera = { isOrthographicCamera: true, top: 225, bottom: -225, zoom: 1, matrixWorld: { elements: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1] } };
  const ray = { origin: { x: 11, y: 500, z: -10 }, direction: { x: 0, y: -1, z: 0 } };
  const w = snapInterpretClick({ x: 1011, y: 5010, z: 300 }, ray, { on: true, traces: [], layers: {}, visible: {}, origin, camera, heightPx: 900 });
  setInterpretSnapExtras(null);
  assert.equal(w.snap?.label, "Contacts");
  assert.equal(w.snap.hole_id, undefined);
  const pane = readFileSync(new URL("../src/components/InterpretPane.jsx", import.meta.url), "utf8");
  assert.match(pane, /: !lastSnap\.hole_id \? tr\("Snapped to \{label\}\.", \{ label: lastSnap\.label \}\)/);
});
