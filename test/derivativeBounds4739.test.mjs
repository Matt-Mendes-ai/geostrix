// TASKS.csv #4739 — a terrain derivative's picture (one pixel per terrain node) was given the node extent as its box, so a 3 x 3 terrain over
// 0-20 m drew its pixel centres at 3.33, 10 and 16.67 m while the numeric grid's nodes are at 0, 10 and 20: squeezed half a cell at each
// edge, in the Maps plan, its capture and the 3D drape. The picture's box is now the pixel area (half a cell beyond the outer nodes); the
// terrain's nodes and the numeric grid are unchanged. Synthetic grids only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { terrainDerivativeToRasterInput, hillshadeToRasterInput, pixelAreaBbox } from "../src/lib/hillshade.js";

// enough of a canvas for the picture to be made in Node
globalThis.document = { createElement: () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }), toDataURL: () => "data:image/png;base64," }) };

const terrain = { bbox: [500000, 6100000, 500020, 6100020], gridW: 3, gridH: 3, elevations: Float32Array.from([0, 10, 20, 0, 10, 20, 0, 10, 20]) };
const centres = (b, n, axis) => Array.from({ length: n }, (_, k) => axis === "x" ? b[0] + ((k + 0.5) * (b[2] - b[0])) / n : b[3] - ((k + 0.5) * (b[3] - b[1])) / n);

test("each derivative's pixel centres fall on the terrain nodes, at both edges", () => {
  for (const kind of ["slope", "aspect", "curvature", "multi"]) {
    const r = terrainDerivativeToRasterInput(terrain, kind);
    assert.deepEqual(r.bbox, [499995, 6099995, 500025, 6100025], kind);
    assert.deepEqual(centres(r.bbox, 3, "x"), [500000, 500010, 500020], kind);
    assert.deepEqual(centres(r.bbox, 3, "y"), [6100020, 6100010, 6100000], kind);
    if (r.grid) { // the numeric grid stays on the nodes
      assert.equal(r.grid.x0, 500000); assert.equal(r.grid.yTop, 6100020); assert.equal(r.grid.dx, 10); assert.equal(r.grid.dy, 10);
    }
  }
  const h = hillshadeToRasterInput(terrain);
  assert.deepEqual(h.bbox, [499995, 6099995, 500025, 6100025]);
  assert.deepEqual(terrain.bbox, [500000, 6100000, 500020, 6100020], "the terrain itself is not changed");
});

test("unequal spacing and a single node", () => {
  assert.deepEqual(pixelAreaBbox([0, 0, 40, 10], 5, 3), [-5, -2.5, 45, 12.5]);
  assert.deepEqual(pixelAreaBbox([7, 7, 7, 7], 1, 1), [7, 7, 7, 7]);
});

test("the Maps plan draws the terrain's own hillshade over its pixel area too", () => {
  const src = readFileSync(new URL("../src/components/MapsPlanView.jsx", import.meta.url), "utf8");
  assert.match(src, /drawAt\(hill, pixelAreaBbox\(terrain\.bbox, terrain\.gridW, terrain\.gridH\), 0\.9\)/);
});
